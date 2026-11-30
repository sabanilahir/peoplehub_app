'use client'

import React, { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import {
  Coins,
  Plus,
  Download,
  Upload,
  CheckCircle2,
  XCircle,
  Trash2,
  FileSpreadsheet,
  Save,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { generateResellerCommissionPdf } from '@/lib/resellerCommissionPdf'

const fmtRp = (v) => `Rp ${Math.round(Number(v || 0)).toLocaleString('id-ID')}`

const STATUS_BADGE = {
  Draft: 'bg-gray-100 text-gray-700 border-gray-200',
  Proposed: 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-blue-50 text-blue-800 border-blue-200',
  Acknowledged: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
}

const SAMPLE_WANDA = {
  docNumber: '004/FPKS/IV/2026',
  periodLabel: 'Agustus 2026',
  printDate: '2026-08-03',
  salesName: 'Wanda Haptasari',
  department: 'Sales Dept.',
  companyName: 'PT. RANS KOSMETIKA INDONESIA',
  monthlyTarget: 565000000,
  commissionRatePct: 0.2,
  incomingTransfer: 0,
  bankName: 'Bank Central Asia (BCA)',
  bankAccountNo: '5940926680',
  bankAccountName: 'Wanda Haptasari',
  notes: '',
  orders: [
    { orderDate: '2026-06-29', resellerName: 'Nova maulida', salesOrderNo: 'SO/SLV/29/06/2026/1166', unitPrice: 69420, cartonQty: 0, totalOrderAmount: 416520, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-06-29', resellerName: 'Nova maulida', salesOrderNo: 'SO/SLV/29/06/2026/1166', unitPrice: 116220, cartonQty: 1, totalOrderAmount: 2091960, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-06-30', resellerName: 'Kristian Arief Sutjiadi', salesOrderNo: 'SO/SLV/30/06/2026/1167', unitPrice: 69420, cartonQty: 5, totalOrderAmount: 7913880, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-06-30', resellerName: 'Kristian Arief Sutjiadi', salesOrderNo: 'SO/SLV/30/06/2026/1167', unitPrice: 77220, cartonQty: 1.5, totalOrderAmount: 2779920, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-07-02', resellerName: 'Chetrine jemmy', salesOrderNo: 'SO/SLV/02/07/2026/1168', unitPrice: 116220, cartonQty: 3, totalOrderAmount: 6973200, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-07-09', resellerName: 'Jo Rina', salesOrderNo: 'SO/CO/08/07/2026/515', unitPrice: 67640, cartonQty: 6, totalOrderAmount: 9740160, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-07-24', resellerName: 'Liem Renaldo Philipus', salesOrderNo: 'SO/SLV/24/07/2026/1176', unitPrice: 67640, cartonQty: 20, totalOrderAmount: 32061360, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-07-24', resellerName: 'Feby Syafitri', salesOrderNo: 'SO/SLV/24/07/2026/1177', unitPrice: 77220, cartonQty: 10, totalOrderAmount: 18532800, paymentStatus: 'Paid', financeChecklist: true },
    { orderDate: '2026-07-28', resellerName: 'Jo Rina', salesOrderNo: 'SO/CO/28/07/2026/516', unitPrice: 67640, cartonQty: 11, totalOrderAmount: 17856960, paymentStatus: 'Paid', financeChecklist: true },
  ],
}

export default function ResellerCommissionPage() {
  const { currentUser } = useAuthStore()
  const [reports, setReports] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [newForm, setNewForm] = useState({
    docNumber: '',
    periodLabel: 'Agustus 2026',
    printDate: new Date().toISOString().slice(0, 10),
    salesName: '',
    department: 'Sales Dept.',
    companyName: 'PT. RANS KOSMETIKA INDONESIA',
    monthlyTarget: 565000000,
    commissionRatePct: 0.2,
    incomingTransfer: 0,
    bankName: 'Bank Central Asia (BCA)',
    bankAccountNo: '',
    bankAccountName: '',
  })

  // Inline new order row
  const [rowDraft, setRowDraft] = useState({
    orderDate: new Date().toISOString().slice(0, 10),
    resellerName: '',
    salesOrderNo: '',
    unitPrice: '',
    cartonQty: '',
    totalOrderAmount: '',
    paymentStatus: 'Paid',
    remarks: '',
  })

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const loadReports = async (selectIdAfter = null) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/commission/reseller')
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memuat data komisi reseller')
      const rows = json.data || []
      setReports(rows)
      if (selectIdAfter) {
        setSelectedId(selectIdAfter)
      } else if (rows.length > 0 && !rows.some((r) => r.id === selectedId)) {
        setSelectedId(rows[0].id)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, [])

  const selected = useMemo(
    () => reports.find((r) => r.id === selectedId) || null,
    [reports, selectedId]
  )

  const kpi = useMemo(() => {
    return {
      totalReports: reports.length,
      totalGmv: reports.reduce((s, r) => s + (r.subtotalOrderAmount || 0) + (r.incomingTransfer || 0), 0),
      totalPaid: reports.reduce((s, r) => s + (r.finalPayoutAmount || 0), 0),
      totalUnpaid: reports.reduce((s, r) => s + (r.totalCommissionUnpaid || 0), 0),
    }
  }, [reports])

  const handleCreateReport = async (payload) => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/commission/reseller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal membuat form komisi')
      setCreateOpen(false)
      await loadReports(json.data.id)
      showToast(`Form ${json.data.docNumber} berhasil dibuat.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const updateSelectedOrders = async (nextOrders, patch = {}) => {
    if (!selected) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/commission/reseller', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selected.id,
          ...patch,
          orders: nextOrders,
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal menyimpan perubahan')
      await loadReports(selected.id)
      showToast('Perhitungan komisi diperbarui.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAddOrderRow = async (e) => {
    e.preventDefault()
    if (!selected || !rowDraft.resellerName) return
    const nextOrders = [...(selected.orders || []), rowDraft]
    await updateSelectedOrders(nextOrders)
    setRowDraft({
      orderDate: new Date().toISOString().slice(0, 10),
      resellerName: '',
      salesOrderNo: '',
      unitPrice: '',
      cartonQty: '',
      totalOrderAmount: '',
      paymentStatus: 'Paid',
      remarks: '',
    })
  }

  const handleToggleOrderField = async (idx, field, value) => {
    if (!selected) return
    const nextOrders = (selected.orders || []).map((o, i) =>
      i === idx ? { ...o, [field]: value } : o
    )
    await updateSelectedOrders(nextOrders)
  }

  const handleRemoveOrderRow = async (idx) => {
    if (!selected) return
    const nextOrders = (selected.orders || []).filter((_, i) => i !== idx)
    await updateSelectedOrders(nextOrders)
  }

  const handleImportExcel = (e) => {
    const file = e.target.files?.[0]
    if (!file || !selected) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json(ws)
        const parsed = rows
          .filter((r) => r['Nama Reseller'] || r['Reseller'] || r['resellerName'])
          .map((r) => ({
            orderDate: String(r['Tgl. Order'] || r['Tgl Order'] || r['orderDate'] || ''),
            resellerName: String(r['Nama Reseller'] || r['Reseller'] || r['resellerName'] || ''),
            salesOrderNo: String(r['No. Sales Order'] || r['No Sales Order'] || r['salesOrderNo'] || ''),
            unitPrice: Number(r['Harga Pesanan'] || r['Harga/pcs'] || r['unitPrice'] || 0),
            cartonQty: Number(r['Jumlah Pesanan'] || r['Carton'] || r['cartonQty'] || 0),
            totalOrderAmount: Number(r['Total Pesanan'] || r['totalOrderAmount'] || 0),
            paymentStatus: String(r['Status Pembayaran'] || r['Status'] || r['paymentStatus'] || 'Paid')
              .toLowerCase()
              .includes('unpaid')
              ? 'Unpaid'
              : 'Paid',
            financeChecklist: false,
            remarks: String(r['Keterangan'] || r['remarks'] || ''),
          }))
        if (parsed.length === 0) {
          setError('Tidak ada baris SO valid yang ditemukan di file Excel/CSV.')
          return
        }
        await updateSelectedOrders([...(selected.orders || []), ...parsed])
      } catch (err) {
        setError('Gagal membaca file Excel: ' + err.message)
      }
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const handleWorkflowAction = async (action) => {
    if (!selected) return
    try {
      const res = await fetch('/api/commission/reseller', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selected.id,
          action,
          actorName: currentUser?.name || 'Approver',
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal memproses status')
      await loadReports(selected.id)
      showToast(`Status form diubah menjadi ${json.data.status}.`)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteReport = async (id) => {
    if (!window.confirm('Hapus form perhitungan komisi ini?')) return
    try {
      const res = await fetch(`/api/commission/reseller?id=${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Gagal menghapus')
      setSelectedId(null)
      await loadReports()
      showToast('Form komisi dihapus.')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 w-full px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-1">
            <Coins className="w-4 h-4" />
            <span>Komisi &amp; Insentif · Sales Dept</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Perhitungan Komisi Reseller (Sales Order)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Form perhitungan komisi sales berdasarkan Sales Order Reseller (Paid/Unpaid), Target Bulanan, Incoming Transfer, persetujuan berjenjang, &amp; cetak PDF resmi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => handleCreateReport(SAMPLE_WANDA)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Muat Contoh (Wanda Haptasari)</span>
          </button>
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Form Komisi Baru</span>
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
          <p className="text-xs text-gray-500">Total Form Komisi</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{kpi.totalReports}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Total GMV Reseller</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{fmtRp(kpi.totalGmv)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Komisi Paid (Siap Cair)</p>
          <p className="text-xl font-bold text-emerald-700 mt-1">{fmtRp(kpi.totalPaid)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500">Komisi Unpaid (Tertahan)</p>
          <p className="text-xl font-bold text-amber-600 mt-1">{fmtRp(kpi.totalUnpaid)}</p>
        </div>
      </div>

      {/* Report Selector Tabs */}
      {reports.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {reports.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedId(r.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
                selectedId === r.id
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
              }`}
            >
              <span>{r.salesName}</span>
              <span className="font-mono opacity-80">({r.docNumber})</span>
            </button>
          ))}
        </div>
      )}

      {/* Selected Report Workspace */}
      {loading ? (
        <div className="bg-white rounded-2xl border p-10 text-center text-sm text-gray-500">
          Memuat data perhitungan komisi...
        </div>
      ) : !selected ? (
        <div className="bg-white rounded-2xl border p-12 text-center text-sm text-gray-500">
          Belum ada form komisi reseller. Klik <strong>Buat Form Komisi Baru</strong> atau <strong>Muat Contoh (Wanda Haptasari)</strong>.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Form Header Summary */}
          <div className="p-5 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/60">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-slate-200 text-slate-800">
                  {selected.docNumber}
                </span>
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_BADGE[selected.status] || 'bg-gray-100'}`}>
                  {selected.status}
                </span>
                <span className="text-xs text-gray-500">{selected.companyName}</span>
              </div>
              <h2 className="text-lg font-bold text-gray-900">
                {selected.salesName} — {selected.department} ({selected.periodLabel})
              </h2>
              <p className="text-xs text-gray-600">
                Target Monthly: <strong>{fmtRp(selected.monthlyTarget)}</strong> ·
                Rate: <strong>{Number(selected.commissionRatePct).toFixed(3)}%</strong> ·
                Pencapaian: <strong>{Number(selected.achievementPct).toFixed(2)}%</strong> ·
                Transfer: <strong>{selected.bankName} {selected.bankAccountNo}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import SO (Excel/CSV)</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
              </label>

              <button
                onClick={() => generateResellerCommissionPdf(selected)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Cetak PDF Form</span>
              </button>

              {selected.status === 'Draft' && (
                <button
                  onClick={() => handleWorkflowAction('propose')}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                >
                  Ajukan (Proposed)
                </button>
              )}
              {selected.status === 'Proposed' && (
                <button
                  onClick={() => handleWorkflowAction('approve')}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  Approve (FAT Mgr)
                </button>
              )}
              {selected.status === 'Approved' && (
                <button
                  onClick={() => handleWorkflowAction('acknowledge')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  Acknowledge (Direktur)
                </button>
              )}
              {selected.status === 'Draft' && (
                <button
                  onClick={() => handleDeleteReport(selected.id)}
                  className="p-2 rounded-xl text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Orders Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-800 text-white font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">Tgl Order</th>
                  <th className="py-2.5 px-3">Nama Reseller</th>
                  <th className="py-2.5 px-3">No. Sales Order</th>
                  <th className="py-2.5 px-3 text-right">Harga/pcs</th>
                  <th className="py-2.5 px-3 text-right">Carton</th>
                  <th className="py-2.5 px-3 text-right">Total Pesanan</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Pencapaian</th>
                  <th className="py-2.5 px-3 text-right">Sisa / Over</th>
                  <th className="py-2.5 px-3 text-right">Fee Bulan Ini</th>
                  <th className="py-2.5 px-3 text-center">Fin</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(selected.orders || []).map((o, idx) => (
                  <tr key={o.id || idx} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-500">{o.rowNumber}</td>
                    <td className="py-2 px-3 whitespace-nowrap">{o.orderDate}</td>
                    <td className="py-2 px-3 font-medium text-gray-900">{o.resellerName}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-gray-600">{o.salesOrderNo}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">{fmtRp(o.unitPrice)}</td>
                    <td className="py-2 px-3 text-right">{o.cartonQty}</td>
                    <td className="py-2 px-3 text-right font-semibold whitespace-nowrap">{fmtRp(o.totalOrderAmount)}</td>
                    <td className="py-2 px-3 text-center">
                      <button
                        onClick={() =>
                          handleToggleOrderField(
                            idx,
                            'paymentStatus',
                            o.paymentStatus === 'Paid' ? 'Unpaid' : 'Paid'
                          )
                        }
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          o.paymentStatus === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {o.paymentStatus}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right">{Number(o.achievementPct).toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">{fmtRp(o.remainingTarget)}</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                      {fmtRp(o.commissionFeeRounded)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(o.financeChecklist)}
                        onChange={(e) => handleToggleOrderField(idx, 'financeChecklist', e.target.checked)}
                        className="rounded border-gray-300 text-emerald-600"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={() => handleRemoveOrderRow(idx)}
                        className="p-1 rounded text-gray-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}

                {/* Subtotal Row */}
                <tr className="bg-slate-100 font-bold text-gray-900">
                  <td colSpan={5} className="py-2.5 px-3 text-right">Subtotal</td>
                  <td className="py-2.5 px-3 text-right">{selected.totalCartons}</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">{fmtRp(selected.subtotalOrderAmount)}</td>
                  <td className="py-2.5 px-3 text-center">Target</td>
                  <td className="py-2.5 px-3 text-right">{Number(selected.achievementPct).toFixed(2)}%</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">{fmtRp(selected.remainingTarget)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700 whitespace-nowrap">{fmtRp(selected.finalPayoutAmount)}</td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>

          {/* Add SO Row Bar */}
          <form onSubmit={handleAddOrderRow} className="p-4 bg-slate-50 border-t border-gray-200 grid grid-cols-2 md:grid-cols-8 gap-2 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Tgl Order</label>
              <input
                type="date"
                value={rowDraft.orderDate}
                onChange={(e) => setRowDraft({ ...rowDraft, orderDate: e.target.value })}
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Nama Reseller</label>
              <input
                type="text"
                required
                value={rowDraft.resellerName}
                onChange={(e) => setRowDraft({ ...rowDraft, resellerName: e.target.value })}
                placeholder="cth: Nova maulida"
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">No. Sales Order</label>
              <input
                type="text"
                value={rowDraft.salesOrderNo}
                onChange={(e) => setRowDraft({ ...rowDraft, salesOrderNo: e.target.value })}
                placeholder="SO/SLV/..."
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Harga/pcs</label>
              <input
                type="number"
                value={rowDraft.unitPrice}
                onChange={(e) => setRowDraft({ ...rowDraft, unitPrice: e.target.value })}
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Carton</label>
              <input
                type="number"
                step="0.5"
                value={rowDraft.cartonQty}
                onChange={(e) => setRowDraft({ ...rowDraft, cartonQty: e.target.value })}
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Total Pesanan (Rp)</label>
              <input
                type="number"
                value={rowDraft.totalOrderAmount}
                onChange={(e) => setRowDraft({ ...rowDraft, totalOrderAmount: e.target.value })}
                placeholder="Auto / Manual"
                className="w-full px-2 py-1.5 text-xs border rounded-lg bg-white"
              />
            </div>
            <div className="flex gap-1.5">
              <select
                value={rowDraft.paymentStatus}
                onChange={(e) => setRowDraft({ ...rowDraft, paymentStatus: e.target.value })}
                className="px-2 py-1.5 text-xs border rounded-lg bg-white"
              >
                <option value="Paid">Paid</option>
                <option value="Unpaid">Unpaid</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap"
              >
                + SO
              </button>
            </div>
          </form>

          {/* Footer Settings: Incoming Transfer & Signatures */}
          <div className="p-5 border-t border-gray-200 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <p className="font-bold text-gray-800 uppercase">Incoming Transfer &amp; Catatan Kebijakan</p>
              <div className="flex items-center gap-2">
                <label className="text-gray-600">Incoming Transfer (Rp):</label>
                <input
                  type="number"
                  defaultValue={selected.incomingTransfer}
                  onBlur={(e) => updateSelectedOrders(selected.orders, { incomingTransfer: Number(e.target.value) || 0 })}
                  className="px-2.5 py-1 border rounded-lg w-44 font-semibold"
                />
              </div>
              <p className="text-gray-500">
                • Incoming Transfer masuk ke perhitungan GMV di bulan yang sama, meskipun belum ada SO.<br />
                • Komisi atas SO yang belum dibayarkan oleh reseller (Unpaid) baru akan dibayarkan setelah lunas di bulan berikutnya.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl border border-gray-200">
                <p className="text-gray-400">Proposed by</p>
                <p className="font-bold text-gray-800 mt-1">{selected.proposedBy || selected.salesName}</p>
                <p className="text-[11px] text-gray-400">{selected.proposedAt || 'Sales Account Mgr'}</p>
              </div>
              <div className="p-3 rounded-xl border border-gray-200">
                <p className="text-gray-400">Approved by</p>
                <p className="font-bold text-gray-800 mt-1">{selected.approvedBy || '—'}</p>
                <p className="text-[11px] text-gray-400">{selected.approvedAt || 'FAT Manager'}</p>
              </div>
              <div className="p-3 rounded-xl border border-gray-200">
                <p className="text-gray-400">Acknowledged by</p>
                <p className="font-bold text-gray-800 mt-1">{selected.acknowledgedBy || '—'}</p>
                <p className="text-[11px] text-gray-400">{selected.acknowledgedAt || 'Direktur Utama'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New Form Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Buat Form Perhitungan Komisi Reseller</h3>
              <button onClick={() => setCreateOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleCreateReport(newForm)
              }}
              className="p-6 space-y-4"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Sales</label>
                  <input
                    type="text"
                    required
                    value={newForm.salesName}
                    onChange={(e) => setNewForm({ ...newForm, salesName: e.target.value })}
                    placeholder="cth: Wanda Haptasari"
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Periode Bulan</label>
                  <input
                    type="text"
                    required
                    value={newForm.periodLabel}
                    onChange={(e) => setNewForm({ ...newForm, periodLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Target Monthly (Rp)</label>
                  <input
                    type="number"
                    required
                    value={newForm.monthlyTarget}
                    onChange={(e) => setNewForm({ ...newForm, monthlyTarget: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Rate Komisi (%)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={newForm.commissionRatePct}
                    onChange={(e) => setNewForm({ ...newForm, commissionRatePct: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Bank Tujuan</label>
                  <input
                    type="text"
                    value={newForm.bankName}
                    onChange={(e) => setNewForm({ ...newForm, bankName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">No. Rekening</label>
                  <input
                    type="text"
                    value={newForm.bankAccountNo}
                    onChange={(e) => setNewForm({ ...newForm, bankAccountNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">
                  {saving ? 'Menyimpan...' : 'Simpan Form'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
