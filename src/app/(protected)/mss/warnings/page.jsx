'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileWarning,
  Plus,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useEmployeeStore } from '@/store/employeeStore';
import { useStructureStore } from '@/store/structureStore';
import { useBrandingStore } from '@/store/brandingStore';
import { generateWarningPdf } from '@/lib/warningPdf';

const LEVEL_BADGE_MAP = {
  TEGURAN: 'bg-sky-50 text-sky-700 border-sky-200',
  SP1: 'bg-amber-50 text-amber-700 border-amber-200',
  SP2: 'bg-orange-50 text-orange-700 border-orange-200',
  SP3: 'bg-red-50 text-red-700 border-red-200',
  SPPT: 'bg-purple-50 text-purple-700 border-purple-200',
};

const STATUS_BADGE_MAP = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Acknowledged: 'bg-blue-50 text-blue-700 border-blue-200',
  Expired: 'bg-gray-100 text-gray-600 border-gray-200',
  Revoked: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function MssWarningsPage() {
  const { currentUser } = useAuthStore();
  const { employees } = useEmployeeStore();
  const { companies } = useStructureStore();
  const { companyName: brandingCompanyName } = useBrandingStore();

  const [warnings, setWarnings] = useState([]);
  const [teguranRules, setTeguranRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    ruleId: '',
    issuedDate: new Date().toISOString().slice(0, 10),
    violationDetail: '',
    notes: '',
  });

  const directReports = useMemo(() => {
    const mgrEmpId = currentUser?.employeeId;
    if (!employees) return [];
    const reports = employees.filter(
      (e) => e.status !== 'Resigned' && (e.managerId === mgrEmpId || !mgrEmpId)
    );
    return reports.length > 0 ? reports : employees.filter((e) => e.status !== 'Resigned');
  }, [employees, currentUser]);

  const directReportIds = useMemo(
    () => new Set(directReports.map((e) => e.id)),
    [directReports]
  );

  const employeeMap = useMemo(() => {
    const map = {};
    for (const e of employees || []) map[e.id] = e;
    return map;
  }, [employees]);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [warnRes, ruleRes] = await Promise.all([
        fetch('/api/disciplinary/warnings'),
        fetch('/api/disciplinary/rules?level=TEGURAN&active=1'),
      ]);
      if (!warnRes.ok) throw new Error('Gagal memuat data surat peringatan tim');
      if (!ruleRes.ok) throw new Error('Gagal memuat aturan teguran');

      const warnData = await warnRes.json();
      const ruleData = await ruleRes.json();

      setWarnings(Array.isArray(warnData.warnings) ? warnData.warnings : []);
      setTeguranRules(Array.isArray(ruleData) ? ruleData : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const teamWarnings = useMemo(
    () => warnings.filter((w) => directReportIds.has(w.employeeId)),
    [warnings, directReportIds]
  );

  const openModal = () => {
    const firstRule = teguranRules[0];
    setForm({
      employeeId: directReports[0] ? String(directReports[0].id) : '',
      ruleId: firstRule ? String(firstRule.id) : '',
      issuedDate: new Date().toISOString().slice(0, 10),
      violationDetail: firstRule ? firstRule.description : '',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rule = teguranRules.find((r) => String(r.id) === String(form.ruleId));
    if (!form.employeeId || !rule) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/disciplinary/warnings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: Number(form.employeeId),
          ruleId: rule.id,
          ruleCode: rule.code,
          level: 'TEGURAN',
          pasal: rule.pasal,
          violationTitle: rule.title,
          violationDetail: form.violationDetail || rule.description,
          issuedDate: form.issuedDate,
          validityMonths: rule.validityMonths,
          issuedById: currentUser?.id || null,
          issuedByName: currentUser?.name || 'Atasan Langsung',
          notes: form.notes,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Gagal menerbitkan Teguran');
      }
      const created = await res.json();
      setModalOpen(false);
      await loadData();
      setToast(`Surat ${created.level} (${created.letterNumber}) berhasil diterbitkan.`);
      setTimeout(() => setToast(''), 3200);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (w) => {
    const emp = employeeMap[w.employeeId];
    const empCompany = (companies || []).find((c) => c.id === emp?.companyId);
    await generateWarningPdf({
      warning: w,
      employeeName: emp?.name || `Employee #${w.employeeId}`,
      nik: emp?.nik || '-',
      dept: emp?.dept || '-',
      position: emp?.position || '-',
      company: empCompany?.name || brandingCompanyName || 'PT PeopleHub Indonesia',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 w-full px-6 py-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 uppercase tracking-wider mb-1">
            <ShieldAlert className="w-4 h-4" />
            <span>Manager Self Service</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Disiplin &amp; Teguran Tim
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Pantau status disiplin anggota tim dan terbitkan Surat Teguran (Pasal 39).
          </p>
        </div>

        <button
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Berikan Teguran (Pasal 39)</span>
        </button>
      </div>

      {toast && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Memuat data disiplin tim...
          </div>
        ) : teamWarnings.length === 0 ? (
          <div className="p-12 text-center">
            <FileWarning className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">
              Belum ada catatan Teguran atau Surat Peringatan pada tim Anda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  <th className="py-3 px-4">No. Surat</th>
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Level</th>
                  <th className="py-3 px-4">Pelanggaran</th>
                  <th className="py-3 px-4">Masa Berlaku</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {teamWarnings.map((w) => {
                  const emp = employeeMap[w.employeeId];
                  return (
                    <tr key={w.id} className="hover:bg-gray-50/80 transition">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-800">
                        {w.letterNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">
                          {emp?.name || `Employee #${w.employeeId}`}
                        </div>
                        <div className="text-xs text-gray-500">{emp?.nik || '-'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            LEVEL_BADGE_MAP[w.level] || 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {w.level}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-gray-900">{w.violationTitle}</div>
                        <div className="text-xs text-gray-500">{w.pasal}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {w.issuedDate} s/d {w.validUntil}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            STATUS_BADGE_MAP[w.status] || 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDownload(w)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                Terbitkan Teguran (Pasal 39)
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Anggota Tim
                </label>
                <select
                  required
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  {directReports.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.nik}) - {emp.position}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Jenis Teguran (Pasal 39)
                </label>
                <select
                  required
                  value={form.ruleId}
                  onChange={(e) => {
                    const r = teguranRules.find((x) => String(x.id) === e.target.value);
                    setForm({
                      ...form,
                      ruleId: e.target.value,
                      violationDetail: r ? r.description : form.violationDetail,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  {teguranRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} - {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tanggal Terbit
                </label>
                <input
                  type="date"
                  required
                  value={form.issuedDate}
                  onChange={(e) => setForm({ ...form, issuedDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Uraian Pelanggaran
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.violationDetail}
                  onChange={(e) => setForm({ ...form, violationDetail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Catatan
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Terbitkan Teguran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
