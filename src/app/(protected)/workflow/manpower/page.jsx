'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  UserPlus,
  Plus,
  CheckCircle2,
  XCircle,
  GitBranch,
  Trash2,
  X,
  ArrowRight,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'

const STATUS_BADGE = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Fulfilled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
}

const DEFAULT_DIVISIONS = [
  'Operations & GA',
  'Sales & Marketing',
  'Finance & Accounting',
  'Human Resources',
  'IT & Engineering',
  'Supply Chain & Warehouse',
]

export default function ManpowerWorkflowPage() {
  const { currentUser } = useAuthStore()
  const [requests, setRequests] = useState([])
  const [departmentsList, setDepartmentsList] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const [divFilter, setDivFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [bpmModal, setBpmModal] = useState(null)

  const [form, setForm] = useState({
    division: 'Sales & Marketing',
    department: '',
    positionTitle: '',
    headcount: 1,
    employmentType: 'PKWTT / Tetap',
    requestReason: 'Penambahan Baru (Expansion)',
    targetJoinDate: '',
    priority: 'Normal',
    minEducation: 'S1',
    experienceYears: '1-2 Tahun',
    salaryRange: '',
    jobDescription: '',
    justification: '',
  })

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [mpRes, empRes] = await Promise.all([
        fetch('/api/workflow/manpower'),
        fetch('/api/employees').catch(() => null),
      ])
      const mpJson = await mpRes.json()
      if (!mpJson.success) throw new Error(mpJson.error || 'Gagal memuat Permintaan SDM')
      setRequests(mpJson.requests || [])

      if (empRes && empRes.ok) {
        const empJson = await empRes.json()
        const rows = Array.isArray(empJson?.data) ? empJson.data : Array.isArray(empJson) ? empJson : []
        const depts = [...new Set(rows.map((e) => e.dept).filter(Boolean))].sort()
        setDepartmentsList(depts)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const summary = useMemo(() => {
    return {
      totalReq: requests.length,
      totalHeadcount: requests.reduce((s, r) => s + (Number(r.headcount) || 0), 0),
      pending: requests.filter((r) => r.status === 'Pending').length,
      approved: requests.filter((r) => r.status === 'Approved' || r.status === 'Fulfilled').length,
    }
  }, [requests])

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (divFilter !== 'ALL' && r.division !== divFilter) return false
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      return true
    })
  }, [requests, divFilter, statusFilter])

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/workflow/manpower', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          headcount: Number(form.headcount) || 1,
          requesterId: currentUser?.id || 1,
          requesterName: currentUser?.name || 'Pemohon',
          companyName: currentUser?.company || '',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal mengirim Permintaan SDM')
      setModalOpen(false)
      setForm({
        division: 'Sales & Marketing',
        department: '',
        positionTitle: '',
        headcount: 1,
        employmentType: 'PKWTT / Tetap',
        requestReason: 'Penambahan Baru (Expansion)',
        targetJoinDate: '',
        priority: 'Normal',
        minEducation: 'S1',
        experienceYears: '1-2 Tahun',
        salaryRange: '',
        jobDescription: '',
        justification: '',
      })
      await loadData()
      showToast(`Permintaan SDM ${json.data.requestNumber} berhasil dikirim ke BPM Engine.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const [confirmModal, setConfirmModal] = useState(null)

  const handleAction = (item, action) => {
    const labelMap = { approve: 'Setujui tahap ini', reject: 'Tolak permintaan', fulfill: 'Tandai terpenuhi' }
    setConfirmModal({
      item,
      action,
      title: labelMap[action] || 'Konfirmasi Aksi',
      message: `${labelMap[action]} untuk ${item.requestNumber}?`,
    })
  }

  const executeConfirmedAction = async () => {
    if (!confirmModal) return
    const { item, action } = confirmModal
    setConfirmModal(null)
    if (action === 'delete') {
      try {
        const res = await fetch(`/api/workflow/manpower?id=${item.id}`, { method: 'DELETE' })
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Gagal menghapus')
        await loadData()
        showToast(`Permintaan ${item.requestNumber} dihapus.`)
      } catch (err) {
        setError(err.message)
      }
      return
    }
    try {
      const res = await fetch('/api/workflow/manpower', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action,
          actorName: currentUser?.name || 'Approver',
          note: action === 'reject' ? 'Ditolak oleh approver' : 'Disetujui via Manpower BPM',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memproses')
      await loadData()
      showToast(`Status ${item.requestNumber} diperbarui menjadi ${json.data.status}.`)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDelete = (item) => {
    setConfirmModal({
      item,
      action: 'delete',
      title: 'Hapus Permintaan SDM',
      message: `Hapus permintaan ${item.requestNumber}?`,
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 w-full px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 uppercase tracking-wider mb-1">
            <UserPlus className="w-4 h-4" />
            <span>BPM Workflow · Seluruh Divisi</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Permintaan SDM (Manpower Request)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Pengajuan penambahan atau penggantian SDM lintas divisi dengan approval bertingkat (Div/Dept Head → HRD → Director) sebelum masuk ke Recruitment.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/hr/recruitment/job-requisition"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            <span>Job Requisition</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Ajukan Permintaan SDM</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Total Request</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{summary.totalReq}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Total Headcount Diminta</p>
          <p className="text-2xl font-bold text-violet-700 mt-1">{summary.totalHeadcount} org</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Menunggu Approval</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{summary.pending}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Disetujui (Siap Rekrut)</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.approved}</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-2">
          <select
            value={divFilter}
            onChange={(e) => setDivFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Divisi</option>
            {DEFAULT_DIVISIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">Memuat data permintaan SDM...</div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">Belum ada Permintaan SDM.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
                  <th className="py-3 px-4">No. MPR</th>
                  <th className="py-3 px-4">Divisi &amp; Dept</th>
                  <th className="py-3 px-4">Posisi &amp; Headcount</th>
                  <th className="py-3 px-4">Alasan &amp; Target</th>
                  <th className="py-3 px-4">BPM</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-gray-800">{r.requestNumber}</div>
                      <div className="text-xs text-gray-500">{r.requesterName}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">{r.division}</div>
                      <div className="text-xs text-gray-500">{r.department || '-'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">
                        {r.positionTitle}{' '}
                        <span className="text-xs font-bold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full">
                          {r.headcount} org
                        </span>
                      </div>
                      <div className="text-xs text-gray-500">{r.employmentType} · {r.priority}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">
                      <div>{r.requestReason}</div>
                      {r.targetJoinDate && <div className="text-gray-400">Target Join: {r.targetJoinDate}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => setBpmModal(r)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        <span>Step {r.currentStep}/3</span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[r.status] || 'bg-gray-100'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {r.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => handleAction(r, 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleAction(r, 'reject')}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                            >
                              Tolak
                            </button>
                            <button
                              onClick={() => handleDelete(r)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {r.status === 'Approved' && (
                          <>
                            <Link
                              href={`/hr/recruitment/job-requisition?fromManpower=1&publicTitle=${encodeURIComponent(r.positionTitle || '')}&headcount=${r.headcount || 1}&priority=${encodeURIComponent(r.priority === 'Urgent' ? 'High' : 'Medium')}&notes=${encodeURIComponent(`Dari Manpower Request ${r.requestNumber} (${r.division || ''} / ${r.department || ''})`)}`}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                            >
                              Buka Recruitment →
                            </Link>
                            <button
                              onClick={() => handleAction(r, 'fulfill')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              Terpenuhi
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Ajukan Permintaan SDM (Manpower Request)</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Divisi</label>
                  <select
                    value={form.division}
                    onChange={(e) => setForm({ ...form, division: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    {DEFAULT_DIVISIONS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Departemen / Bagian</label>
                  <input
                    type="text"
                    list="mp-dept-list"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="cth: Sales GT / Warehouse"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                  <datalist id="mp-dept-list">
                    {departmentsList.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Posisi / Jabatan</label>
                  <input
                    type="text"
                    required
                    value={form.positionTitle}
                    onChange={(e) => setForm({ ...form, positionTitle: e.target.value })}
                    placeholder="cth: Sales Executive / Staff Gudang"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Jumlah (Org)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.headcount}
                    onChange={(e) => setForm({ ...form, headcount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Status Kepegawaian</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    <option value="PKWTT / Tetap">PKWTT / Tetap</option>
                    <option value="PKWT / Kontrak">PKWT / Kontrak</option>
                    <option value="Magang / Freelance">Magang / Freelance</option>
                    <option value="Outsource">Outsource</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Alasan Permintaan</label>
                  <select
                    value={form.requestReason}
                    onChange={(e) => setForm({ ...form, requestReason: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    <option value="Penambahan Baru (Expansion)">Penambahan Baru (Expansion)</option>
                    <option value="Penggantian Resign (Replacement)">Penggantian Resign (Replacement)</option>
                    <option value="Proyek Khusus">Proyek Khusus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Target Join</label>
                  <input
                    type="date"
                    value={form.targetJoinDate}
                    onChange={(e) => setForm({ ...form, targetJoinDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Prioritas</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Pendidikan Min.</label>
                  <input
                    type="text"
                    value={form.minEducation}
                    onChange={(e) => setForm({ ...form, minEducation: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Justifikasi Kebutuhan</label>
                <textarea
                  rows={2}
                  value={form.justification}
                  onChange={(e) => setForm({ ...form, justification: e.target.value })}
                  placeholder="Alasan bisnis atau penggantian posisi..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-violet-600 text-white rounded-lg font-semibold hover:bg-violet-700">
                  {saving ? 'Mengirim...' : 'Kirim ke BPM Workflow'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BPM Modal */}
      {bpmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">BPM Process: {bpmModal.requestNumber}</h3>
              <button onClick={() => setBpmModal(null)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="p-6 space-y-2 text-sm">
              <div className="text-xs text-gray-500 mb-2">
                Process Key: <span className="font-mono font-semibold text-gray-800">manpower-request-process</span> ·
                Instance ID: <span className="font-mono font-semibold text-gray-800">#{bpmModal.processInstanceId || '-'}</span>
              </div>
              {(Array.isArray(bpmModal.steps) ? bpmModal.steps : []).map((s, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-gray-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-900">Level {s.level}: {s.label}</div>
                    {s.actorName && (
                      <div className="text-xs text-gray-500 mt-0.5">Oleh {s.actorName} ({s.actedAt})</div>
                    )}
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[s.status] || 'bg-gray-100 text-gray-500'}`}>
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-gray-900">{confirmModal.title}</h3>
            <p className="text-sm text-gray-600">{confirmModal.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-xl text-sm font-semibold text-white ${
                  confirmModal.action === 'reject' || confirmModal.action === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
