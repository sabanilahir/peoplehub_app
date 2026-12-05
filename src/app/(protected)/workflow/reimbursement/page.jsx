'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Receipt,
  Plus,
  CheckCircle2,
  XCircle,
  GitBranch,
  Trash2,
  X,
  Wallet,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'

const REIMB_CATEGORIES = [
  'Servis / BBM',
  'Operasional Lapangan',
  'Transport & Akomodasi',
  'Kesehatan',
  'Perlengkapan Kerja',
  'Lainnya',
]

const STATUS_BADGE = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-blue-50 text-blue-700 border-blue-200',
  Disbursed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
}

const fmtRp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`

export default function ReimbursementWorkflowPage() {
  const { currentUser } = useAuthStore()
  const [funds, setFunds] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const [sourceFilter, setSourceFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [bpmModal, setBpmModal] = useState(null)

  const [form, setForm] = useState({
    department: 'GA',
    category: 'Operasional Lapangan',
    title: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    fundingSource: 'POTONG_PETTY_CASH',
    pettyCashDepartment: 'GA',
    description: '',
    attachmentName: '',
  })

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const [confirmModal, setConfirmModal] = useState(null)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/workflow/reimbursement')
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memuat data Reimbursement')
      setFunds(json.funds || [])
      setRequests(json.requests || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (sourceFilter !== 'ALL' && r.fundingSource !== sourceFilter) return false
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      return true
    })
  }, [requests, sourceFilter, statusFilter])

  const selectedFund = useMemo(
    () => funds.find((f) => f.department === form.pettyCashDepartment),
    [funds, form.pettyCashDepartment]
  )

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/workflow/reimbursement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          requesterId: currentUser?.id || 1,
          requesterName: currentUser?.name || 'Pemohon',
          requesterNik: currentUser?.nik || '',
          companyName: currentUser?.company || '',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal membuat klaim')
      setModalOpen(false)
      setForm({
        department: 'GA',
        category: 'Operasional Lapangan',
        title: '',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        fundingSource: 'POTONG_PETTY_CASH',
        pettyCashDepartment: 'GA',
        description: '',
        attachmentName: '',
      })
      await loadData()
      showToast(`Klaim ${json.data.requestNumber} berhasil diajukan ke BPM Engine.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAction = (item, action) => {
    const labelMap = { approve: 'Setujui tahap ini', disburse: 'Cairkan & potong saldo', reject: 'Tolak klaim' }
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
        const res = await fetch(`/api/workflow/reimbursement?id=${item.id}`, { method: 'DELETE' })
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Gagal menghapus')
        await loadData()
        showToast(`Klaim ${item.requestNumber} dihapus.`)
      } catch (err) {
        setError(err.message)
      }
      return
    }
    try {
      const res = await fetch('/api/workflow/reimbursement', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action,
          actorName: currentUser?.name || 'Approver',
          note: action === 'reject' ? 'Ditolak oleh approver' : 'Diproses via Reimbursement BPM',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memproses klaim')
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
      title: 'Hapus Klaim Reimbursement',
      message: `Hapus klaim ${item.requestNumber}?`,
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 w-full px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 uppercase tracking-wider mb-1">
            <Receipt className="w-4 h-4" />
            <span>BPM Workflow · Terhubung ke Petty Cash</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Pengajuan &amp; Approval Reimbursement
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Klaim biaya operasional karyawan. Jika memilih sumber dana <strong>Potong Petty Cash</strong>, saldo Petty Cash departemen terkait otomatis berkurang saat cair.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/workflow/petty-cash"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span>Lihat Saldo Petty Cash</span>
          </Link>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Ajukan Reimbursement</span>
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

      {/* Petty Cash Live Balance Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {funds.map((f) => (
          <div key={f.id} className="bg-white rounded-2xl border border-gray-200 px-5 py-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">Saldo Petty Cash · {f.departmentLabel}</p>
              <p className="text-xs text-indigo-600 mt-0.5">
                Sudah terpakai Reimbursement: {fmtRp(f.totalUsedReimbursement)}
              </p>
            </div>
            <p className="text-xl font-bold text-emerald-700">{fmtRp(f.currentBalance)}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Sumber Dana</option>
              <option value="POTONG_PETTY_CASH">Potong Petty Cash</option>
              <option value="TRANSFER_FINANCE">Transfer Finance</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Disbursed">Disbursed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">Memuat data klaim...</div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">Belum ada pengajuan Reimbursement.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
                  <th className="py-3 px-4">No. Klaim</th>
                  <th className="py-3 px-4">Karyawan &amp; Kategori</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4">Sumber Dana</th>
                  <th className="py-3 px-4">Nominal</th>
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
                      <div className="text-xs text-gray-500">{r.expenseDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">{r.requesterName}</div>
                      <div className="text-xs text-gray-500">{r.category}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-gray-900">{r.title}</div>
                      <div className="text-xs text-gray-500 line-clamp-2">{r.description}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {r.fundingSource === 'POTONG_PETTY_CASH' ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                          Potong Petty Cash ({r.pettyCashDepartment || 'GA'})
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                          Transfer Finance
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900 whitespace-nowrap">
                      {fmtRp(r.amount)}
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
                      <div className="inline-flex items-center gap-1">
                        {(r.status === 'Pending' || r.status === 'Approved') && (
                          <>
                            <button
                              onClick={() => handleAction(r, r.currentStep >= 3 ? 'disburse' : 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              {r.currentStep >= 3 ? 'Cairkan' : 'Approve'}
                            </button>
                            <button
                              onClick={() => handleAction(r, 'reject')}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                            >
                              Tolak
                            </button>
                          </>
                        )}
                        {r.status === 'Pending' && (
                          <button
                            onClick={() => handleDelete(r)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Ajukan Klaim Reimbursement</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Kategori Klaim</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    {REIMB_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Transaksi</label>
                  <input
                    type="date"
                    required
                    value={form.expenseDate}
                    onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Judul Klaim</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="cth: Reimburse BBM kunjungan klien Bekasi"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Sumber Dana</label>
                  <select
                    value={form.fundingSource}
                    onChange={(e) => setForm({ ...form, fundingSource: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    <option value="POTONG_PETTY_CASH">Potong Saldo Petty Cash</option>
                    <option value="TRANSFER_FINANCE">Transfer Finance</option>
                  </select>
                </div>
              </div>

              {form.fundingSource === 'POTONG_PETTY_CASH' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <label className="block text-xs font-semibold text-amber-900">
                    Potong Saldo Petty Cash Departemen
                  </label>
                  <select
                    value={form.pettyCashDepartment}
                    onChange={(e) => setForm({ ...form, pettyCashDepartment: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-amber-300 rounded-lg bg-white"
                  >
                    <option value="GA">GA (General Affairs)</option>
                    <option value="SALES">Sales Dept</option>
                  </select>
                  {selectedFund && (
                    <p className="text-xs text-amber-800">
                      Sisa saldo saat ini: <strong>{fmtRp(selectedFund.currentBalance)}</strong>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Keterangan / No. Nota</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700">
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
                Process Key: <span className="font-mono font-semibold text-gray-800">reimbursement-process</span> ·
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
