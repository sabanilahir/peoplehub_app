'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/store/authStore'
import { useEmployeeStore } from '@/store/employeeStore'
import { useEmployeeDocumentStore } from '@/store/employeeDocumentStore'
import { useDocumentTypeStore } from '@/store/documentTypeStore'
import {
  useOnboardingPersonalStore,
  computePersonalCompletion,
} from '@/store/onboardingPersonalStore'
import {
  CheckCircle2,
  FileText,
  Mail,
  Search,
  ShieldCheck,
  UserCheck,
  Download,
  Eye,
  X,
  Settings,
} from 'lucide-react'

export default function HrOnboardingTrackerPage() {
  const { currentUser } = useAuthStore()
  const { employees } = useEmployeeStore()
  const { documents } = useEmployeeDocumentStore()
  const { types: docTypes } = useDocumentTypeStore()
  const { records: personalRecords, markVerified } = useOnboardingPersonalStore()

  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all') // 'all' | 'incomplete' | 'ready' | 'verified'
  const [selectedEmp, setSelectedEmp] = useState(null)
  const [sendingEmailId, setSendingEmailId] = useState(null)
  const [toast, setToast] = useState(null)

  const flash = (text, type = 'success') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3500)
  }

  const activeDocTypes = useMemo(
    () => (docTypes || []).filter(d => d.active !== false),
    [docTypes]
  )
  const mandatoryDocTypes = useMemo(
    () => activeDocTypes.filter(d => d.mandatory),
    [activeDocTypes]
  )

  const rows = useMemo(() => {
    return (employees || [])
      .filter(e => !e.status || e.status === 'Active')
      .map(emp => {
        const extra = personalRecords?.[String(emp.id)] || {}
        const empDocs = (documents || []).filter(d => Number(d.employeeId) === Number(emp.id))
        const personal = computePersonalCompletion(emp, extra)
        const mandatoryUploaded = mandatoryDocTypes.filter(dt =>
          empDocs.some(d => d.category === dt.name)
        ).length
        const mandatoryTotal = mandatoryDocTypes.length
        const docPct = mandatoryTotal > 0 ? Math.round((mandatoryUploaded / mandatoryTotal) * 100) : 100
        const isComplete = personal.pct === 100 && docPct === 100
        const isVerified = Boolean(extra?.verifiedAt)
        return {
          emp,
          extra,
          empDocs,
          personal,
          mandatoryUploaded,
          mandatoryTotal,
          docPct,
          isComplete,
          isVerified,
        }
      })
  }, [employees, personalRecords, documents, mandatoryDocTypes])

  const stats = useMemo(() => {
    const total = rows.length
    const verified = rows.filter(r => r.isVerified).length
    const complete = rows.filter(r => r.isComplete).length
    const incomplete = total - complete
    return { total, verified, complete, incomplete }
  }, [rows])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter(r => {
      if (filterStatus === 'incomplete' && r.isComplete) return false
      if (filterStatus === 'ready' && (!r.isComplete || r.isVerified)) return false
      if (filterStatus === 'verified' && !r.isVerified) return false
      if (!q) return true
      return (
        String(r.emp.name || '').toLowerCase().includes(q) ||
        String(r.emp.nik || '').toLowerCase().includes(q) ||
        String(r.emp.dept || '').toLowerCase().includes(q)
      )
    })
  }, [rows, filterStatus, search])

  const handleSendReminder = async (row) => {
    const email = row.emp.email || row.emp.personalEmail
    if (!email || !email.includes('@')) {
      flash(`Email untuk ${row.emp.name} belum tersedia.`, 'error')
      return
    }
    setSendingEmailId(row.emp.id)
    try {
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: email,
          eventKey: 'onboarding_reminder',
          subject: `Pengingat Kelengkapan Form Personal & Dokumen HR — ${row.emp.name}`,
          body: `Halo ${row.emp.name},\n\nMohon segera melengkapi **Form Personal** (${row.personal.pct}%) dan **Dokumen Wajib HR** (${row.mandatoryUploaded}/${row.mandatoryTotal}) Anda melalui menu **My Onboarding** di portal PeopleHub.\n\nTerima kasih,\nTim HR`,
          ctaText: 'Lengkapi Sekarang',
          ctaUrl: '/ess/onboarding',
          recipientName: row.emp.name,
        }),
      })
      const data = await res.json()
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Gagal mengirim pengingat email')
      }
      flash(`Email pengingat dikirim ke ${row.emp.name} (${email}).`)
    } catch (err) {
      flash(err.message, 'error')
    } finally {
      setSendingEmailId(null)
    }
  }

  const selectedRow = useMemo(() => {
    if (!selectedEmp) return null
    return rows.find(r => Number(r.emp.id) === Number(selectedEmp)) || null
  }, [selectedEmp, rows])

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {toast && (
        <div className={`px-4 py-3 rounded-xl border text-sm font-semibold shadow-sm ${
          toast.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-600">HR Onboarding</p>
          <h1 className="text-2xl font-bold text-gray-900 mt-0.5">Monitor Form Personal & Dokumen Wajib HR</h1>
          <p className="text-sm text-gray-500 mt-1">
            Pantau dan verifikasi kelengkapan biodata serta dokumen persyaratan HR dari karyawan.
          </p>
        </div>
        <Link
          href="/sysadmin/settings/master-document-types"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-xs"
        >
          <Settings size={15} />
          Atur Jenis Dokumen Wajib
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Total Karyawan Aktif</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Belum Lengkap</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{stats.incomplete}</div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Lengkap (100%)</div>
          <div className="text-2xl font-bold text-teal-600 mt-1">{stats.complete}</div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Terverifikasi HR</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{stats.verified}</div>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-gray-50/70">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, atau departemen..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm bg-white outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'incomplete', label: 'Belum Lengkap' },
              { id: 'ready', label: 'Siap Verifikasi' },
              { id: 'verified', label: 'Terverifikasi' },
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterStatus(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filterStatus === f.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b text-xs font-semibold text-gray-600 uppercase">
              <tr>
                <th className="px-5 py-3">Karyawan</th>
                <th className="px-5 py-3">Form Personal</th>
                <th className="px-5 py-3">Dokumen Wajib HR</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredRows.slice(0, 60).map(row => (
                <tr key={row.emp.id} className="hover:bg-gray-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-gray-900">{row.emp.name}</div>
                    <div className="text-xs text-gray-500">{row.emp.nik} · {row.emp.dept || '-'}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-600" style={{ width: `${row.personal.pct}%` }} />
                      </div>
                      <span className="text-xs font-semibold text-gray-700">{row.personal.pct}%</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      row.docPct === 100
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {row.mandatoryUploaded}/{row.mandatoryTotal} Dokumen
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    {row.isVerified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck size={13} /> Terverifikasi
                      </span>
                    ) : row.isComplete ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        <UserCheck size={13} /> Lengkap (Perlu Cek)
                      </span>
                    ) : (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">
                        Proses Pengisian
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedEmp(row.emp.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
                      >
                        <Eye size={13} /> Detail
                      </button>
                      {!row.isComplete && (
                        <button
                          type="button"
                          disabled={sendingEmailId === row.emp.id}
                          onClick={() => handleSendReminder(row)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-700 cursor-pointer disabled:opacity-50"
                        >
                          <Mail size={13} />
                          {sendingEmailId === row.emp.id ? '...' : 'Ingatkan'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-gray-400">
                    Tidak ada karyawan yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail & Verifikasi */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{selectedRow.emp.name}</h2>
                <p className="text-xs text-gray-500">{selectedRow.emp.nik} · {selectedRow.emp.dept || '-'} · {selectedRow.emp.position || '-'}</p>
              </div>
              <button type="button" onClick={() => setSelectedEmp(null)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-200">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-sm">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Data Form Personal ({selectedRow.personal.pct}%)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-100 text-xs">
                  <div><span className="text-gray-500">No. KTP:</span> <strong className="text-gray-900">{selectedRow.emp.ktp || '-'}</strong></div>
                  <div><span className="text-gray-500">No. HP:</span> <strong className="text-gray-900">{selectedRow.emp.phone || '-'}</strong></div>
                  <div><span className="text-gray-500">TTL:</span> <strong className="text-gray-900">{[selectedRow.emp.birthPlace, selectedRow.emp.birthDate].filter(Boolean).join(', ') || '-'}</strong></div>
                  <div><span className="text-gray-500">Status Nikah:</span> <strong className="text-gray-900">{selectedRow.emp.maritalStatus || '-'}</strong></div>
                  <div className="sm:col-span-2"><span className="text-gray-500">Alamat:</span> <strong className="text-gray-900">{selectedRow.emp.address || '-'}</strong></div>
                  <div><span className="text-gray-500">NPWP:</span> <strong className="text-gray-900">{selectedRow.extra?.npwp || '-'}</strong></div>
                  <div><span className="text-gray-500">BPJS Kes / TK:</span> <strong className="text-gray-900">{[selectedRow.extra?.bpjsKesehatan, selectedRow.extra?.bpjsKetenagakerjaan].filter(Boolean).join(' / ') || '-'}</strong></div>
                  <div><span className="text-gray-500">Kontak Darurat:</span> <strong className="text-gray-900">{selectedRow.extra?.emergencyName ? `${selectedRow.extra.emergencyName} (${selectedRow.extra.emergencyRelation || '-'}) - ${selectedRow.extra.emergencyPhone || '-'}` : '-'}</strong></div>
                  <div><span className="text-gray-500">Rekening Bank:</span> <strong className="text-gray-900">{selectedRow.extra?.bankAccountNumber ? `${selectedRow.extra.bankName || ''} ${selectedRow.extra.bankAccountNumber} a.n ${selectedRow.extra.bankAccountHolder || '-'}` : '-'}</strong></div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                  Dokumen Diupload ({selectedRow.empDocs.length} file · Wajib {selectedRow.mandatoryUploaded}/{selectedRow.mandatoryTotal})
                </h3>
                <div className="space-y-2">
                  {activeDocTypes.map(dt => {
                    const matched = selectedRow.empDocs.filter(d => d.category === dt.name)
                    return (
                      <div key={dt.id} className="flex items-center justify-between p-3 rounded-xl border border-gray-100 bg-white">
                        <div>
                          <span className="font-semibold text-gray-800 text-xs">{dt.name}</span>
                          {dt.mandatory && <span className="ml-2 text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">Wajib</span>}
                        </div>
                        {matched.length === 0 ? (
                          <span className="text-xs text-gray-400 italic">Belum diupload</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {matched.map(doc => (
                              <a
                                key={doc.id}
                                href={doc.dataUrl || '#'}
                                download={doc.fileName}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-xs font-semibold hover:bg-teal-100"
                              >
                                <FileText size={12} />
                                {doc.fileName}
                                <Download size={12} />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
              <div className="text-xs text-gray-500">
                {selectedRow.isVerified
                  ? `Diverifikasi oleh ${selectedRow.extra.verifiedByHr} pada ${new Date(selectedRow.extra.verifiedAt).toLocaleString('id-ID')}`
                  : 'Belum diverifikasi oleh HR'}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setSelectedEmp(null)} className="px-4 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-white cursor-pointer">
                  Tutup
                </button>
                {!selectedRow.isVerified && (
                  <button
                    type="button"
                    onClick={() => {
                      markVerified(selectedRow.emp.id, currentUser?.name || 'HR')
                      flash(`Kelengkapan onboarding ${selectedRow.emp.name} ditandai Terverifikasi HR.`)
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    <CheckCircle2 size={15} />
                    Tandai Terverifikasi HR
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
