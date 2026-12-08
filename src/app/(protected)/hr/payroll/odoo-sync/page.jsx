'use client'
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { exportCsv } from '@/utils/exportCsv'
import { useT } from '@/store/languageStore'
import {
  buildBcaTransferRows,
  exportBcaTransferExcel,
  getMonthCode,
  getDefaultRemark,
  BANK_DIRECTORY,
} from '@/lib/bankDisbursementEngine'
import {
  PageHeader,
  StatCard,
  SectionCard,
  DataTable,
  Tr,
  Td,
  StatusBadge,
  ActionButton,
  EmptyState,
} from '@/components/ui'
import Icon from '@/components/ui/Icon'

const LOCATION_BADGE_STYLE = {
  ho: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  gudang: 'bg-amber-50 text-amber-700 border-amber-200',
  sales: 'bg-teal-50 text-teal-700 border-teal-200',
  livestream: 'bg-purple-50 text-purple-700 border-purple-200',
}

function EmployeeAvatar({ name }) {
  const initials = (name || '?')
    .trim()
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0 text-white font-bold text-xs"
      style={{
        background: 'linear-gradient(135deg, #052B52, #039299)',
      }}
    >
      {initials}
    </div>
  )
}

export default function OdooPayrollSyncPage() {
  const t = useT()

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState([])
  const [range, setRange] = useState({ dateFrom: '', dateTo: '', label: '' })
  const [stats, setStats] = useState({
    totalEmployees: 0,
    withOdooCount: 0,
    withDraftInOdooCount: 0,
    withPenaltyCount: 0,
    withRewardCount: 0,
    totalPenaltySum: 0,
    totalRewardSum: 0,
  })

  // Mode: Update ke Draft yang sudah ada di Odoo (default: true)
  const [onlyDraftMode, setOnlyDraftMode] = useState(true)

  // Filter States
  const [search, setSearch] = useState('')
  const [filterDept, setFilterDept] = useState('all')
  const [filterPenalty, setFilterPenalty] = useState('all') // all | overtime_only | leave_ded_only | penalty_only | reward_only | transport_only | npa_only | prorate_only | draft_ready

  // Pagination States
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  // Sync Action States
  const [syncing, setSyncing] = useState(false)
  const [syncingRowId, setSyncingRowId] = useState(null)
  const [syncResult, setSyncResult] = useState(null)
  const [actionMsg, setActionMsg] = useState(null)
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [varEarningsForm, setVarEarningsForm] = useState({ cateringAmount: 0, thrAmount: 0, otherAmount: 0 })
  const [savingVarEarnings, setSavingVarEarnings] = useState(false)
  const [pendingOtCount, setPendingOtCount] = useState(0)

  // Top-Level Active Tab
  const [activeMainTab, setActiveMainTab] = useState('sync') // 'sync' | 'disbursement'

  // Tab 2: Bank Disbursement States
  const [disbursementLoading, setDisbursementLoading] = useState(false)
  const [disbursementData, setDisbursementData] = useState([])
  const [disbursementStats, setDisbursementStats] = useState({
    totalEmployees: 0,
    totalAmount: 0,
    readyCount: 0,
    missingAccountCount: 0,
  })
  const [disbursementSource, setDisbursementSource] = useState('')
  const [disbursementRemark, setDisbursementRemark] = useState('')
  const [disbursementPrefix, setDisbursementPrefix] = useState('')
  const [disbursementSearch, setDisbursementSearch] = useState('')
  const [disbursementBankFilter, setDisbursementBankFilter] = useState('all') // 'all' | 'BCA' | 'non-bca'
  const [disbursementAccountFilter, setDisbursementAccountFilter] = useState('all') // 'all' | 'filled' | 'empty' | 'odoo' | 'manual'

  // Bank Quick-Edit Modal State
  const [bankEditModal, setBankEditModal] = useState(null) // { open, empId, name, bankName, bankAccountNumber, bankAccountHolder }
  const [bankSaving, setBankSaving] = useState(false)

  // Flash helper
  const flash = (text, type = 'success') => {
    setActionMsg({ text, type })
    setTimeout(() => setActionMsg(null), 4000)
  }

  const openDetailModal = (row) => {
    setSelectedDetail(row)
    setVarEarningsForm({
      cateringAmount: row?.cateringAmount || 0,
      thrAmount: row?.thrAmount || 0,
      otherAmount: row?.otherAmount || 0,
    })
  }

  const handleSaveVariableEarnings = async () => {
    if (!selectedDetail) return
    try {
      setSavingVarEarnings(true)
      const res = await fetch('/api/odoo/payroll/sync', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empId: selectedDetail.empId,
          dateFrom: range.dateFrom,
          dateTo: range.dateTo,
          cateringAmount: Number(varEarningsForm.cateringAmount) || 0,
          thrAmount: Number(varEarningsForm.thrAmount) || 0,
          otherAmount: Number(varEarningsForm.otherAmount) || 0,
        }),
      })
      const json = await res.json()
      if (!json.success) {
        flash(json.error || 'Gagal menyimpan variable earnings.', 'error')
        return
      }
      const cAmt = json.data?.cateringAmount || 0
      const tAmt = json.data?.thrAmount || 0
      const oAmt = json.data?.otherAmount || 0
      const baseGross = selectedDetail.isProrated ? selectedDetail.proratedBaseGross : selectedDetail.grossSalary
      const newSubtotalA = (baseGross || 0) + (selectedDetail.rewardAmount || 0) + (selectedDetail.overtimeAmount || 0) + cAmt + tAmt + oAmt
      const newNet = Math.max(0, newSubtotalA - (selectedDetail.totalPenalty || 0) - (selectedDetail.totalLeaveDeductions || 0))
      const updatedRow = {
        ...selectedDetail,
        cateringAmount: cAmt,
        thrAmount: tAmt,
        otherAmount: oAmt,
        subtotalA: newSubtotalA,
        netSalaryEstimate: newNet,
      }
      setSelectedDetail(updatedRow)
      setData((prev) => prev.map((row) => (row.empId === updatedRow.empId ? updatedRow : row)))
      flash(`Monetary Earnings tambahan (${updatedRow.name}) disimpan. Subtotal (A): Rp ${newSubtotalA.toLocaleString('id-ID')}`)
    } catch (err) {
      flash(err.message || 'Gagal menyimpan variable earnings.', 'error')
    } finally {
      setSavingVarEarnings(false)
    }
  }

  // Hitung jumlah rekening per status (Terisi vs Belum Diisi vs Sumber)
  const accountCounts = useMemo(() => {
    let filled = 0
    let empty = 0
    let odoo = 0
    let manual = 0

    disbursementData.forEach((it) => {
      const hasAcc = Boolean(it.bankAccountNumber && String(it.bankAccountNumber).trim().length >= 5)
      if (hasAcc) {
        filled++
        if (it.bankSource === 'odoo_contact') odoo++
        if (it.bankSource === 'manual_edit') manual++
      } else {
        empty++
      }
    })

    return {
      total: disbursementData.length,
      filled,
      empty,
      odoo,
      manual,
    }
  }, [disbursementData])

  // Fetch Bank Disbursement Data (Net Salary Odoo & Rekening)
  const fetchDisbursementData = async (from = range.dateFrom, to = range.dateTo) => {
    try {
      setDisbursementLoading(true)
      let url = '/api/odoo/payroll/disbursement'
      const params = new URLSearchParams()
      if (from) params.set('dateFrom', from)
      if (to) params.set('dateTo', to)
      const qs = params.toString()
      if (qs) url += `?${qs}`

      const res = await fetch(url)
      const json = await res.json()
      if (json.success) {
        setDisbursementData(json.data || [])
        setDisbursementStats(json.stats || {})
        setDisbursementSource(json.source || '')

        const targetDate = to || from || new Date().toISOString()
        setDisbursementRemark((prev) => prev || getDefaultRemark(targetDate))
        setDisbursementPrefix((prev) => prev || `${getMonthCode(targetDate)}0814`)
      } else {
        flash(json.error || 'Gagal memuat data setoran transfer bank.', 'error')
      }
    } catch (err) {
      console.error(err)
      flash('Terjadi kendala jaringan saat memuat data setoran bank.', 'error')
    } finally {
      setDisbursementLoading(false)
    }
  }

  // Filtered Disbursement Items
  const filteredDisbursementItems = useMemo(() => {
    return disbursementData.filter((item) => {
      // 1. Search filter
      if (disbursementSearch.trim()) {
        const q = disbursementSearch.toLowerCase()
        const matchName = (item.name || '').toLowerCase().includes(q)
        const matchNik = (item.nik || '').toLowerCase().includes(q)
        const matchAcc = String(item.bankAccountNumber || '').toLowerCase().includes(q)
        if (!matchName && !matchNik && !matchAcc) return false
      }

      // 2. Bank Filter
      const bName = (item.bankName || 'BCA').toUpperCase()
      if (disbursementBankFilter === 'BCA' && !bName.includes('BCA')) return false
      if (disbursementBankFilter === 'non-bca' && bName.includes('BCA')) return false

      // 3. Credited Account (Nomor Rekening) Filter: Terisi vs Belum Diisi vs Sumber
      const hasValidAccount = Boolean(
        item.bankAccountNumber && String(item.bankAccountNumber).trim().length >= 5
      )

      if (disbursementAccountFilter === 'filled' && !hasValidAccount) return false
      if (disbursementAccountFilter === 'empty' && hasValidAccount) return false
      if (disbursementAccountFilter === 'odoo' && (!hasValidAccount || item.bankSource !== 'odoo_contact')) return false
      if (disbursementAccountFilter === 'manual' && (!hasValidAccount || item.bankSource !== 'manual_edit')) return false

      return true
    })
  }, [disbursementData, disbursementSearch, disbursementBankFilter, disbursementAccountFilter])

  // Handler Download File Excel Setoran Bank BCA (.xlsx)
  const handleDownloadBcaExcel = () => {
    if (disbursementData.length === 0) {
      flash('Tidak ada data karyawan untuk diunduh.', 'error')
      return
    }

    const itemsToExport = filteredDisbursementItems.length > 0 ? filteredDisbursementItems : disbursementData

    if (disbursementAccountFilter === 'empty') {
      const confirmDownload = window.confirm(
        `Perhatian: Anda sedang mengekspor ${itemsToExport.length} karyawan yang nomor rekeningnya belum diisi/kosong. File ini belum siap ditransfer ke bank. Tetap unduh?`
      )
      if (!confirmDownload) return
    }

    const rows = buildBcaTransferRows(itemsToExport, {
      prefix: disbursementPrefix || `${getMonthCode(range.dateTo)}0814`,
      customRemark: disbursementRemark || getDefaultRemark(range.dateTo),
      dateRef: range.dateTo || range.dateFrom,
    })

    const filterSuffix =
      disbursementAccountFilter === 'filled'
        ? '_SIAP_TRANSFER'
        : disbursementAccountFilter === 'empty'
        ? '_REKENING_KOSONG'
        : ''

    const filename = `Setoran_BCA_${disbursementPrefix || 'PAYROLL'}${filterSuffix}_${range.dateTo || 'periode'}.xlsx`
    exportBcaTransferExcel(rows, filename)
    flash(`File Excel (${itemsToExport.length} baris transfer) berhasil diunduh!`, 'success')
  }

  // Handler Simpan Rekening Bank (Quick-Edit)
  const handleSaveBankModal = async (e) => {
    e?.preventDefault?.()
    if (!bankEditModal?.empId) return

    try {
      setBankSaving(true)
      const res = await fetch('/api/odoo/payroll/disbursement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empId: bankEditModal.empId,
          bankName: bankEditModal.bankName,
          bankAccountNumber: bankEditModal.bankAccountNumber,
          bankAccountHolder: bankEditModal.bankAccountHolder,
        }),
      })
      const json = await res.json()
      if (json.success) {
        flash(`Nomor rekening untuk ${bankEditModal.name} berhasil disimpan!`, 'success')
        setDisbursementData((prev) =>
          prev.map((it) =>
            it.id === bankEditModal.empId
              ? {
                  ...it,
                  bankName: bankEditModal.bankName,
                  bankAccountNumber: bankEditModal.bankAccountNumber,
                  bankAccountHolder: bankEditModal.bankAccountHolder,
                }
              : it
          )
        )
        setDisbursementStats((prev) => {
          const updatedItems = disbursementData.map((it) =>
            it.id === bankEditModal.empId
              ? {
                  ...it,
                  bankName: bankEditModal.bankName,
                  bankAccountNumber: bankEditModal.bankAccountNumber,
                  bankAccountHolder: bankEditModal.bankAccountHolder,
                }
              : it
          )
          const readyCount = updatedItems.filter(
            (it) => it.netSalary > 0 && it.bankAccountNumber && String(it.bankAccountNumber).trim().length >= 5
          ).length
          return {
            ...prev,
            readyCount,
            missingAccountCount: updatedItems.length - readyCount,
          }
        })
        setBankEditModal(null)
      } else {
        flash(json.error || 'Gagal menyimpan rekening bank.', 'error')
      }
    } catch (err) {
      console.error(err)
      flash('Terjadi kesalahan jaringan saat menyimpan rekening.', 'error')
    } finally {
      setBankSaving(false)
    }
  }

  // Cek pengajuan lembur yang masih Pending dalam periode ini
  useEffect(() => {
    if (range.dateFrom && range.dateTo) {
      fetch(`/api/overtime?startDate=${range.dateFrom}&endDate=${range.dateTo}&status=Pending`)
        .then((r) => r.json())
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setPendingOtCount(res.data.length)
          }
        })
        .catch(() => {})
    }
  }, [range.dateFrom, range.dateTo])

  // Fetch Cut-off Preview
  const fetchPreview = async (dateFrom, dateTo) => {
    try {
      setLoading(true)
      let url = '/api/odoo/payroll/sync'
      if (dateFrom && dateTo) {
        url += `?dateFrom=${dateFrom}&dateTo=${dateTo}`
      }
      const res = await fetch(url)
      const json = await res.json()
      if (json.success) {
        setData(json.data || [])
        setRange(json.range || {})
        setStats(json.stats || {})
      } else {
        setActionMsg({ type: 'error', text: json.error || 'Gagal memuat pratinjau cut-off.' })
      }
    } catch (err) {
      console.error(err)
      setActionMsg({ type: 'error', text: 'Terjadi kendala jaringan saat memuat data.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPreview()
    fetchDisbursementData()
  }, [])

  // Eksekusi Sinkronisasi ke Odoo
  const handleExecuteSync = async () => {
    if (!confirm(`Konfirmasi kirim data denda presensi, reward kehadiran, tunjangan transport, dan tunjangan KPI periode (${range.dateFrom} s/d ${range.dateTo}) ke Items Payroll Odoo untuk seluruh karyawan?`)) {
      return
    }

    try {
      setSyncing(true)
      setSyncResult(null)
      const res = await fetch('/api/odoo/payroll/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateFrom: range.dateFrom,
          dateTo: range.dateTo,
          dryRun: false,
          onlyUpdateExistingDraft: onlyDraftMode,
        }),
      })
      const json = await res.json()
      if (json.success) {
        setSyncResult(json)
        setActionMsg({
          type: json.successCount > 0 ? 'success' : 'info',
          text: `Hasil Sinkronisasi Odoo: ${json.successCount} berhasil diupdate, ${json.skippedCount || 0} dilewati (belum ada draft / terkunci), ${json.failedCount || 0} gagal.`,
        })
        fetchPreview(range.dateFrom, range.dateTo)
      } else {
        setActionMsg({ type: 'error', text: json.error || 'Gagal melakukan sinkronisasi ke Odoo.' })
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Gagal menghubungi server Odoo.' })
    } finally {
      setSyncing(false)
    }
  }

  // Eksekusi Sinkronisasi untuk SATU Karyawan Tertentu
  const handleSyncSingle = async (empId, empName) => {
    try {
      setSyncingRowId(empId)
      const res = await fetch('/api/odoo/payroll/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateFrom: range.dateFrom,
          dateTo: range.dateTo,
          employeeIds: [empId],
          dryRun: false,
          onlyUpdateExistingDraft: onlyDraftMode,
        }),
      })
      const json = await res.json()
      if (json.success && json.results && json.results.length > 0) {
        const itemResult = json.results[0]
        if (itemResult.status === 'synced') {
          setActionMsg({
            type: 'success',
            text: `✅ ${empName}: ${itemResult.message}`,
          })
        } else if (itemResult.status === 'pending_draft') {
          setActionMsg({
            type: 'info',
            text: `ℹ️ ${empName}: ${itemResult.message}`,
          })
        } else if (itemResult.status === 'locked') {
          setActionMsg({
            type: 'warning',
            text: `🔒 ${empName}: ${itemResult.message}`,
          })
        } else {
          setActionMsg({
            type: 'error',
            text: `⚠️ ${empName}: ${itemResult.message}`,
          })
        }
        fetchPreview(range.dateFrom, range.dateTo)
      } else {
        setActionMsg({
          type: 'error',
          text: json.error || `Gagal menyinkronkan slip gaji ${empName} ke Odoo.`,
        })
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: `Gagal menghubungi server Odoo: ${err.message}` })
    } finally {
      setSyncingRowId(null)
    }
  }

  // Filter List
  const filteredData = useMemo(() => {
    return data.filter((row) => {
      if (filterDept !== 'all' && row.dept !== filterDept) return false
      if (filterPenalty === 'overtime_only' && (row.overtimeAmount || 0) <= 0) return false
      if (filterPenalty === 'leave_ded_only' && (row.totalLeaveDeductions || 0) <= 0) return false
      if (filterPenalty === 'penalty_only' && row.totalPenalty <= 0) return false
      if (filterPenalty === 'reward_only' && row.rewardAmount <= 0) return false
      if (filterPenalty === 'transport_only' && (!row.enableTransport || (row.transportAllowance || 0) <= 0)) return false
      const npAllowed = (row.enableNonPermanent ?? row.enableKpi) && (row.nonPermanentAllowance || row.kpiAllowance || 0) > 0
      if (filterPenalty === 'npa_only' && !npAllowed) return false
      if (filterPenalty === 'kpi_only' && !npAllowed) return false
      if (filterPenalty === 'prorate_only' && !row.isProrated) return false
      if (filterPenalty === 'draft_ready' && row.odooDraft?.state !== 'draft') return false
      if (search) {
        const q = search.toLowerCase()
        const matchName = row.name?.toLowerCase().includes(q)
        const matchNik = row.nik?.toLowerCase().includes(q)
        if (!matchName && !matchNik) return false
      }
      return true
    })
  }, [data, filterDept, filterPenalty, search])

  // Reset page ke 1 setiap kali filter atau pageSize berubah
  useEffect(() => {
    setPage(1)
  }, [filterDept, filterPenalty, search, pageSize])

  // Perhitungan Pagination
  const totalItems = filteredData.length
  const actualPageSize = pageSize === 'all' ? (totalItems || 1) : Number(pageSize) || 15
  const pageCount = Math.max(1, Math.ceil(totalItems / actualPageSize))
  const startIndex = (page - 1) * actualPageSize
  const paginatedData = useMemo(() => {
    if (pageSize === 'all') return filteredData
    return filteredData.slice(startIndex, startIndex + actualPageSize)
  }, [filteredData, pageSize, startIndex, actualPageSize])

  // Unique Depts
  const deptList = useMemo(() => {
    const set = new Set()
    data.forEach((d) => {
      if (d.dept) set.add(d.dept)
    })
    return Array.from(set).sort()
  }, [data])

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'NIK',
      'Nama Karyawan',
      'Odoo ID',
      'Departemen',
      'Lokasi',
      'Gaji Pokok / Wage Odoo (75%)',
      'Tunjangan Transport (15%)',
      'Status Transport',
      'Non Permanent Allowance NPA (10%)',
      'Status NPA',
      'Gross Salary',
      'Jam Lembur',
      'Uang Lembur (+)',
      'Catering (+)',
      'THR/Bonus (+)',
      'Other (+)',
      'Subtotal (A) Monetary Earnings',
      'Potong 1/2 Hari (Hari)',
      'Potongan 1/2 Hari (-)',
      'Cuti Sakit (Hari)',
      'Potongan Cuti Sakit (-)',
      'Unpaid Leave (Hari)',
      'Potongan Unpaid (-)',
      'Total Potongan Cuti/Absen (-)',
      'Hari Hadir',
      'Hari Telat',
      'Total Menit Telat',
      'Total Denda Telat (-)',
      'Reward Kehadiran (+)',
      'Status Prorata',
      'Gaji Prorata Dasar',
    ]

    const rows = filteredData.map((r) => [
      r.nik,
      r.name,
      r.odoo_id || '-',
      r.dept,
      r.location,
      r.basicSalary || 0,
      r.transportAllowance || 0,
      r.enableTransport ? 'Aktif' : 'Tidak Dapat',
      r.nonPermanentAllowance ?? r.kpiAllowance ?? 0,
      (r.enableNonPermanent ?? r.enableKpi) ? 'Aktif' : 'Tidak Dapat',
      r.grossSalary || 0,
      r.overtimeHours || 0,
      r.overtimeAmount || 0,
      r.cateringAmount || 0,
      r.thrAmount || 0,
      r.otherAmount || 0,
      r.subtotalA || 0,
      r.halfDayCount || 0,
      r.halfDayDeduction || 0,
      r.sickDays || 0,
      r.sickLeaveDeduction || 0,
      r.unpaidDays || 0,
      r.unpaidLeaveDeduction || 0,
      r.totalLeaveDeductions || 0,
      r.presentDays || 0,
      r.lateDays || 0,
      r.lateMinutes || 0,
      r.totalPenalty || 0,
      r.rewardAmount || 0,
      r.isProrated ? r.prorateReason : 'Penuh',
      r.proratedBaseGross || r.grossSalary || 0,
    ])

    const filename = `Rekap_Payroll_Lengkap_Odoo_${range.dateFrom}_to_${range.dateTo}`
    exportCsv(filename, headers, rows)
  }

  return (
    <div className="pb-12">
      {/* Back Link */}
      <div className="mb-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-teal-700 transition font-medium"
        >
          <span>← Kembali ke Dashboard</span>
        </Link>
      </div>

      <PageHeader
        icon="💼"
        title={activeMainTab === 'sync' ? "Integrasi Odoo Payroll (Cut-Off 26 - 25)" : "Setoran Transfer Bank Payroll (Format BCA)"}
        subtitle={
          activeMainTab === 'sync'
            ? "Otomatisasi pengiriman denda keterlambatan presensi dan reward kehadiran ke Items Payroll Odoo (hr.payslip.input)."
            : "Data transfer bank untuk disetorkan ke bank, dengan nominal ditarik dari hasil generate payslip Odoo (Net Salary)."
        }
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/hr/payroll/ho-calculator"
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition shadow-sm"
            >
              <Icon e="🏢" size={14} />
              <span>Kalkulator Payroll HO</span>
            </Link>
            {activeMainTab === 'sync' ? (
              <>
                <button
                  onClick={handleExportCsv}
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-sm cursor-pointer"
                >
                  <Icon e="📥" size={14} />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => fetchPreview(range.dateFrom, range.dateTo)}
                  disabled={loading}
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-sm cursor-pointer"
                >
                  <Icon e="🔄" size={14} />
                  <span>Refresh</span>
                </button>
                <button
                  onClick={handleExecuteSync}
                  disabled={syncing || loading}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg text-white shadow-sm transition disabled:opacity-50 cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  <Icon e="🚀" size={14} />
                  <span>{syncing ? 'Mengirim ke Odoo...' : 'Kirim ke Items Payroll Odoo'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => fetchDisbursementData(range.dateFrom, range.dateTo)}
                  disabled={disbursementLoading}
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-sm cursor-pointer"
                >
                  <Icon e="🔄" size={14} />
                  <span>Refresh Odoo</span>
                </button>
                <button
                  onClick={handleDownloadBcaExcel}
                  disabled={disbursementLoading || filteredDisbursementItems.length === 0}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  <Icon e="📥" size={14} />
                  <span>Download File Excel Setoran (.xlsx)</span>
                  <span className="px-1.5 py-0.2 rounded bg-white/20 text-[11px] font-mono">
                    {filteredDisbursementItems.length}
                  </span>
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Top Main Navigation Tabs */}
      <div className="flex border-b border-gray-200 mb-6 space-x-2">
        <button
          onClick={() => setActiveMainTab('sync')}
          className={`px-5 py-3 text-sm font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeMainTab === 'sync'
              ? 'border-teal-600 text-teal-700 bg-teal-50/50 rounded-t-lg'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <span>🔄</span> 1. Sinkronisasi Presensi ke Odoo (hr.payslip.input)
        </button>
        <button
          onClick={() => {
            setActiveMainTab('disbursement')
            if (!disbursementData.length) fetchDisbursementData(range.dateFrom, range.dateTo)
          }}
          className={`px-5 py-3 text-sm font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeMainTab === 'disbursement'
              ? 'border-teal-600 text-teal-700 bg-teal-50/50 rounded-t-lg'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <span>🏦</span> 2. Setoran Transfer Bank (Dari Payslip Odoo)
          {disbursementStats.totalEmployees > 0 && (
            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] bg-teal-100 text-teal-800 font-mono font-bold">
              {disbursementStats.totalEmployees}
            </span>
          )}
        </button>
      </div>

      {/* Alert Notification */}
      {actionMsg && (
        <div
          className={`mb-4 px-4 py-3 rounded-lg text-xs font-medium flex items-center justify-between shadow-xs ${
            actionMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button onClick={() => setActionMsg(null)} className="text-gray-400 hover:text-gray-600 font-bold ml-4">
            ×
          </button>
        </div>
      )}

      {/* Periode Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-teal-950 text-white rounded-xl p-4 mb-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded bg-teal-800/80 text-teal-200 font-medium font-mono">
              Siklus Cut-Off
            </span>
            <span className="text-xs text-gray-300">Eksekusi Rutin: Tanggal 25 Pukul 23:00 WIB</span>
          </div>
          <h2 className="text-lg font-bold mt-1 text-white">{range.label || 'Memuat periode cut-off...'}</h2>
          <p className="text-xs text-gray-300 mt-0.5">
            Rentang Tanggal: <span className="font-mono font-semibold text-teal-300">{range.dateFrom}</span> s/d{' '}
            <span className="font-mono font-semibold text-teal-300">{range.dateTo}</span>
          </p>
        </div>

        {/* Custom Period Input */}
        <div className="flex items-center gap-2 bg-white/10 p-2 rounded-lg border border-white/10">
          <div>
            <label className="block text-[10px] text-gray-300">Dari (26)</label>
            <input
              type="date"
              value={range.dateFrom}
              onChange={(e) => setRange({ ...range, dateFrom: e.target.value })}
              className="text-xs bg-white text-gray-900 rounded px-2 py-1 font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] text-gray-300">Sampai (25)</label>
            <input
              type="date"
              value={range.dateTo}
              onChange={(e) => setRange({ ...range, dateTo: e.target.value })}
              className="text-xs bg-white text-gray-900 rounded px-2 py-1 font-mono"
            />
          </div>
          <button
            onClick={() => {
              fetchPreview(range.dateFrom, range.dateTo)
              fetchDisbursementData(range.dateFrom, range.dateTo)
            }}
            className="self-end px-3 py-1 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded transition cursor-pointer"
          >
            Terapkan
          </button>
        </div>
      </div>

      {/* TAB 1: SINKRONISASI PRESENSI KE ITEMS PAYROLL ODOO */}
      {activeMainTab === 'sync' && (
        <>

      {/* Warning Banner: Pending Overtime Pre-check */}
      {pendingOtCount > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900 shadow-xs mb-6">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0 font-bold text-sm">
              ⚠️
            </div>
            <div>
              <p className="font-bold text-sm text-amber-900">
                Peringatan: Terdapat {pendingOtCount} Pengajuan Lembur Berstatus Pending
              </p>
              <p className="text-amber-700 mt-0.5">
                Hanya lembur yang sudah <strong>Approved</strong> yang akan disinkronkan ke Odoo. Pastikan atasan atau HR telah menyetujui pengajuan lembur tim sebelum melakukan sinkronisasi payroll.
              </p>
            </div>
          </div>
          <Link
            href="/hr/payroll/ho-calculator"
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition flex-shrink-0 text-center shadow-xs"
          >
            Review di HO Calculator →
          </Link>
        </div>
      )}

      {/* Stat Cards - Ringkasan Operasional Sinkronisasi Odoo */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <StatCard
          title="Total Karyawan"
          value={`${stats.totalEmployees || 0} Orang`}
          subtitle={`${stats.withOdooCount || 0} Terhubung Odoo`}
          icon="👥"
          tone="brand"
        />
        <StatCard
          title="Draft Slip di Odoo"
          value={`${stats.withDraftInOdooCount || 0} Siap Update`}
          subtitle="Status: Draft di Odoo"
          icon="📋"
          tone="green"
        />
        <StatCard
          title="Total Lembur (+)"
          value={`Rp ${(stats.totalOvertimeSum || 0).toLocaleString('id-ID')}`}
          subtitle={`${stats.withOvertimeCount || 0} Org (${stats.totalOvertimeHoursSum || 0} Jam)`}
          icon="⚡"
          tone="teal"
        />
        <StatCard
          title="Potongan Cuti/Absen (-)"
          value={`Rp ${(stats.totalLeaveDeductionSum || 0).toLocaleString('id-ID')}`}
          subtitle={`${stats.withLeaveDeductionCount || 0} Org · 1/2 Hari, Sakit, Unpaid`}
          icon="✂️"
          tone="red"
        />
        <StatCard
          title="Denda & Reward"
          value={`-Rp ${(stats.totalPenaltySum || 0).toLocaleString('id-ID')}`}
          subtitle={`+Rp ${(stats.totalRewardSum || 0).toLocaleString('id-ID')} (${stats.withRewardCount || 0} Org)`}
          icon="⚖️"
          tone="orange"
        />
        <StatCard
          title="Non Permanent (NPA)"
          value={`Rp ${(stats.totalNonPermanentSum || stats.totalKpiSum || 0).toLocaleString('id-ID')}`}
          subtitle={`${stats.withNonPermanentCount || stats.withKpiCount || 0} Org (10%) · Item: NPA`}
          icon="🎯"
          tone="purple"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-gray-200/80 p-4 mb-6 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Departemen */}
          <div>
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 focus:bg-white focus:outline-teal-600"
            >
              <option value="all">Semua Departemen</option>
              {deptList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Kategori Denda / Reward / Komponen */}
          <div>
            <select
              value={filterPenalty}
              onChange={(e) => setFilterPenalty(e.target.value)}
              className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 focus:bg-white focus:outline-teal-600 font-medium"
            >
              <option value="all">Semua Karyawan</option>
              <option value="overtime_only">⚡ Ada Lembur (+)</option>
              <option value="leave_ded_only">✂️ Ada Potongan Cuti/Absen (-)</option>
              <option value="penalty_only">⏰ Hanya Kena Denda Telat (-)</option>
              <option value="reward_only">🎁 Hanya Penerima Reward (+)</option>
              <option value="transport_only">🚗 Hanya Penerima Transport</option>
              <option value="npa_only">🎯 Hanya Penerima NPA (10%)</option>
              <option value="prorate_only">📅 Karyawan Prorata (Join/Resign)</option>
              <option value="draft_ready">📋 Draft Odoo Siap Sync</option>
            </select>
          </div>

          {/* Mode Switch: Hanya Update ke Draft Odoo */}
          <label className="flex items-center gap-2 cursor-pointer bg-emerald-50/80 border border-emerald-200 text-emerald-800 px-3 py-1.5 rounded-lg text-xs font-semibold select-none">
            <input
              type="checkbox"
              checked={onlyDraftMode}
              onChange={(e) => setOnlyDraftMode(e.target.checked)}
              className="accent-emerald-600 rounded cursor-pointer"
            />
            <span>Hanya update ke Draft Slip Gaji yang ada di Odoo</span>
          </label>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari NIK atau Nama..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg pl-8 pr-3 py-1.5 text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-teal-600 transition"
          />
          <span className="absolute left-2.5 top-2 text-gray-400 text-xs">🔍</span>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-gray-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-gray-400">
            <div className="w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Menghitung akumulasi presensi cut-off 26 - 25...
          </div>
        ) : filteredData.length === 0 ? (
          <EmptyState
            title="Tidak Ada Data Karyawan"
            description="Tidak ditemukan data presensi karyawan pada kriteria filter yang dipilih."
          />
        ) : (
          <div>
            <DataTable
              columns={[
                'Karyawan & Odoo ID',
                'Dept & Lokasi',
                'Gaji Pokok & Tunjangan',
                'Lembur (+)',
                'Potongan Cuti/Absen (-)',
                'Denda (-) & Reward (+)',
                'Status Prorata',
                'Draft Odoo & Sync',
                'Rincian',
              ]}
            >
              {paginatedData.map((r) => {
                const badgeStyle = LOCATION_BADGE_STYLE[r.locationCode] || 'bg-gray-100 text-gray-600'
                const hasPenalty = r.totalPenalty > 0
                const hasReward = r.rewardAmount > 0
                const hasTransport = r.enableTransport && (r.transportAllowance || 0) > 0
                const npAllowance = r.nonPermanentAllowance ?? r.kpiAllowance ?? 0
                const isNpEnabled = r.enableNonPermanent ?? r.enableKpi ?? true
                const hasNpa = isNpEnabled && npAllowance > 0
                const hasOvertime = (r.overtimeAmount || 0) > 0
                const hasLeaveDed = (r.totalLeaveDeductions || 0) > 0

                return (
                  <Tr key={r.empId}>
                    {/* Karyawan & Odoo ID */}
                    <Td>
                      <div className="flex items-center gap-2">
                        <EmployeeAvatar name={r.name} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-900 leading-tight truncate max-w-[170px]" title={r.name}>
                            {r.name}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-gray-400 font-mono">{r.nik}</span>
                            {r.odoo_id ? (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                #{r.odoo_id}
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono px-1 rounded bg-gray-100 text-gray-400">
                                No ID
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Td>

                    {/* Dept & Lokasi */}
                    <Td>
                      <div className="flex flex-col gap-1 items-start">
                        <span className="text-xs text-gray-800 font-medium leading-tight">{r.dept}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${badgeStyle}`}>
                          {r.location}
                        </span>
                      </div>
                    </Td>

                    {/* Gaji Pokok & Tunjangan */}
                    <Td>
                      <div className="flex flex-col gap-1 text-[11px] font-mono">
                        <div>
                          <span className="text-gray-400 text-[10px] font-sans mr-1">Pokok:</span>
                          <span className="font-semibold text-slate-800">
                            Rp {(r.basicSalary || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className={hasTransport ? 'text-amber-700 font-medium' : 'text-gray-400'}>
                            🚗 {hasTransport ? `Rp ${r.transportAllowance.toLocaleString('id-ID')}` : 'Rp 0'}
                          </span>
                          <span className={hasNpa ? 'text-teal-700 font-medium' : 'text-gray-400'}>
                            🎯 {hasNpa ? `Rp ${npAllowance.toLocaleString('id-ID')}` : 'Rp 0'}
                          </span>
                        </div>
                        <div className="text-[10px] text-gray-500 font-sans">
                          Subtotal (A): <strong className="text-gray-900 font-mono font-bold">Rp {(r.subtotalA ?? r.grossSalary ?? 0).toLocaleString('id-ID')}</strong>
                        </div>
                        {((r.cateringAmount || 0) > 0 || (r.thrAmount || 0) > 0 || (r.otherAmount || 0) > 0) && (
                          <div className="flex flex-wrap gap-1 text-[9px]">
                            {(r.cateringAmount || 0) > 0 && (
                              <span className="px-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Catering: +Rp {r.cateringAmount.toLocaleString('id-ID')}
                              </span>
                            )}
                            {(r.thrAmount || 0) > 0 && (
                              <span className="px-1 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                THR: +Rp {r.thrAmount.toLocaleString('id-ID')}
                              </span>
                            )}
                            {(r.otherAmount || 0) > 0 && (
                              <span className="px-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                Other: +Rp {r.otherAmount.toLocaleString('id-ID')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </Td>

                    {/* Lembur (+) */}
                    <Td>
                      {hasOvertime ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-bold text-emerald-700 font-mono">
                            +Rp {r.overtimeAmount.toLocaleString('id-ID')}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-medium">
                            ⚡ {r.overtimeHours} jam
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400 font-mono">-</span>
                      )}
                    </Td>

                    {/* Potongan Cuti/Absen (-) */}
                    <Td>
                      {hasLeaveDed ? (
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="font-bold text-rose-600 font-mono">
                            -Rp {r.totalLeaveDeductions.toLocaleString('id-ID')}
                          </span>
                          <div className="flex flex-wrap gap-1 text-[9px]">
                            {r.halfDayDeduction > 0 && (
                              <span className="px-1 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                1/2 H: -Rp {r.halfDayDeduction.toLocaleString('id-ID')}
                              </span>
                            )}
                            {r.sickLeaveDeduction > 0 && (
                              <span className="px-1 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                Sakit: -Rp {r.sickLeaveDeduction.toLocaleString('id-ID')}
                              </span>
                            )}
                            {r.unpaidLeaveDeduction > 0 && (
                              <span className="px-1 py-0.2 rounded bg-red-50 text-red-700 border border-red-200">
                                Unpaid: -Rp {r.unpaidLeaveDeduction.toLocaleString('id-ID')}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400 font-mono">Rp 0</span>
                      )}
                    </Td>

                    {/* Denda & Reward */}
                    <Td>
                      <div className="flex flex-col gap-1">
                        <div>
                          {hasPenalty ? (
                            <span className="text-xs font-bold text-rose-600 font-mono">
                              -Rp {r.totalPenalty.toLocaleString('id-ID')}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400 font-mono">Rp 0</span>
                          )}
                        </div>
                        {hasReward && (
                          <div>
                            <span className="inline-block text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 font-mono">
                              +Rp {r.rewardAmount.toLocaleString('id-ID')}
                            </span>
                          </div>
                        )}
                      </div>
                    </Td>

                    {/* Status Prorata */}
                    <Td>
                      {r.isProrated ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-block text-[10px] px-1.5 py-0.5 rounded font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                            Prorata ({r.activeWorkingDays}/{r.workingDays} hr)
                          </span>
                          <span className="text-[10px] text-gray-500 font-mono">
                            Dasar: Rp {(r.proratedBaseGross || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-gray-500 font-medium">
                          1 Cut-off Penuh ({r.workingDays} hr)
                        </span>
                      )}
                    </Td>

                    {/* Draft Odoo & Aksi Sync */}
                    <Td>
                      <div className="flex flex-col gap-1.5 items-start">
                        {r.odooDraft ? (
                          r.odooDraft.state === 'draft' ? (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Draft #{r.odooDraft.id}
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              🔒 {r.odooDraft.state} (#{r.odooDraft.id})
                            </span>
                          )
                        ) : r.odoo_id ? (
                          <span className="text-[10px] text-gray-400 italic bg-gray-50 px-2 py-0.5 rounded border border-gray-200">
                            Belum Ada Draft
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-300">—</span>
                        )}

                        {r.odoo_id ? (
                          <button
                            onClick={() => handleSyncSingle(r.empId, r.name)}
                            disabled={syncingRowId === r.empId || syncing}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold rounded-md text-white shadow-xs transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                            style={{
                              background: r.odooDraft?.state === 'draft'
                                ? 'linear-gradient(135deg, #052B52, #039299)'
                                : '#64748b',
                            }}
                            title={
                              r.odooDraft?.state === 'draft'
                                ? `Update kalkulasi ke Draft Slip #${r.odooDraft.id} di Odoo`
                                : `Cek dan sync ke Odoo untuk ${r.name}`
                            }
                          >
                            <Icon e={syncingRowId === r.empId ? '⏳' : r.odooDraft?.state === 'draft' ? '🚀' : '🔄'} size={11} />
                            <span>
                              {syncingRowId === r.empId
                                ? 'Proses...'
                                : r.odooDraft?.state === 'draft'
                                ? `Update #${r.odooDraft.id}`
                                : 'Sync Odoo'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-gray-400 italic">No Odoo ID</span>
                        )}
                      </div>
                    </Td>

                    {/* Tombol Rincian */}
                    <Td>
                      <button
                        onClick={() => openDetailModal(r)}
                        className="px-2 py-1 text-[10px] font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition cursor-pointer flex items-center gap-1"
                        title="Lihat rincian Monetary Earnings (Regular Pay-SAN) & komponen Odoo"
                      >
                        <Icon e="🔍" size={11} />
                        <span>Rincian</span>
                      </button>
                    </Td>
                  </Tr>
                )
              })}
            </DataTable>

            {/* Pagination Controls Footer */}
            {totalItems > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-gray-50/70 border-t border-gray-100 text-xs text-gray-600">
                {/* Rows per page selector and range counter */}
                <div className="flex items-center gap-2">
                  <span className="text-gray-500">Baris:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      const val = e.target.value === 'all' ? 'all' : Number(e.target.value)
                      setPageSize(val)
                    }}
                    className="px-2 py-1 bg-white border border-gray-200 rounded-md text-xs font-medium text-gray-700 focus:outline-teal-600 cursor-pointer"
                  >
                    {[10, 15, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                    <option value="all">Semua ({totalItems})</option>
                  </select>
                  <span className="text-gray-500 ml-1">
                    Menampilkan{' '}
                    <strong className="text-gray-800">
                      {totalItems === 0
                        ? 0
                        : `${(startIndex + 1).toLocaleString('id-ID')}–${Math.min(startIndex + actualPageSize, totalItems).toLocaleString('id-ID')}`}
                    </strong>{' '}
                    dari <strong className="text-gray-800">{totalItems.toLocaleString('id-ID')}</strong> karyawan
                  </span>
                </div>

                {/* Page navigation buttons */}
                {pageSize !== 'all' && pageCount > 1 && (
                  <div className="flex items-center gap-1 self-end sm:self-auto">
                    <button
                      onClick={() => setPage(1)}
                      disabled={page === 1}
                      className="px-2 py-1 text-xs font-semibold text-gray-600 rounded hover:bg-gray-200/70 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                      title="Halaman Pertama"
                    >
                      «
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-2.5 py-1 text-xs font-semibold text-gray-600 rounded hover:bg-gray-200/70 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                    >
                      ‹ Prev
                    </button>

                    {/* Page number buttons */}
                    <div className="flex items-center gap-1 mx-1">
                      {Array.from({ length: pageCount }, (_, i) => i + 1)
                        .filter((p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1)
                        .reduce((acc, p, idx, arr) => {
                          if (idx > 0 && p - arr[idx - 1] > 1) {
                            acc.push('...')
                          }
                          acc.push(p)
                          return acc
                        }, [])
                        .map((item, idx) =>
                          item === '...' ? (
                            <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 select-none">
                              …
                            </span>
                          ) : (
                            <button
                              key={item}
                              onClick={() => setPage(item)}
                              className={`w-7 h-7 flex items-center justify-center rounded text-xs font-semibold transition cursor-pointer ${
                                page === item
                                  ? 'text-white shadow-xs'
                                  : 'text-gray-700 hover:bg-gray-200/70'
                              }`}
                              style={
                                page === item
                                  ? { background: 'linear-gradient(135deg, #052B52, #039299)' }
                                  : undefined
                              }
                            >
                              {item}
                            </button>
                          )
                        )}
                    </div>

                    <button
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                      disabled={page >= pageCount}
                      className="px-2.5 py-1 text-xs font-semibold text-gray-600 rounded hover:bg-gray-200/70 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                    >
                      Next ›
                    </button>
                    <button
                      onClick={() => setPage(pageCount)}
                      disabled={page >= pageCount}
                      className="px-2.5 py-1 text-xs font-semibold text-gray-600 rounded hover:bg-gray-200/70 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                      title="Halaman Terakhir"
                    >
                      »
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* TAB 2: SETORAN TRANSFER BANK DARI PAYSLIP ODOO (FORMAT BCA) */}
      {activeMainTab === 'disbursement' && (
        <div className="space-y-6">
          {/* Top Banner Status & Statistics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              onClick={() => setDisbursementAccountFilter('all')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
              title="Klik untuk menampilkan semua karyawan"
            >
              <StatCard
                title="Total Karyawan"
                value={`${disbursementStats.totalEmployees || 0} Orang`}
                subtitle={disbursementSource === 'odoo_live' ? '🟢 Live dari Odoo ERP' : 'Data Terverifikasi'}
                icon="👥"
                tone="brand"
              />
            </div>
            <div>
              <StatCard
                title="Total Dana Ditransfer"
                value={`Rp ${(disbursementStats.totalAmount || 0).toLocaleString('id-ID')}`}
                subtitle="Net Salary (Take Home Pay)"
                icon="💰"
                tone="purple"
              />
            </div>
            <div
              onClick={() => setDisbursementAccountFilter('filled')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
              title="Klik untuk menyaring hanya karyawan dengan nomor rekening terisi"
            >
              <StatCard
                title="Siap Transfer"
                value={`${disbursementStats.readyCount || 0} Karyawan`}
                subtitle={
                  disbursementStats.odooContactCount
                    ? `${disbursementStats.odooContactCount} dari Odoo Contact`
                    : "Rekening Lengkap & Valid"
                }
                icon="✅"
                tone="green"
              />
            </div>
            <div
              onClick={() => setDisbursementAccountFilter('empty')}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
              title="Klik untuk menyaring karyawan yang nomor rekeningnya belum diisi"
            >
              <StatCard
                title="Perlu Dilengkapi"
                value={`${disbursementStats.missingAccountCount || 0} Karyawan`}
                subtitle="Belum Ada No. Rekening"
                icon="⚠️"
                tone={disbursementStats.missingAccountCount > 0 ? 'orange' : 'teal'}
              />
            </div>
          </div>

          {/* Batch Configuration & Filters Bar */}
          <div className="bg-white rounded-xl border border-gray-200/80 p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 mb-4 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <span>🏢</span>
                  <span>Pengaturan Batch Setoran Transfer Bank (KlikBCA Bisnis - KBB)</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  File Excel 13 kolom yang dihasilkan siap di-upload ke internet banking BCA. Nominal diambil dari baris <strong className="text-teal-700">Net Salary</strong> Odoo.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-1 rounded-full font-mono font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                  Format: BCA Multi-Transfer (.xlsx)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end mb-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Berita Transfer (Remark) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={disbursementRemark}
                  onChange={(e) => setDisbursementRemark(e.target.value.toUpperCase())}
                  placeholder="Contoh: GAJI OKTOBER 2026"
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 font-mono uppercase text-gray-800 focus:bg-white focus:outline-teal-600 font-semibold"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">Maksimal 18 karakter sesuai standar bank</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Prefix Transaction ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={disbursementPrefix}
                  onChange={(e) => setDisbursementPrefix(e.target.value.toUpperCase())}
                  placeholder="Contoh: OCT0814"
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 font-mono uppercase text-gray-800 focus:bg-white focus:outline-teal-600 font-semibold"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">Format: [BULAN][BATCH] (contoh: OCT0814)</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Filter Bank Tujuan</label>
                <select
                  value={disbursementBankFilter}
                  onChange={(e) => setDisbursementBankFilter(e.target.value)}
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:bg-white focus:outline-teal-600"
                >
                  <option value="all">Semua Bank ({disbursementData.length})</option>
                  <option value="BCA">Hanya Rekening BCA</option>
                  <option value="non-bca">Transfer Antar Bank (Non-BCA)</option>
                </select>
                <span className="text-[10px] text-gray-400 mt-0.5 block">Filter sesama rekening BCA vs LLG/RTGS</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Filter Credited Account (No. Rekening)
                </label>
                <select
                  value={disbursementAccountFilter}
                  onChange={(e) => setDisbursementAccountFilter(e.target.value)}
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:bg-white focus:outline-teal-600 font-semibold"
                >
                  <option value="all">Semua Status Rekening ({accountCounts.total})</option>
                  <option value="filled">🟢 Rekening Terisi / Ada ({accountCounts.filled})</option>
                  <option value="empty">🟡 Rekening Belum Diisi / Kosong ({accountCounts.empty})</option>
                  <option value="odoo">✓ Dari Odoo Contact ({accountCounts.odoo})</option>
                  {accountCounts.manual > 0 && (
                    <option value="manual">✏️ Diedit Manual ({accountCounts.manual})</option>
                  )}
                </select>
                <span className="text-[10px] text-gray-400 mt-0.5 block">Saring rekening terisi vs belum diisi</span>
              </div>
            </div>

            {/* Action Bar & Search */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-gray-100">
              <div className="w-full sm:w-80">
                <input
                  type="text"
                  placeholder="Cari nama karyawan / NIK / No. Rekening..."
                  value={disbursementSearch}
                  onChange={(e) => setDisbursementSearch(e.target.value)}
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:bg-white focus:outline-teal-600"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  onClick={() => fetchDisbursementData(range.dateFrom, range.dateTo)}
                  disabled={disbursementLoading}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon e="🔄" size={13} />
                  <span>Refresh Odoo</span>
                </button>

                <button
                  onClick={handleDownloadBcaExcel}
                  disabled={disbursementLoading || filteredDisbursementItems.length === 0}
                  className="px-4 py-2 text-xs font-bold rounded-lg text-white transition shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  <Icon e="📥" size={14} />
                  <span>Download File Excel Setoran Bank (.xlsx)</span>
                  <span className="px-1.5 py-0.2 rounded bg-white/20 text-[11px] font-mono">
                    {filteredDisbursementItems.length}
                  </span>
                </button>
              </div>
            </div>

            {/* Quick Filter Pills Row */}
            <div className="flex flex-wrap items-center gap-2 pt-3 mt-3 border-t border-gray-100">
              <span className="text-[11px] font-bold text-gray-500 mr-1 flex items-center gap-1">
                <Icon e="🔍" size={12} />
                <span>Filter Cepat Rekening:</span>
              </span>
              <button
                type="button"
                onClick={() => setDisbursementAccountFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  disbursementAccountFilter === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <span>Semua</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  disbursementAccountFilter === 'all' ? 'bg-white/20' : 'bg-gray-200 text-gray-700'
                }`}>
                  {accountCounts.total}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDisbursementAccountFilter('filled')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  disbursementAccountFilter === 'filled'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <span>🟢 Terisi / Siap Transfer</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  disbursementAccountFilter === 'filled' ? 'bg-white/20' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {accountCounts.filled}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDisbursementAccountFilter('empty')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  disbursementAccountFilter === 'empty'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                <span>🟡 Belum Diisi / Kosong</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  disbursementAccountFilter === 'empty' ? 'bg-white/20' : 'bg-amber-200/80 text-amber-900 font-bold'
                }`}>
                  {accountCounts.empty}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDisbursementAccountFilter('odoo')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  disbursementAccountFilter === 'odoo'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100'
                }`}
              >
                <span>✓ Dari Odoo Contact</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  disbursementAccountFilter === 'odoo' ? 'bg-white/20' : 'bg-teal-100 text-teal-800'
                }`}>
                  {accountCounts.odoo}
                </span>
              </button>
              {accountCounts.manual > 0 && (
                <button
                  type="button"
                  onClick={() => setDisbursementAccountFilter('manual')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    disbursementAccountFilter === 'manual'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  <span>✏️ Diedit Manual</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    disbursementAccountFilter === 'manual' ? 'bg-white/20' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {accountCounts.manual}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive 13-Column Table */}
          <div className="bg-white rounded-xl border border-gray-200/80 shadow-xs overflow-hidden mb-6">
            <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-gray-50/50">
              <div>
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <span>📊</span>
                  <span>Pratinjau Data 13 Kolom Sesuai Template Transfer Bank BCA</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Kolom Amount ditarik dari hasil perhitungan Net Salary Odoo. Nomor rekening disinkronkan otomatis dari Contact Karyawan Odoo (<code className="text-teal-700 font-mono">res.partner.bank</code>). Klik tombol pensil jika ada penyesuaian khusus.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {disbursementAccountFilter !== 'all' && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-teal-100 text-teal-800 flex items-center gap-1 shadow-2xs">
                    <span>Filter:</span>
                    <strong>
                      {disbursementAccountFilter === 'filled'
                        ? '🟢 Rekening Terisi'
                        : disbursementAccountFilter === 'empty'
                        ? '🟡 Belum Diisi'
                        : disbursementAccountFilter === 'odoo'
                        ? '✓ Dari Odoo'
                        : '✏️ Manual'}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setDisbursementAccountFilter('all')}
                      className="ml-1 text-teal-900 hover:text-black font-bold cursor-pointer"
                      title="Reset filter rekening"
                    >
                      ×
                    </button>
                  </span>
                )}
                <span className="text-xs text-gray-500">
                  Menampilkan <strong className="text-gray-900">{filteredDisbursementItems.length}</strong> karyawan
                </span>
              </div>
            </div>

            {disbursementLoading ? (
              <div className="py-20 text-center text-gray-400 text-xs">
                <div className="inline-block animate-spin text-3xl mb-2">⏳</div>
                <p className="font-semibold text-gray-600">Menghubungkan ke Odoo dan menarik slip gaji...</p>
                <p className="text-[11px] text-gray-400 mt-1">Mengambil baris Net Salary dari hr.payslip.line</p>
              </div>
            ) : filteredDisbursementItems.length === 0 ? (
              <div className="py-16 text-center text-gray-400 text-xs">
                <p className="text-sm font-semibold text-gray-600">Tidak ada data transfer yang cocok.</p>
                <p className="mt-1">Coba sesuaikan kata kunci pencarian atau filter status rekening.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white text-left font-mono text-[11px]">
                      <th className="p-3 border-b border-slate-800 text-center w-12">No</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Transaction ID</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Transfer Type</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Credited Account</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Receiver Name</th>
                      <th className="p-3 border-b border-slate-800 text-right whitespace-nowrap">Amount (Net Odoo)</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">NIP</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Remark</th>
                      <th className="p-3 border-b border-slate-800 whitespace-nowrap">Beneficiary Email</th>
                      <th className="p-3 border-b border-slate-800 text-center w-16 whitespace-nowrap">Swift</th>
                      <th className="p-3 border-b border-slate-800 text-center w-14 whitespace-nowrap">Cust Type</th>
                      <th className="p-3 border-b border-slate-800 text-center w-14 whitespace-nowrap">Residence</th>
                      <th className="p-3 border-b border-slate-800 text-center w-24">Aksi Rekening</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDisbursementItems.map((item, idx) => {
                      const seqStr = String(idx + 1).padStart(2, '0')
                      const txId = `${disbursementPrefix || 'OCT0814'}${seqStr}`
                      const hasAccount = item.bankAccountNumber && String(item.bankAccountNumber).trim().length >= 5
                      const netVal = Number(item.netSalary) || 0

                      return (
                        <tr
                          key={item.id || idx}
                          className={`border-b border-gray-100 hover:bg-teal-50/40 transition ${
                            !hasAccount ? 'bg-amber-50/50' : ''
                          }`}
                        >
                          <td className="p-3 text-center font-mono text-gray-500 font-bold">{idx + 1}</td>
                          <td className="p-3 font-mono font-bold text-slate-800 whitespace-nowrap">{txId}</td>
                          <td className="p-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                              {item.bankName || 'BCA'}
                            </span>
                          </td>
                          <td className="p-3 font-mono font-bold whitespace-nowrap">
                            {hasAccount ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-gray-900 tracking-wider">{item.bankAccountNumber}</span>
                                {item.bankSource === 'odoo_contact' && (
                                  <span
                                    className="text-[9px] font-sans font-semibold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    title="Disinkronkan otomatis dari Odoo Contact (res.partner.bank)"
                                  >
                                    ✓ Odoo
                                  </span>
                                )}
                                {item.bankSource === 'manual_edit' && (
                                  <span
                                    className="text-[9px] font-sans font-semibold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200"
                                    title="Disesuaikan manual di PeopleHub"
                                  >
                                    ✏️ Manual
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-amber-800 font-bold bg-amber-100 px-2 py-0.5 rounded text-[10px] border border-amber-300">
                                ⚠️ Belum Diisi
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-bold text-gray-900 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>{item.bankAccountHolder || item.name}</span>
                              {item.odoo_id && (
                                <span className="text-[9px] font-mono text-teal-700 bg-teal-50 px-1.5 py-0.2 rounded border border-teal-200">
                                  Odoo #{item.odoo_id}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap text-sm">
                            Rp {netVal.toLocaleString('id-ID')}
                          </td>
                          <td className="p-3 font-mono text-gray-600 whitespace-nowrap">{item.nik || '—'}</td>
                          <td className="p-3 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                            {disbursementRemark || getDefaultRemark(range.dateTo)}
                          </td>
                          <td className="p-3 text-gray-500 whitespace-nowrap">{item.email || '—'}</td>
                          <td className="p-3 text-center font-mono text-gray-400 whitespace-nowrap">
                            {(item.bankName || 'BCA') === 'BCA' ? '—' : (item.swiftCode || '—')}
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-gray-700">1</td>
                          <td className="p-3 text-center font-mono font-bold text-gray-700">1</td>
                          <td className="p-3 text-center whitespace-nowrap">
                            <button
                              onClick={() =>
                                setBankEditModal({
                                  open: true,
                                  empId: item.id,
                                  name: item.name,
                                  bankName: item.bankName || 'BCA',
                                  bankAccountNumber: item.bankAccountNumber || '',
                                  bankAccountHolder: item.bankAccountHolder || item.name,
                                })
                              }
                              className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-white hover:bg-teal-50 hover:text-teal-700 border border-gray-300 transition cursor-pointer flex items-center gap-1 mx-auto shadow-2xs"
                              title="Edit nomor rekening karyawan ini"
                            >
                              <Icon e="✏️" size={11} />
                              <span>{hasAccount ? 'Edit' : 'Isi Rekening'}</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sync Result Details Modal */}
      {syncResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-teal-950 text-white">
              <div>
                <h3 className="text-sm font-bold">Hasil Sinkronisasi Odoo Payroll</h3>
                <p className="text-[11px] text-teal-300">
                  Batch: {syncResult.runName} (ID: #{syncResult.runId})
                </p>
              </div>
              <button
                onClick={() => setSyncResult(null)}
                className="text-gray-300 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="text-[10px] text-gray-500">Total Karyawan</p>
                  <p className="text-base font-bold text-gray-900">{syncResult.totalSyncable}</p>
                </div>
                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100">
                  <p className="text-[10px] text-emerald-600 font-semibold">Sukses Input</p>
                  <p className="text-base font-bold text-emerald-700">{syncResult.successCount}</p>
                </div>
                <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-100">
                  <p className="text-[10px] text-rose-600 font-semibold">Gagal</p>
                  <p className="text-base font-bold text-rose-700">{syncResult.failedCount}</p>
                </div>
              </div>

              <div className="space-y-1.5 mt-2">
                <h4 className="text-xs font-bold text-gray-700">Rincian Per Karyawan:</h4>
                {syncResult.results?.map((res, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded-lg text-xs flex items-center justify-between border ${
                      res.status === 'synced'
                        ? 'bg-gray-50 border-gray-200'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-gray-900">{res.name}</span>
                      <span className="text-[10px] text-gray-400 font-mono ml-1.5">
                        (Odoo #{res.odoo_id})
                      </span>
                      <p className="text-[10px] text-gray-500 mt-0.5">{res.message}</p>
                    </div>
                    {res.status === 'synced' ? (
                      <span className="text-emerald-600 font-bold text-xs">✓ Synced</span>
                    ) : (
                      <span className="text-rose-600 font-bold text-xs">✗ Error</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setSyncResult(null)}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg text-white"
                style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Employee Payroll Detail Modal (6 Aturan HO & Gudang) */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-200">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-teal-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <EmployeeAvatar name={selectedDetail.name} />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{selectedDetail.name}</h3>
                    {selectedDetail.odoo_id && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        Odoo #{selectedDetail.odoo_id}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-300">
                    {selectedDetail.nik} · {selectedDetail.dept} · {selectedDetail.location} ({selectedDetail.workingDays} Hari Kerja Cut-off)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-gray-300 hover:text-white text-lg font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4">
              {/* Komponen Gaji Pokok & Tunjangan */}
              <div>
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Komponen Gaji Dasar</h4>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100">
                    <span className="text-[10px] text-gray-500 font-medium">Gaji Pokok (75%)</span>
                    <p className="text-xs font-bold text-blue-900 font-mono mt-0.5">
                      Rp {(selectedDetail.basicSalary || 0).toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100">
                    <span className="text-[10px] text-gray-500 font-medium">Transport (15%)</span>
                    <p className="text-xs font-bold text-amber-900 font-mono mt-0.5">
                      {selectedDetail.enableTransport ? `Rp ${(selectedDetail.transportAllowance || 0).toLocaleString('id-ID')}` : 'Rp 0'}
                    </p>
                    <span className="text-[9px] text-gray-400">
                      {selectedDetail.enableTransport ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="p-3 bg-teal-50/60 rounded-xl border border-teal-100">
                    <span className="text-[10px] text-gray-500 font-medium">NPA (10%)</span>
                    <p className="text-xs font-bold text-teal-900 font-mono mt-0.5">
                      {(selectedDetail.enableNonPermanent ?? selectedDetail.enableKpi) ? `Rp ${(selectedDetail.nonPermanentAllowance ?? selectedDetail.kpiAllowance ?? 0).toLocaleString('id-ID')}` : 'Rp 0'}
                    </p>
                    <span className="text-[9px] text-gray-400">
                      {(selectedDetail.enableNonPermanent ?? selectedDetail.enableKpi) ? 'Item Odoo: NPA' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-100">
                    <span className="text-[10px] text-gray-500 font-medium">Total Gross</span>
                    <p className="text-xs font-bold text-purple-950 font-mono mt-0.5">
                      Rp {(selectedDetail.grossSalary || 0).toLocaleString('id-ID')}
                    </p>
                    <span className="text-[9px] text-gray-400">100% Utuh</span>
                  </div>
                </div>
              </div>

              {/* Rincian 6 Aturan Kalkulator Payroll */}
              <div>
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Penyesuaian & Potongan Cut-Off</h4>
                <div className="space-y-2 border border-gray-200 rounded-xl p-3 bg-gray-50/40 text-xs">
                  {/* Lembur */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-600 font-bold">⚡ Lembur (Overtime)</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        ({selectedDetail.overtimeHours || 0} Jam · Item Odoo: Overtime)
                      </span>
                    </div>
                    <span className="font-bold text-emerald-700 font-mono">
                      {selectedDetail.overtimeAmount > 0 ? `+Rp ${selectedDetail.overtimeAmount.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>

                  {/* Setengah Hari */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="text-rose-600 font-bold">🌓 Izin Setengah Hari</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        ({selectedDetail.halfDayCount || 0}x kejadian · Item Odoo: Half Leave)
                      </span>
                    </div>
                    <span className="font-bold text-rose-700 font-mono">
                      {selectedDetail.halfDayDeduction > 0 ? `-Rp ${selectedDetail.halfDayDeduction.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>

                  {/* Sick Leave */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-amber-700 font-bold">🩺 Cuti Sakit (Sick Leave)</span>
                        <span className="text-[10px] text-gray-500 font-mono">
                          ({selectedDetail.sickDays || 0} hari · Item Odoo: Sick Leave)
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        Hanya memotong prorata transport/hari (Gaji Pokok & NPA tetap dibayar penuh)
                      </p>
                    </div>
                    <span className="font-bold text-rose-700 font-mono">
                      {selectedDetail.sickLeaveDeduction > 0 ? `-Rp ${selectedDetail.sickLeaveDeduction.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>

                  {/* Unpaid Leave */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="text-rose-600 font-bold">🚫 Unpaid Leave / Mangkir</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        ({selectedDetail.unpaidDays || 0} hari · Item Odoo: Leave)
                      </span>
                    </div>
                    <span className="font-bold text-rose-700 font-mono">
                      {selectedDetail.unpaidLeaveDeduction > 0 ? `-Rp ${selectedDetail.unpaidLeaveDeduction.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>

                  {/* Denda Keterlambatan */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="text-rose-600 font-bold">⏰ Denda Telat Presensi</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        ({selectedDetail.lateDays || 0} hari / {selectedDetail.lateMinutes || 0} menit · Item Odoo: Late)
                      </span>
                    </div>
                    <span className="font-bold text-rose-700 font-mono">
                      {selectedDetail.totalPenalty > 0 ? `-Rp ${selectedDetail.totalPenalty.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>

                  {/* Reward Kehadiran */}
                  <div className="flex items-center justify-between py-1.5 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="text-purple-700 font-bold">🎁 Reward Kehadiran Penuh</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        (Item Odoo: Attendance_Reward)
                      </span>
                    </div>
                    <span className="font-bold text-purple-700 font-mono">
                      {selectedDetail.rewardAmount > 0 ? `+Rp ${selectedDetail.rewardAmount.toLocaleString('id-ID')}` : 'Rp 0'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Monetary Earnings (Structure: Indonesia: Regular Pay-SAN) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Monetary Earnings — Indonesia: Regular Pay-SAN
                  </h4>
                  <button
                    type="button"
                    onClick={handleSaveVariableEarnings}
                    disabled={savingVarEarnings}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {savingVarEarnings ? 'Menyimpan...' : '💾 Simpan Catering/THR/Other'}
                  </button>
                </div>
                <div className="border border-fuchsia-200 rounded-xl overflow-hidden text-xs bg-white">
                  <div className="bg-fuchsia-700 text-white px-3 py-1.5 font-bold flex items-center justify-between text-[11px]">
                    <span>Komponen Monetary Earnings</span>
                    <span>Rule Odoo / Nominal</span>
                  </div>
                  <div className="divide-y divide-gray-100 px-3">
                    <div className="flex items-center justify-between py-1.5">
                      <span>Basic Salary <span className="text-[10px] text-gray-400 font-mono">(BASIC · 75%)</span></span>
                      <span className="font-mono font-semibold">Rp {(selectedDetail.basicSalary || 0).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span>Non Permanent Allowance <span className="text-[10px] text-gray-400 font-mono">(Non_Permanent_Allowance · 10%)</span></span>
                      <span className="font-mono font-semibold">
                        Rp {((selectedDetail.enableNonPermanent ?? selectedDetail.enableKpi) ? (selectedDetail.nonPermanentAllowance ?? selectedDetail.kpiAllowance ?? 0) : 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span>Transport Allowance <span className="text-[10px] text-gray-400 font-mono">(TRANSPORT_ALW · 15%)</span></span>
                      <span className="font-mono font-semibold">
                        Rp {(selectedDetail.enableTransport ? (selectedDetail.transportAllowance || 0) : 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span>Attendance Reward <span className="text-[10px] text-gray-400 font-mono">(Attendance_Reward)</span></span>
                      <span className="font-mono font-semibold text-purple-700">Rp {(selectedDetail.rewardAmount || 0).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span>Overtime <span className="text-[10px] text-gray-400 font-mono">(Overtime)</span></span>
                      <span className="font-mono font-semibold text-emerald-700">Rp {(selectedDetail.overtimeAmount || 0).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 gap-3">
                      <label className="text-gray-700">Catering <span className="text-[10px] text-gray-400 font-mono">(Catering)</span></label>
                      <input
                        type="number"
                        min="0"
                        value={varEarningsForm.cateringAmount}
                        onChange={(e) => setVarEarningsForm((p) => ({ ...p, cateringAmount: Number(e.target.value) || 0 }))}
                        className="w-36 text-right font-mono text-xs border border-gray-300 rounded px-2 py-1 focus:outline-teal-600"
                      />
                    </div>
                    <div className="flex items-center justify-between py-1.5 gap-3">
                      <label className="text-gray-700">THR/ Bonus <span className="text-[10px] text-gray-400 font-mono">(THR)</span></label>
                      <input
                        type="number"
                        min="0"
                        value={varEarningsForm.thrAmount}
                        onChange={(e) => setVarEarningsForm((p) => ({ ...p, thrAmount: Number(e.target.value) || 0 }))}
                        className="w-36 text-right font-mono text-xs border border-gray-300 rounded px-2 py-1 focus:outline-teal-600"
                      />
                    </div>
                    <div className="flex items-center justify-between py-1.5 gap-3">
                      <label className="text-gray-700">Other <span className="text-[10px] text-gray-400 font-mono">(Other)</span></label>
                      <input
                        type="number"
                        min="0"
                        value={varEarningsForm.otherAmount}
                        onChange={(e) => setVarEarningsForm((p) => ({ ...p, otherAmount: Number(e.target.value) || 0 }))}
                        className="w-36 text-right font-mono text-xs border border-gray-300 rounded px-2 py-1 focus:outline-teal-600"
                      />
                    </div>
                    <div className="flex items-center justify-between py-2 bg-fuchsia-50/70 -mx-3 px-3 font-bold text-fuchsia-950">
                      <span>Subtotal (A)</span>
                      <span className="font-mono text-sm">
                        Rp {(
                          ((selectedDetail.isProrated ? selectedDetail.proratedBaseGross : selectedDetail.grossSalary) || 0) +
                          (selectedDetail.rewardAmount || 0) +
                          (selectedDetail.overtimeAmount || 0) +
                          (Number(varEarningsForm.cateringAmount) || 0) +
                          (Number(varEarningsForm.thrAmount) || 0) +
                          (Number(varEarningsForm.otherAmount) || 0)
                        ).toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Prorata */}
              {selectedDetail.isProrated && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <div className="font-bold">⚠️ Perhitungan Prorata Diterapkan:</div>
                  <p className="mt-0.5 text-amber-800">
                    {selectedDetail.prorateReason} ({selectedDetail.activeWorkingDays} hari aktif dari {selectedDetail.workingDays} hari kerja cut-off).
                    Gaji dasar disesuaikan dari Rp {selectedDetail.grossSalary.toLocaleString('id-ID')} menjadi <strong>Rp {selectedDetail.proratedBaseGross.toLocaleString('id-ID')}</strong>.
                  </p>
                </div>
              )}

              {/* Info Take Home Pay di Odoo ERP */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <span>🏢</span>
                    <span>Kalkulasi Akhir Take Home Pay (THP) di Odoo ERP</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Seluruh komponen Gaji Pokok, Tunjangan, Lembur, dan Potongan di atas disinkronkan ke Odoo. Perhitungan BPJS Kesehatan/Ketenagakerjaan, Pajak PPh 21, dan THP final dihitung otomatis di sistem Odoo.
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-200 text-slate-700 whitespace-nowrap ml-3">
                  Diproses di Odoo
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
              <div>
                {selectedDetail.odooDraft ? (
                  <span className="text-xs font-semibold text-emerald-700">
                    Draft Slip Gaji Terdeteksi (#{selectedDetail.odooDraft.id})
                  </span>
                ) : (
                  <span className="text-xs text-gray-500">
                    {selectedDetail.odoo_id ? 'Draft slip gaji belum ada di Odoo' : 'Belum memiliki Odoo Employee ID'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 transition cursor-pointer"
                >
                  Tutup
                </button>
                {selectedDetail.odoo_id && (
                  <button
                    onClick={() => {
                      handleSyncSingle(selectedDetail.empId, selectedDetail.name)
                      setSelectedDetail(null)
                    }}
                    disabled={syncing}
                    className="px-4 py-1.5 text-xs font-semibold rounded-lg text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                    style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                  >
                    Sync Sekarang ke Odoo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Edit Modal Rekening Bank Karyawan */}
      {bankEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-200">
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 to-teal-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Kelola Rekening Bank Transfer</h3>
                <p className="text-[11px] text-teal-300">{bankEditModal.name}</p>
              </div>
              <button
                onClick={() => setBankEditModal(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-gray-300 hover:text-white text-base font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveBankModal} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Nama Bank</label>
                <select
                  value={bankEditModal.bankName}
                  onChange={(e) => setBankEditModal({ ...bankEditModal, bankName: e.target.value })}
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:bg-white focus:outline-teal-600 font-semibold"
                >
                  <option value="BCA">BCA (Bank Central Asia)</option>
                  <option value="MANDIRI">Bank Mandiri</option>
                  <option value="BNI">BNI (Bank Negara Indonesia)</option>
                  <option value="BRI">BRI (Bank Rakyat Indonesia)</option>
                  <option value="PERMATA">Bank Permata</option>
                  <option value="CIMB">CIMB Niaga</option>
                  <option value="BSI">Bank Syariah Indonesia (BSI)</option>
                  <option value="DANAMON">Bank Danamon</option>
                  <option value="PANIN">Panin Bank</option>
                  <option value="MAYBANK">Maybank Indonesia</option>
                  <option value="LAINNYA">Bank Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Nomor Rekening <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Contoh: 67543580"
                  value={bankEditModal.bankAccountNumber}
                  onChange={(e) =>
                    setBankEditModal({
                      ...bankEditModal,
                      bankAccountNumber: e.target.value.replace(/[^0-9]/g, ''),
                    })
                  }
                  required
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 font-mono font-bold text-gray-900 focus:bg-white focus:outline-teal-600"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">Hanya angka tanpa tanda hubung atau spasi</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Nama Pemilik Rekening</label>
                <input
                  type="text"
                  placeholder="Sesuai nama di buku tabungan"
                  value={bankEditModal.bankAccountHolder}
                  onChange={(e) =>
                    setBankEditModal({ ...bankEditModal, bankAccountHolder: e.target.value.toUpperCase() })
                  }
                  className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 uppercase font-semibold text-gray-800 focus:bg-white focus:outline-teal-600"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBankEditModal(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={bankSaving || !bankEditModal.bankAccountNumber}
                  className="px-4 py-1.5 text-xs font-bold rounded-lg text-white transition shadow-xs cursor-pointer disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  {bankSaving ? 'Menyimpan...' : 'Simpan Rekening'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

