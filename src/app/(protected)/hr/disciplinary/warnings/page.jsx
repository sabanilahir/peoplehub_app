'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
  Zap,
  Ban,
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

const NEXT_ESCALATION = {
  TEGURAN: 'SP1',
  SP1: 'SP2',
  SP2: 'SP3',
  SP3: 'SP3',
  SPPT: 'SPPT',
};

export default function DisciplinaryWarningsPage() {
  const { currentUser } = useAuthStore();
  const { employees } = useEmployeeStore();
  const { companies } = useStructureStore();
  const { companyName: brandingCompanyName } = useBrandingStore();

  const [warnings, setWarnings] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    ruleId: '',
    issuedDate: new Date().toISOString().slice(0, 10),
    validityMonths: 6,
    violationDetail: '',
    notes: '',
    skipEscalation: false,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const employeeMap = useMemo(() => {
    const map = {};
    for (const emp of employees || []) {
      map[emp.id] = emp;
    }
    return map;
  }, [employees]);

  const activeEmployees = useMemo(
    () => (employees || []).filter((e) => e.status !== 'Resigned'),
    [employees]
  );

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [warnRes, ruleRes] = await Promise.all([
        fetch('/api/disciplinary/warnings?scanAttendance=1'),
        fetch('/api/disciplinary/rules?active=1'),
      ]);
      if (!warnRes.ok) throw new Error('Gagal memuat data surat peringatan');
      if (!ruleRes.ok) throw new Error('Gagal memuat daftar aturan');

      const warnData = await warnRes.json();
      const ruleData = await ruleRes.json();

      setWarnings(Array.isArray(warnData.warnings) ? warnData.warnings : []);
      setSuggestions(Array.isArray(warnData.suggestions) ? warnData.suggestions : []);
      setRules(Array.isArray(ruleData) ? ruleData : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedRule = useMemo(
    () => rules.find((r) => String(r.id) === String(form.ruleId)) || null,
    [rules, form.ruleId]
  );

  const activeWarningForSelectedEmployee = useMemo(() => {
    if (!form.employeeId) return null;
    const empWarnings = warnings.filter(
      (w) =>
        String(w.employeeId) === String(form.employeeId) &&
        (w.status === 'Active' || w.status === 'Acknowledged')
    );
    if (empWarnings.length === 0) return null;
    const rank = { TEGURAN: 1, SP1: 2, SP2: 3, SP3: 4, SPPT: 5 };
    return empWarnings.sort((a, b) => (rank[b.level] || 0) - (rank[a.level] || 0))[0];
  }, [warnings, form.employeeId]);

  const escalatedPreviewLevel = useMemo(() => {
    if (!selectedRule) return null;
    if (form.skipEscalation || selectedRule.level === 'SPPT') return selectedRule.level;
    if (!activeWarningForSelectedEmployee) return selectedRule.level;
    return NEXT_ESCALATION[activeWarningForSelectedEmployee.level] || selectedRule.level;
  }, [selectedRule, activeWarningForSelectedEmployee, form.skipEscalation]);

  const summary = useMemo(() => {
    const active = warnings.filter((w) => w.status === 'Active' || w.status === 'Acknowledged');
    return {
      totalActive: active.length,
      teguran: active.filter((w) => w.level === 'TEGURAN').length,
      sp123: active.filter((w) => ['SP1', 'SP2', 'SP3'].includes(w.level)).length,
      sppt: active.filter((w) => w.level === 'SPPT').length,
    };
  }, [warnings]);

  const filteredWarnings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warnings.filter((w) => {
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (!q) return true;
      const emp = employeeMap[w.employeeId];
      return (
        w.letterNumber?.toLowerCase().includes(q) ||
        w.violationTitle?.toLowerCase().includes(q) ||
        w.ruleCode?.toLowerCase().includes(q) ||
        emp?.name?.toLowerCase().includes(q) ||
        emp?.nik?.toLowerCase().includes(q)
      );
    });
  }, [warnings, levelFilter, statusFilter, search, employeeMap]);

  const openIssueModal = (preset = {}) => {
    const defaultRule = preset.ruleId
      ? rules.find((r) => r.id === preset.ruleId)
      : rules[0];
    setForm({
      employeeId: preset.employeeId ? String(preset.employeeId) : '',
      ruleId: defaultRule ? String(defaultRule.id) : '',
      issuedDate: new Date().toISOString().slice(0, 10),
      validityMonths: defaultRule ? defaultRule.validityMonths : 6,
      violationDetail: preset.violationDetail || (defaultRule ? defaultRule.description : ''),
      notes: preset.notes || '',
      skipEscalation: false,
    });
    setModalOpen(true);
  };

  const handleRuleChange = (ruleId) => {
    const r = rules.find((item) => String(item.id) === String(ruleId));
    setForm((prev) => ({
      ...prev,
      ruleId,
      validityMonths: r ? r.validityMonths : prev.validityMonths,
      violationDetail: r ? r.description : prev.violationDetail,
    }));
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!form.employeeId || !selectedRule) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/disciplinary/warnings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: Number(form.employeeId),
          ruleId: selectedRule.id,
          ruleCode: selectedRule.code,
          level: selectedRule.level,
          pasal: selectedRule.pasal,
          violationTitle: selectedRule.title,
          violationDetail: form.violationDetail || selectedRule.description,
          issuedDate: form.issuedDate,
          validityMonths: Number(form.validityMonths),
          issuedById: currentUser?.id || null,
          issuedByName: currentUser?.name || 'HRD',
          notes: form.notes,
          skipEscalation: form.skipEscalation,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Gagal menerbitkan surat peringatan');
      }
      const created = await res.json();
      setModalOpen(false);
      await loadData();
      showToast(`Surat ${created.level} (${created.letterNumber}) berhasil diterbitkan.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (w) => {
    if (!window.confirm(`Cabut / batalkan surat ${w.letterNumber}?`)) return;
    try {
      const res = await fetch('/api/disciplinary/warnings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: w.id, status: 'Revoked' }),
      });
      if (!res.ok) throw new Error('Gagal mencabut surat peringatan');
      await loadData();
      showToast(`Surat ${w.letterNumber} dicabut.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (w) => {
    if (!window.confirm(`Hapus permanen data surat ${w.letterNumber}?`)) return;
    try {
      const res = await fetch(`/api/disciplinary/warnings?id=${w.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus surat');
      setWarnings((prev) => prev.filter((item) => item.id !== w.id));
      showToast(`Data ${w.letterNumber} dihapus.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownloadPdf = async (w) => {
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
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 uppercase tracking-wider mb-1">
            <ShieldAlert className="w-4 h-4" />
            <span>Disiplin &amp; Surat Peringatan</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Penerbitan &amp; Monitoring Surat Peringatan
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Terbitkan Teguran, SP1–SP3, atau SPPT kepada karyawan dengan eskalasi otomatis dan deteksi pelanggaran absensi.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/hr/disciplinary/rules"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
          >
            <Settings className="w-4 h-4" />
            <span>Setting Aturan</span>
          </Link>
          <button
            onClick={() => openIssueModal()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Terbitkan SP</span>
          </button>
        </div>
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Sanksi Aktif Total</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.totalActive}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-sky-600">Teguran Aktif (Pasal 39)</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.teguran}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-amber-600">SP 1 / SP 2 / SP 3 Aktif</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.sp123}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-purple-600">SPPT Aktif (Pasal 40.4)</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.sppt}</div>
        </div>
      </div>

      {/* Attendance Scan Suggestions */}
      {suggestions.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 mb-6">
          <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm mb-3">
            <Zap className="w-4 h-4 text-amber-600" />
            <span>
              Deteksi Otomatis Pelanggaran Absensi ({suggestions.length} Karyawan)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {suggestions.map((s, idx) => (
              <div
                key={`${s.employeeId}-${idx}`}
                className="bg-white rounded-lg border border-amber-200 p-3 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm text-gray-900">
                    {s.employeeName}{' '}
                    <span className="text-xs font-normal text-gray-500">({s.nik})</span>
                  </div>
                  <div className="text-xs text-gray-600 mt-0.5">{s.reason}</div>
                  <div className="text-[11px] text-amber-700 font-medium mt-1">
                    Rekomendasi: {s.suggestedLevel} ({s.rule?.code})
                  </div>
                </div>
                <button
                  onClick={() =>
                    openIssueModal({
                      employeeId: s.employeeId,
                      ruleId: s.rule?.id,
                      violationDetail: s.reason,
                      notes: 'Deteksi otomatis dari log kehadiran bulanan',
                    })
                  }
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition"
                >
                  Terbitkan
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warnings Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-gray-300 rounded-lg bg-white text-gray-700"
            >
              <option value="ALL">Semua Level</option>
              <option value="TEGURAN">Teguran</option>
              <option value="SP1">SP 1</option>
              <option value="SP2">SP 2</option>
              <option value="SP3">SP 3</option>
              <option value="SPPT">SPPT</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-gray-300 rounded-lg bg-white text-gray-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="Active">Active</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="Expired">Expired</option>
              <option value="Revoked">Revoked</option>
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari karyawan, no surat, pasal..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Memuat riwayat surat peringatan...
          </div>
        ) : filteredWarnings.length === 0 ? (
          <div className="p-12 text-center">
            <FileWarning className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">Belum ada surat peringatan yang diterbitkan.</p>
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
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredWarnings.map((w) => {
                  const emp = employeeMap[w.employeeId];
                  return (
                    <tr key={w.id} className="hover:bg-gray-50/80 transition">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-800 whitespace-nowrap">
                        {w.letterNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">
                          {emp?.name || `Employee #${w.employeeId}`}
                        </div>
                        <div className="text-xs text-gray-500">
                          {emp?.nik || '-'} &bull; {emp?.dept || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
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
                        <div className="text-xs text-gray-500">
                          {w.pasal} ({w.ruleCode})
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600 whitespace-nowrap">
                        <div>Terbit: {w.issuedDate}</div>
                        <div>Berlaku s/d: {w.validUntil}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            STATUS_BADGE_MAP[w.status] || 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {w.status}
                        </span>
                        {w.acknowledgedAt && (
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            Diterima: {w.acknowledgedAt}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleDownloadPdf(w)}
                            title="Unduh Surat Peringatan (PDF)"
                            className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {(w.status === 'Active' || w.status === 'Acknowledged') && (
                            <button
                              onClick={() => handleRevoke(w)}
                              title="Cabut Surat"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 transition"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(w)}
                            title="Hapus Data"
                            className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Issue Warning Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                Terbitkan Surat Peringatan
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleIssueSubmit} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Pilih Karyawan
                </label>
                <select
                  required
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Pilih Karyawan --</option>
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.nik}) - {emp.dept}
                    </option>
                  ))}
                </select>
              </div>

              {activeWarningForSelectedEmployee && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Karyawan masih memiliki sanksi aktif: {activeWarningForSelectedEmployee.level} (
                      {activeWarningForSelectedEmployee.letterNumber}, berlaku s/d{' '}
                      {activeWarningForSelectedEmployee.validUntil})
                    </div>
                    <div className="mt-1">
                      Level sanksi akan otomatis dieskalasi menjadi{' '}
                      <span className="font-bold">{escalatedPreviewLevel}</span>.
                    </div>
                    <label className="inline-flex items-center gap-1.5 mt-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.skipEscalation}
                        onChange={(e) =>
                          setForm({ ...form, skipEscalation: e.target.checked })
                        }
                        className="rounded border-amber-400 text-amber-600"
                      />
                      <span>Gunakan level aturan asli tanpa eskalasi otomatis</span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Jenis Pelanggaran (Aturan PP)
                </label>
                <select
                  required
                  value={form.ruleId}
                  onChange={(e) => handleRuleChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.level}] {r.code} - {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Tanggal Terbit
                  </label>
                  <input
                    type="date"
                    required
                    value={form.issuedDate}
                    onChange={(e) => setForm({ ...form, issuedDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Masa Berlaku (Bulan)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={36}
                    required
                    value={form.validityMonths}
                    onChange={(e) => setForm({ ...form, validityMonths: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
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
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="cth: Hasil BAP tanggal ..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                  {submitting
                    ? 'Menerbitkan...'
                    : `Terbitkan ${escalatedPreviewLevel || 'Surat'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
