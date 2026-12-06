'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileWarning,
  ShieldAlert,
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

export default function EssWarningsPage() {
  const { currentUser } = useAuthStore();
  const { employees } = useEmployeeStore();
  const { companies } = useStructureStore();
  const { companyName: brandingCompanyName } = useBrandingStore();

  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const myEmployee = useMemo(() => {
    if (!currentUser) return null;
    const list = employees || [];
    if (currentUser.employeeId != null) {
      const byEmpId = list.find((e) => Number(e.id) === Number(currentUser.employeeId));
      if (byEmpId) return byEmpId;
    }
    if (currentUser.email) {
      return list.find((e) => e.email === currentUser.email) || null;
    }
    return null;
  }, [currentUser, employees]);

  const employeeId = currentUser?.employeeId || myEmployee?.id;

  const loadWarnings = async () => {
    if (!employeeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/disciplinary/warnings?employeeId=${employeeId}`);
      if (!res.ok) throw new Error('Gagal memuat riwayat surat peringatan');
      const data = await res.json();
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWarnings();
  }, [employeeId]);

  const handleAcknowledge = async (w) => {
    try {
      const res = await fetch('/api/disciplinary/warnings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: w.id, status: 'Acknowledged' }),
      });
      if (!res.ok) throw new Error('Gagal mengkonfirmasi penerimaan surat');
      await loadWarnings();
      setToast(`Surat ${w.letterNumber} telah dikonfirmasi diterima.`);
      setTimeout(() => setToast(''), 3000);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownload = async (w) => {
    const empCompany = (companies || []).find((c) => c.id === myEmployee?.companyId);
    await generateWarningPdf({
      warning: w,
      employeeName: myEmployee?.name || currentUser?.name || 'Karyawan',
      nik: myEmployee?.nik || '-',
      dept: myEmployee?.dept || '-',
      position: myEmployee?.position || '-',
      company: empCompany?.name || brandingCompanyName || 'PT PeopleHub Indonesia',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 w-full px-6 py-6">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 uppercase tracking-wider mb-1">
          <ShieldAlert className="w-4 h-4" />
          <span>Employee Self Service</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Surat Peringatan Saya</h1>
        <p className="text-sm text-gray-500 mt-1">
          Riwayat Teguran dan Surat Peringatan (SP) sesuai Peraturan Perusahaan.
        </p>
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

      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          Memuat data...
        </div>
      ) : warnings.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <FileWarning className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-gray-800">
            Catatan Disiplin Bersih
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Anda tidak memiliki catatan Teguran maupun Surat Peringatan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {warnings.map((w) => (
            <div
              key={w.id}
              className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-gray-800">
                    {w.letterNumber}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      LEVEL_BADGE_MAP[w.level] || 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {w.level}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      STATUS_BADGE_MAP[w.status] || 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {w.status}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-gray-900">
                  {w.violationTitle}
                </h3>
                <p className="text-sm text-gray-600">{w.violationDetail}</p>
                <div className="text-xs text-gray-500 flex flex-wrap gap-4 pt-1">
                  <span>Dasar: {w.pasal} ({w.ruleCode})</span>
                  <span>Tanggal Terbit: {w.issuedDate}</span>
                  <span>Berlaku s/d: {w.validUntil}</span>
                  <span>Diterbitkan oleh: {w.issuedByName || 'HRD'}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {w.status === 'Active' && (
                  <button
                    onClick={() => handleAcknowledge(w)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Konfirmasi Diterima</span>
                  </button>
                )}
                <button
                  onClick={() => handleDownload(w)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-xs font-medium hover:bg-gray-50 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh PDF</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
