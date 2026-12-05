'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Wallet,
  Plus,
  CheckCircle2,
  XCircle,
  ArrowUpCircle,
  Car,
  Users,
  Briefcase,
  GitBranch,
  History,
  Trash2,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'

const CATEGORIES_BY_DEPT = {
  GA: ['Servis Mobil', 'Bayar Orang / Jasa', 'BBM & Tol', 'Perlengkapan Kantor', 'Lainnya'],
  SALES: ['Operasional Sales', 'Entertaining Klien', 'Biaya Event / Promo', 'Transport & Akomodasi', 'Lainnya'],
}

const STATUS_BADGE = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-blue-50 text-blue-700 border-blue-200',
  Disbursed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
}

const fmtRp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`

export default function PettyCashWorkflowPage() {
  const { currentUser } = useAuthStore()
  const [funds, setFunds] = useState([])
  const [requests, setRequests] = useState([])
  const [ledgers, setLedgers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const [deptFilter, setDeptFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [activeView, setActiveView] = useState('requests') // requests | ledger

  const [modalOpen, setModalOpen] = useState(false)
  const [topUpModal, setTopUpModal] = useState(false)
  const [bpmModal, setBpmModal] = useState(null)

  const [form, setForm] = useState({
    department: 'GA',
    category: 'Servis Mobil',
    title: '',
    amount: '',
    neededDate: new Date().toISOString().slice(0, 10),
    vehiclePlate: '',
    description: '',
    attachmentName: '',
  })

  const [topUpForm, setTopUpForm] = useState({
    department: 'GA',
    amount: '',
    description: 'Top-Up Saldo Kas Kecil',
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
      const res = await fetch('/api/workflow/petty-cash')
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memuat data Petty Cash')
      setFunds(json.funds || [])
      setRequests(json.requests || [])
      setLedgers(json.ledgers || [])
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
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      return true
    })
  }, [requests, deptFilter, statusFilter])

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/workflow/petty-cash', {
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
      if (!json.success) throw new Error(json.error || 'Gagal membuat pengajuan')
      setModalOpen(false)
      setForm({
        department: 'GA',
        category: 'Servis Mobil',
        title: '',
        amount: '',
        neededDate: new Date().toISOString().slice(0, 10),
        vehiclePlate: '',
        description: '',
        attachmentName: '',
      })
      await loadData()
      showToast(`Pengajuan ${json.data.requestNumber} berhasil dibuat & dijalankan di BPM Engine.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleTopUp = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/workflow/petty-cash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'topup',
          ...topUpForm,
          amount: Number(topUpForm.amount),
          actorName: currentUser?.name || 'Finance',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal top-up saldo')
      setTopUpModal(false)
      setTopUpForm({ department: 'GA', amount: '', description: 'Top-Up Saldo Kas Kecil' })
      await loadData()
      showToast('Saldo Petty Cash berhasil ditambahkan.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAction = (reqItem, action) => {
    const labelMap = { approve: 'Setujui tahap ini', disburse: 'Cairkan dana & tambah saldo', reject: 'Tolak pengajuan' }
    setConfirmModal({
      item: reqItem,
      action,
      title: labelMap[action] || 'Konfirmasi Aksi',
      message: `${labelMap[action]} untuk ${reqItem.requestNumber}?`,
    })
  }

  const executeConfirmedAction = async () => {
    if (!confirmModal) return
    const { item: reqItem, action } = confirmModal
    setConfirmModal(null)
    if (action === 'delete') {
      try {
        const res = await fetch(`/api/workflow/petty-cash?id=${reqItem.id}`, { method: 'DELETE' })
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Gagal menghapus')
        await loadData()
        showToast(`Pengajuan ${reqItem.requestNumber} dihapus.`)
      } catch (err) {
        setError(err.message)
      }
      return
    }
    try {
      const res = await fetch('/api/workflow/petty-cash', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: reqItem.id,
          action,
          actorName: currentUser?.name || 'Approver',
          note: action === 'reject' ? 'Ditolak oleh approver' : 'Diproses via Petty Cash Workflow',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memproses aksi')
      await loadData()
      showToast(`Status ${reqItem.requestNumber} diperbarui menjadi ${json.data.status}.`)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDelete = (reqItem) => {
    setConfirmModal({
      item: reqItem,
      action: 'delete',
      title: 'Hapus Pengajuan Petty Cash',
      message: `Hapus pengajuan ${reqItem.requestNumber}?`,
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 w-full px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-1">
            <Wallet className="w-4 h-4" />
            <span>BPM Workflow · PostgreSQL</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Pengajuan &amp; Approval Petty Cash (GA &amp; Sales Dept)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Operasional General Affairs (Servis Mobil, Bayar Jasa/Orang) dan Sales Dept. Pengajuan yang cair otomatis <strong>menambah saldo Petty Cash</strong>, dan pemakaiannya dipotong dari Reimbursement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/workflow/reimbursement"
            className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            Reimbursement →
          </Link>
          <button
            onClick={() => setTopUpModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition"
          >
            <ArrowUpCircle className="w-4 h-4" />
            <span>Top-Up Saldo</span>
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Ajukan Petty Cash</span>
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

      {/* Fund Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {funds.map((f) => (
          <div
            key={f.id}
            className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {f.department}
                </span>
                <h2 className="text-base font-bold text-gray-900 mt-1.5">{f.departmentLabel}</h2>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500">Sisa Saldo Tersedia</p>
                <p className={`text-2xl font-bold ${f.currentBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {fmtRp(f.currentBalance)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-100 text-xs">
              <div>
                <p className="text-gray-400">Total Dana Masuk (Petty Cash &amp; Top-Up)</p>
                <p className="font-semibold text-emerald-700">+{fmtRp(f.totalTopUp)}</p>
              </div>
              <div>
                <p className="text-gray-400">Terpakai (Reimbursement)</p>
                <p className="font-semibold text-indigo-700">-{fmtRp(f.totalUsedReimbursement)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* View Switch + Filters */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveView('requests')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeView === 'requests' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Daftar Pengajuan ({requests.length})
            </button>
            <button
              onClick={() => setActiveView('ledger')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                activeView === 'ledger' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Mutasi Pemakaian Saldo ({ledgers.length})</span>
            </button>
          </div>

          {activeView === 'requests' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Departemen</option>
                <option value="GA">GA (General Affairs)</option>
                <option value="SALES">Sales Dept</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Status</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Disbursed">Disbursed (Cair)</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">Memuat data...</div>
        ) : activeView === 'requests' ? (
          filteredRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">Belum ada pengajuan Petty Cash.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
                    <th className="py-3 px-4">No. Pengajuan</th>
                    <th className="py-3 px-4">Dept &amp; Kategori</th>
                    <th className="py-3 px-4">Keperluan</th>
                    <th className="py-3 px-4">Nominal</th>
                    <th className="py-3 px-4">Progress BPM</th>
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
                        <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">
                          {r.department}
                        </span>
                        <span className="text-xs font-medium text-gray-700">{r.category}</span>
                        {r.vehiclePlate && (
                          <div className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                            <Car className="w-3 h-3" /> {r.vehiclePlate}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-gray-900">{r.title}</div>
                        <div className="text-xs text-gray-500 line-clamp-2">{r.description}</div>
                      </td>
                      <td className="py-3 px-4 font-bold text-gray-900 whitespace-nowrap">
                        {fmtRp(r.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1">
                          {(Array.isArray(r.steps) ? r.steps : []).map((st, i) => (
                            <span
                              key={i}
                              title={`${st.label}: ${st.status}`}
                              className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                                st.status === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : st.status === 'Rejected'
                                    ? 'bg-rose-100 text-rose-700'
                                    : st.status === 'Pending'
                                      ? 'bg-amber-100 text-amber-700'
                                      : 'bg-gray-100 text-gray-400'
                              }`}
                            >
                              {st.level}
                            </span>
                          ))}
                          <button
                            onClick={() => setBpmModal(r)}
                            title="Detail Alur BPM"
                            className="ml-1 p-1 rounded text-indigo-600 hover:bg-indigo-50"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Departemen</th>
                  <th className="py-3 px-4">Tipe Mutasi</th>
                  <th className="py-3 px-4">Referensi &amp; Keterangan</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ledgers.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4 text-xs text-gray-500">
                      {new Date(l.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-gray-700">
                      {l.fund?.department || '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          l.refType === 'TOP_UP'
                            ? 'bg-emerald-50 text-emerald-700'
                            : l.refType === 'REIMBURSEMENT'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {l.refType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-700">
                      <span className="font-mono font-semibold mr-1.5">{l.refNumber}</span>
                      {l.description}
                    </td>
                    <td className={`py-3 px-4 text-right font-bold ${l.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {l.amount >= 0 ? `+${fmtRp(l.amount)}` : `-${fmtRp(Math.abs(l.amount))}`}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-gray-800">
                      {fmtRp(l.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Request Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Ajukan Petty Cash Baru</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Departemen</label>
                  <select
                    value={form.department}
                    onChange={(e) => {
                      const dept = e.target.value
                      setForm({ ...form, department: dept, category: CATEGORIES_BY_DEPT[dept][0] })
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    <option value="GA">GA (General Affairs)</option>
                    <option value="SALES">Sales Dept</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  >
                    {(CATEGORIES_BY_DEPT[form.department] || CATEGORIES_BY_DEPT.GA).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Judul Keperluan</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="cth: Servis berkala Avanza B 1234 XYZ / Bayar tukang"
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
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Dibutuhkan</label>
                  <input
                    type="date"
                    required
                    value={form.neededDate}
                    onChange={(e) => setForm({ ...form, neededDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              {form.category === 'Servis Mobil' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Nomor Polisi / Kendaraan</label>
                  <input
                    type="text"
                    value={form.vehiclePlate}
                    onChange={(e) => setForm({ ...form, vehiclePlate: e.target.value })}
                    placeholder="cth: B 1234 XYZ"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Rincian / Keterangan</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">
                  {saving ? 'Menyimpan...' : 'Kirim ke BPM Workflow'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Top-up Modal */}
      {topUpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Top-Up Saldo Petty Cash</h3>
              <button onClick={() => setTopUpModal(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form onSubmit={handleTopUp} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Departemen</label>
                <select
                  value={topUpForm.department}
                  onChange={(e) => setTopUpForm({ ...topUpForm, department: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  <option value="GA">GA (General Affairs)</option>
                  <option value="SALES">Sales Dept</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nominal Top-Up (Rp)</label>
                <input
                  type="number"
                  min={1000}
                  required
                  value={topUpForm.amount}
                  onChange={(e) => setTopUpForm({ ...topUpForm, amount: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={topUpForm.description}
                  onChange={(e) => setTopUpForm({ ...topUpForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" onClick={() => setTopUpModal(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg font-semibold">
                  {saving ? 'Menyimpan...' : 'Proses Top-Up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BPM Instance Modal */}
      {bpmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                BPM Process: {bpmModal.requestNumber}
              </h3>
              <button onClick={() => setBpmModal(null)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <div className="text-xs text-gray-500">
                Process Key: <span className="font-mono font-semibold text-gray-800">petty-cash-process</span> ·
                Instance ID: <span className="font-mono font-semibold text-gray-800">#{bpmModal.processInstanceId || '-'}</span>
                {bpmModal.flowableProcessInstanceId ? ` · Flowable: ${bpmModal.flowableProcessInstanceId}` : ''}
              </div>
              <div className="space-y-2 pt-2">
                {(Array.isArray(bpmModal.steps) ? bpmModal.steps : []).map((s, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-gray-200 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-gray-900">Level {s.level}: {s.label}</div>
                      {s.actorName && (
                        <div className="text-xs text-gray-500 mt-0.5">
                          Oleh {s.actorName} ({s.actedAt}) {s.note ? `— "${s.note}"` : ''}
                        </div>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[s.status] || 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                      {s.status}
                    </span>
                  </div>
                ))}
              </div>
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
