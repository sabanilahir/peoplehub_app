'use client'
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import * as XLSX from 'xlsx'
import { normalizeFingerspotRows, generateFingerspotTemplate } from '@/lib/fingerspotExcelParser'
import { parseFingerspotFia } from '@/lib/fingerspotFiaParser'
import { useAttendanceStore, todayStr } from '@/store/attendanceStore'
import { useEmployeeStore } from '@/store/employeeStore'
import { useStructureStore } from '@/store/structureStore'
import { useT } from '@/store/languageStore'
import { exportCsv } from '@/utils/exportCsv'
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
import { resolveLocationCode } from '@/lib/attendanceCalculator'

const STATUS_TONES = {
  Present: 'success',
  Late: 'warning',
  Absent: 'danger',
  Leave: 'info',
}

const LOCATION_LABELS = {
  ho: 'Head Office (HO)',
  gudang: 'Gudang',
  sales: 'Area Sales (Others)',
  livestream: 'Livestream (Manhattan)',
}

const LOCATION_BADGE_STYLE = {
  ho: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  gudang: 'bg-amber-50 text-amber-700 border-amber-200',
  sales: 'bg-teal-50 text-teal-700 border-teal-200',
  livestream: 'bg-purple-50 text-purple-700 border-purple-200',
}

const OFFICIAL_DEPARTMENTS = [
  'Administration',
  'Brand Marketing',
  'Ecommerce & Ads',
  'Engineering',
  'FAT',
  'Fullfilment',
  'HR/GA',
  'IT',
  'Live Streaming',
  'Product Development',
  'Purchasing',
  'Sales Offline',
  'Supplychain',
  'Support',
]

/**
 * Mendeteksi sumber pencatatan presensi:
 * - 'fingerspot' : Dari mesin Fingerspot (API Cloud atau Upload Excel)
 * - 'mobile'     : Dari aplikasi mobile / live GPS
 * - 'manual'     : Dibuat manual oleh HR / Admin
 */
function getRecordSource(rec) {
  if (!rec) return 'manual'
  const inLoc = (rec.checkInLocation || '').toLowerCase()
  const outLoc = (rec.checkOutLocation || '').toLowerCase()
  const note = (rec.note || '').toLowerCase()

  if (
    inLoc.includes('fingerspot') ||
    outLoc.includes('fingerspot') ||
    note.includes('fingerspot') ||
    inLoc.includes('mesin') ||
    outLoc.includes('mesin') ||
    inLoc.includes('excel') ||
    outLoc.includes('excel') ||
    note.includes('excel')
  ) {
    return 'fingerspot'
  }
  if (
    rec.checkInLat != null ||
    rec.checkOutLat != null ||
    inLoc.includes('gps') ||
    inLoc.includes('mobile') ||
    outLoc.includes('gps') ||
    outLoc.includes('mobile') ||
    rec.isWithinRadius != null
  ) {
    return 'mobile'
  }
  return 'manual'
}

/**
 * Menghitung rentang tanggal cut-off presensi (26 bulan lalu s/d 25 bulan berjalan)
 */
function calculateCutoffRange(dateRef) {
  const d = dateRef ? new Date(dateRef) : new Date()
  const year = d.getFullYear()
  const month = d.getMonth()
  const day = d.getDate()

  let startYear, startMonth, endYear, endMonth

  if (day >= 26) {
    startYear = year
    startMonth = month
    const nextDate = new Date(year, month + 1, 1)
    endYear = nextDate.getFullYear()
    endMonth = nextDate.getMonth()
  } else {
    const prevDate = new Date(year, month - 1, 1)
    startYear = prevDate.getFullYear()
    startMonth = prevDate.getMonth()
    endYear = year
    endMonth = month
  }

  const pad = (n) => String(n).padStart(2, '0')
  const dateFrom = `${startYear}-${pad(startMonth + 1)}-26`
  const dateTo = `${endYear}-${pad(endMonth + 1)}-25`

  return { dateFrom, dateTo }
}

function EmployeeAvatar({ name, photo, size = 'w-8 h-8' }) {
  const initials = (name || '?')
    .trim()
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div
      className={`${size} rounded-full flex items-center justify-center overflow-hidden flex-shrink-0 text-white font-bold text-xs`}
      style={{
        background: photo ? undefined : 'linear-gradient(135deg, #052B52, #039299)',
      }}
    >
      {photo ? <img src={photo} alt="" className="w-full h-full object-cover" /> : initials}
    </div>
  )
}

function PaginationFooter({
  page,
  pageSize,
  totalItems,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [15, 25, 50, 100],
  itemLabel = 'data',
}) {
  if (totalItems === 0) return null
  const startItem = (page - 1) * pageSize + 1
  const endItem = Math.min(page * pageSize, totalItems)

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3.5 bg-gray-50/80 border-t border-gray-200 rounded-b-2xl text-xs text-gray-500 flex-wrap">
      {/* Kiri: Selector Baris per halaman & Ringkasan Entri */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <span className="text-gray-600 font-medium">Baris per halaman:</span>
        <select
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value))
            onPageChange(1)
          }}
          className="px-2.5 py-1 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 bg-white hover:border-teal-400 outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer transition shadow-2xs"
        >
          {pageSizeOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <span className="text-gray-300">|</span>
        <span className="text-gray-600">
          Menampilkan <strong className="text-gray-900 font-bold">{startItem}</strong>–<strong className="text-gray-900 font-bold">{endItem}</strong> dari{' '}
          <strong className="text-gray-900 font-bold">{totalItems.toLocaleString('id-ID')}</strong> {itemLabel}
        </span>
      </div>

      {/* Kanan: Navigasi Tombol Halaman */}
      <div className="flex items-center gap-1 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={page <= 1}
          title="Halaman Pertama"
          className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 disabled:opacity-40 disabled:hover:bg-white font-bold transition shadow-2xs cursor-pointer"
        >
          «
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 disabled:opacity-40 disabled:hover:bg-white font-medium transition shadow-2xs cursor-pointer flex items-center gap-1"
        >
          <span>‹</span>
          <span>Sebelumnya</span>
        </button>
        <div className="px-3 py-1.5 text-xs text-gray-600 font-medium">
          Halaman <strong className="text-gray-900 font-bold">{page}</strong> dari{' '}
          <strong className="text-gray-900 font-bold">{totalPages}</strong>
        </div>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 disabled:opacity-40 disabled:hover:bg-white font-medium transition shadow-2xs cursor-pointer flex items-center gap-1"
        >
          <span>Berikutnya</span>
          <span>›</span>
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={page >= totalPages}
          title="Halaman Terakhir"
          className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 disabled:opacity-40 disabled:hover:bg-white font-bold transition shadow-2xs cursor-pointer"
        >
          »
        </button>
      </div>
    </div>
  )
}

export default function HRAttendancePage() {
  const t = useT()
  const { records, updateRecord, addRecord } = useAttendanceStore()
  const { employees } = useEmployeeStore()
  const { departments } = useStructureStore()

  const defaultCutoff = useMemo(() => calculateCutoffRange(), [])
  const [activeTab, setActiveTab] = useState('summary') // 'summary' | 'daily'
  const [dbRecords, setDbRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [isFilterApplied, setIsFilterApplied] = useState(false) // Default kosong saat dibuka

  // Filter States (Default awal belum ada filter aktif)
  const [dateFilterMode, setDateFilterMode] = useState(null) // 'cutoff' | 'month' | 'today' | 'yesterday' | '7days' | '30days' | 'custom' | 'all' | null
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedLocation, setSelectedLocation] = useState('all')
  const [selectedDept, setSelectedDept] = useState('all')
  const [selectedStatus, setSelectedStatus] = useState('all')
  const [selectedSource, setSelectedSource] = useState('all') // 'all' | 'fingerspot' | 'mobile' | 'manual'
  const [search, setSearch] = useState('')

  // ── Pagination States ──────────────────────────────────────────────────
  const [summaryPage, setSummaryPage] = useState(1)
  const [summaryPageSize, setSummaryPageSize] = useState(25)

  const [dailyPage, setDailyPage] = useState(1)
  const [dailyPageSize, setDailyPageSize] = useState(25)

  const [fingerspotPage, setFingerspotPage] = useState(1)
  const [fingerspotPageSize, setFingerspotPageSize] = useState(25)

  const [modalPage, setModalPage] = useState(1)
  const modalPageSize = 15

  // Drill-down Modal State
  const [selectedEmpDetail, setSelectedEmpDetail] = useState(null)

  // Reset pagination saat filter berubah
  useEffect(() => {
    setSummaryPage(1)
    setDailyPage(1)
    setFingerspotPage(1)
  }, [search, selectedLocation, selectedDept, selectedStatus, selectedSource, dateFrom, dateTo, isFilterApplied])

  // Reset modal page saat karyawan detail dibuka
  useEffect(() => {
    setModalPage(1)
  }, [selectedEmpDetail])

  // Real-time Calculation States
  const [calculatingEdit, setCalculatingEdit] = useState(false)
  const [calcEditPreview, setCalcEditPreview] = useState(null)
  const [calcAddPreview, setCalcAddPreview] = useState(null)

  // Edit / Add Modal States
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [editForm, setEditForm] = useState({
    checkIn: '',
    checkOut: '',
    status: 'Present',
    penaltyAmount: 0,
    lateMinutes: 0,
    note: '',
  })

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [addForm, setAddForm] = useState({
    empId: '',
    date: todayStr(),
    checkIn: '09:00',
    checkOut: '18:00',
    status: 'Present',
    penaltyAmount: 0,
    note: '',
  })

  // Fingerspot Sync Modal State
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [syncDateMode, setSyncDateMode] = useState('today') // 'today' | 'yesterday' | '7days' | 'custom'
  const [syncStartDate, setSyncStartDate] = useState(todayStr())
  const [syncEndDate, setSyncEndDate] = useState(todayStr())
  const [isSyncingFingerspot, setIsSyncingFingerspot] = useState(false)
  const [syncResultMsg, setSyncResultMsg] = useState(null)
  const [fingerspotSimMode, setFingerspotSimMode] = useState(null)

  useEffect(() => {
    if (!syncModalOpen) return
    fetch('/api/attendance/fingerspot/settings')
      .then((r) => r.json())
      .then((j) => {
        if (j?.settings) {
          setFingerspotSimMode(Boolean(j.settings.simulationMode))
        }
      })
      .catch(() => {})
  }, [syncModalOpen])

  const handleExecuteFingerspotSync = async () => {
    try {
      setIsSyncingFingerspot(true)
      setSyncResultMsg(null)

      let start = syncStartDate
      let end = syncEndDate

      if (syncDateMode === 'today') {
        start = todayStr()
        end = todayStr()
      } else if (syncDateMode === 'yesterday') {
        const d = new Date()
        d.setDate(d.getDate() - 1)
        start = d.toISOString().split('T')[0]
        end = start
      } else if (syncDateMode === '7days') {
        const d = new Date()
        d.setDate(d.getDate() - 6)
        start = d.toISOString().split('T')[0]
        end = todayStr()
      }

      const res = await fetch('/api/attendance/fingerspot/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: start, endDate: end }),
      })

      const data = await res.json()
      if (data.success) {
        const modeTag = data.isMock ? ' [Mode Simulasi]' : ' [Live API]'
        setSyncResultMsg({
          type: 'success',
          text: `✅${modeTag} ${data.message} (${start} s/d ${end})`,
        })
        setDateFrom(start)
        setDateTo(end)
        setIsFilterApplied(true)
        setSelectedSource('fingerspot')
        fetchFilteredRecords(start, end)
      } else {
        setSyncResultMsg({
          type: 'error',
          text: `❌ ${data.error || 'Gagal sinkronisasi data Fingerspot'}`,
        })
      }
    } catch (err) {
      setSyncResultMsg({
        type: 'error',
        text: `❌ Terjadi kesalahan jaringan saat sync: ${err.message}`,
      })
    } finally {
      setIsSyncingFingerspot(false)
    }
  }

  // Fingerspot Excel / CSV / .fia Upload & Pre-Merge Summary Modal State & Handlers
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadNormalizedLogs, setUploadNormalizedLogs] = useState([])
  const [uploadFormatType, setUploadFormatType] = useState('raw_log') // 'raw_log' | 'daily_summary' | 'fia'
  const [registeredDevices, setRegisteredDevices] = useState([])
  const [loadingRegisteredDevices, setLoadingRegisteredDevices] = useState(false)
  const [uploadSelectedSns, setUploadSelectedSns] = useState(null)
  const [uploadMergePreview, setUploadMergePreview] = useState(null)
  const [uploadPreviewLoading, setUploadPreviewLoading] = useState(false)
  const [uploadSummaryTab, setUploadSummaryTab] = useState('employees') // 'employees' | 'daily' | 'mapping'
  const [uploadPinMappings, setUploadPinMappings] = useState({})
  const [uploadSavePinMappings, setUploadSavePinMappings] = useState(true)
  const [uploadProcessing, setUploadProcessing] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [uploadErrors, setUploadErrors] = useState([])

  const loadRegisteredGudangDevices = async () => {
    try {
      setLoadingRegisteredDevices(true)
      const res = await fetch('/api/attendance/fingerspot/devices')
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setRegisteredDevices(data.data)
        return data.data
      }
    } catch (err) {
      console.error('Error loading registered Fingerspot devices:', err)
    } finally {
      setLoadingRegisteredDevices(false)
    }
    return []
  }

  const refreshMergePreview = async (logs, selectedSns, pinMappings, fileName) => {
    if (!Array.isArray(logs) || logs.length === 0) {
      setUploadMergePreview(null)
      return
    }
    try {
      setUploadPreviewLoading(true)
      const res = await fetch('/api/attendance/fingerspot/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'preview',
          logs,
          selectedSns,
          pinMappings,
          fileName: fileName || uploadFile?.name || 'upload_fingerspot',
        }),
      })
      const data = await res.json()
      if (data.success) {
        setUploadMergePreview(data)
      } else {
        setUploadErrors([data.error || 'Gagal menghitung summary merge presensi.'])
      }
    } catch (err) {
      console.error('Error computing merge preview:', err)
      setUploadErrors([`Gagal menghitung summary merge: ${err.message}`])
    } finally {
      setUploadPreviewLoading(false)
    }
  }

  const handleSelectUploadFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadFile(file)
    setUploadErrors([])
    setUploadResult(null)
    setUploadMergePreview(null)
    setUploadPinMappings({})
    setUploadSummaryTab('employees')

    try {
      // Pastikan daftar mesin Gudang terdaftar sudah termuat
      const devicesList =
        registeredDevices.length > 0 ? registeredDevices : await loadRegisteredGudangDevices()

      let normalized = []
      const isFiaFile = /\.fia$/i.test(file.name)

      if (isFiaFile) {
        const rawText = await file.text()
        const parsedFia = parseFingerspotFia(rawText)
        if (!parsedFia.success) {
          setUploadErrors([parsedFia.error || 'Format file .fia tidak valid atau kosong.'])
          return
        }
        normalized = parsedFia.logs
        setUploadFormatType('fia')
      } else {
        const data = await file.arrayBuffer()
        const wb = XLSX.read(data, { type: 'array', cellDates: false, raw: false, dateNF: 'yyyy-mm-dd hh:mm:ss' })
        const firstSheetName = wb.SheetNames[0]
        const ws = wb.Sheets[firstSheetName]
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false })

        if (rows.length === 0) {
          setUploadErrors(['File Excel/CSV tidak memiliki baris data atau kosong.'])
          return
        }

        const sample = rows[0]
        const hasInOrOut = Object.keys(sample).some((k) =>
          /jam\s*masuk|jam\s*pulang|check\s*in|check\s*out|masuk|pulang/i.test(k)
        )
        setUploadFormatType(hasInOrOut ? 'daily_summary' : 'raw_log')
        normalized = normalizeFingerspotRows(rows)
      }

      setUploadNormalizedLogs(normalized)

      if (normalized.length === 0) {
        setUploadErrors([
          'Format kolom tidak dikenali. Pastikan file .fia / Excel / CSV memiliki kolom PIN / NIK dan Waktu scan.',
        ])
        return
      }

      // Default pilih SN mesin Gudang yang sudah didaftarkan (prioritas aktif, fallback ke semua mesin terdaftar)
      const activeRegisteredKeys = new Set()
      const allRegisteredKeys = new Set()
      devicesList.forEach((d) => {
        const keys = [d.cloudId, d.deviceSn].map((v) => String(v || '').trim().toUpperCase()).filter(Boolean)
        keys.forEach((k) => {
          allRegisteredKeys.add(k)
          if (d.isActive) activeRegisteredKeys.add(k)
        })
      })

      const fileSns = Array.from(
        new Set(normalized.map((l) => String(l.sn || l.device_sn || '').trim()).filter(Boolean))
      )
      const matchedActiveSns = fileSns.filter((sn) => activeRegisteredKeys.has(sn.toUpperCase()))
      const matchedRegisteredSns =
        matchedActiveSns.length > 0
          ? matchedActiveSns
          : fileSns.filter((sn) => allRegisteredKeys.has(sn.toUpperCase()))
      const initialSelectedSns = matchedRegisteredSns.length > 0 ? matchedRegisteredSns : fileSns

      setUploadSelectedSns(initialSelectedSns)
      await refreshMergePreview(normalized, initialSelectedSns, {}, file.name)
    } catch (err) {
      console.error('Error reading upload file:', err)
      setUploadErrors([`Gagal membaca file: ${err.message}`])
    }
  }

  const handleToggleUploadSn = async (sn) => {
    const current = Array.isArray(uploadSelectedSns) ? uploadSelectedSns : []
    const exists = current.some((s) => s.toUpperCase() === sn.toUpperCase())
    const next = exists ? current.filter((s) => s.toUpperCase() !== sn.toUpperCase()) : [...current, sn]
    setUploadSelectedSns(next)
    await refreshMergePreview(uploadNormalizedLogs, next, uploadPinMappings, uploadFile?.name)
  }

  const handleSelectSnPreset = async (preset) => {
    if (!uploadMergePreview?.deviceSummary) return
    const withData = uploadMergePreview.deviceSummary.filter((d) => d.totalScans > 0)
    const next =
      preset === 'registered'
        ? withData.filter((d) => d.isRegistered).map((d) => d.sn)
        : withData.map((d) => d.sn)
    setUploadSelectedSns(next)
    await refreshMergePreview(uploadNormalizedLogs, next, uploadPinMappings, uploadFile?.name)
  }

  const handleUpdatePinMapping = async (pin, empId) => {
    const nextMappings = { ...uploadPinMappings }
    if (!empId) {
      delete nextMappings[pin]
    } else {
      nextMappings[pin] = Number(empId)
    }
    setUploadPinMappings(nextMappings)
    await refreshMergePreview(uploadNormalizedLogs, uploadSelectedSns, nextMappings, uploadFile?.name)
  }

  const handleExecuteUploadFingerspot = async () => {
    if (!uploadNormalizedLogs || uploadNormalizedLogs.length === 0) {
      alert('Tidak ada log scan valid untuk diproses.')
      return
    }
    if (!uploadSelectedSns || uploadSelectedSns.length === 0) {
      alert('Pilih minimal satu mesin / SN untuk di-merge ke absensi.')
      return
    }

    try {
      setUploadProcessing(true)
      const res = await fetch('/api/attendance/fingerspot/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'commit',
          logs: uploadNormalizedLogs,
          selectedSns: uploadSelectedSns,
          pinMappings: uploadPinMappings,
          savePinMappings: uploadSavePinMappings,
          fileName: uploadFile?.name || 'export_fingerspot.fia',
        }),
      })

      const data = await res.json()
      if (data.success) {
        setUploadResult({
          type: 'success',
          text: `✅ ${data.message}`,
          details: data,
        })
        setActionMsg({
          type: 'success',
          text: `✅ Berhasil merge ${data.savedCount} presensi (${data.createdCount} baru, ${data.mergedUpdatedCount} digabung) dari "${uploadFile?.name}".`,
        })
        setIsFilterApplied(true)
        setSelectedSource('fingerspot')
        await refreshMergePreview(uploadNormalizedLogs, uploadSelectedSns, uploadPinMappings, uploadFile?.name)
        fetchFilteredRecords(dateFrom, dateTo)
      } else {
        setUploadResult({
          type: 'error',
          text: `❌ ${data.error || 'Gagal memproses file Fingerspot'}`,
        })
      }
    } catch (err) {
      setUploadResult({
        type: 'error',
        text: `❌ Terjadi kesalahan jaringan saat upload: ${err.message}`,
      })
    } finally {
      setUploadProcessing(false)
    }
  }

  const [actionMsg, setActionMsg] = useState(null)

  // Fungsi Kalkulasi Otomatis Presensi Real-Time saat HR Edit Jam Masuk
  const handleRecalculateEdit = async (timeVal, dateVal, empIdVal) => {
    if (!timeVal) return
    try {
      setCalculatingEdit(true)
      const res = await fetch('/api/attendance/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empId: empIdVal || editingRecord?.empId,
          date: dateVal || editingRecord?.date,
          clockInTime: timeVal,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setCalcEditPreview(data)
          setEditForm((prev) => {
            let noteVal = prev.note || ''
            if (data.isHalfDayCut) {
              noteVal = 'Terlambat >20 menit (Potong Setengah Hari)'
            } else if (data.penaltyLabel && data.penaltyLabel !== '-' && data.penaltyLabel !== 'Tepat Waktu') {
              noteVal = data.penaltyLabel
            } else if (data.status === 'Present') {
              if (noteVal.includes('Setengah Hari') || noteVal.includes('Menit') || noteVal.includes('Terlambat')) {
                noteVal = ''
              }
            }
            return {
              ...prev,
              checkIn: timeVal,
              status: data.status,
              lateMinutes: data.lateMinutes,
              penaltyAmount: data.penaltyAmount,
              note: noteVal,
            }
          })
        }
      }
    } catch (err) {
      console.error('Failed to recalculate attendance:', err)
    } finally {
      setCalculatingEdit(false)
    }
  }

  // Fungsi Kalkulasi Otomatis Presensi Real-Time saat Tambah Presensi Manual
  const handleRecalculateAdd = async (empIdVal, timeVal, dateVal) => {
    if (!empIdVal || !timeVal) return
    try {
      const res = await fetch('/api/attendance/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empId: empIdVal,
          date: dateVal || todayStr(),
          clockInTime: timeVal,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setCalcAddPreview(data)
          setAddForm((prev) => {
            let noteVal = prev.note || ''
            if (data.isHalfDayCut) {
              noteVal = 'Terlambat >20 menit (Potong Setengah Hari)'
            } else if (data.penaltyLabel && data.penaltyLabel !== '-' && data.penaltyLabel !== 'Tepat Waktu') {
              noteVal = data.penaltyLabel
            } else if (data.status === 'Present') {
              if (noteVal.includes('Setengah Hari') || noteVal.includes('Menit') || noteVal.includes('Terlambat')) {
                noteVal = ''
              }
            }
            return {
              ...prev,
              status: data.status,
              penaltyAmount: data.penaltyAmount,
              note: noteVal,
            }
          })
        }
      }
    } catch (err) {
      console.error('Failed to recalculate manual add:', err)
    }
  }

  // Fetch presensi terfilter dari DB secara on-demand
  const fetchFilteredRecords = async (from = dateFrom, to = dateTo) => {
    try {
      setLoading(true)
      setIsFilterApplied(true)
      const params = new URLSearchParams()
      if (from) params.set('startDate', from)
      if (to) params.set('endDate', to)
      params.set('limit', '5000')

      const res = await fetch(`/api/attendance?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data)) {
          setDbRecords(data)
        }
      }
    } catch (err) {
      console.error('Failed to fetch attendance records:', err)
    } finally {
      setLoading(false)
    }
  }

  // Handle Preset Tanggal: langsung memuat dan memunculkan data seketika
  const handleSelectPreset = (mode) => {
    setDateFilterMode(mode)
    const today = todayStr()
    const d = new Date()
    let from = ''
    let to = ''

    if (mode === 'cutoff') {
      const co = calculateCutoffRange()
      from = co.dateFrom
      to = co.dateTo
    } else if (mode === 'month') {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const lastDay = new Date(year, d.getMonth() + 1, 0).getDate()
      from = `${year}-${month}-01`
      to = `${year}-${month}-${String(lastDay).padStart(2, '0')}`
    } else if (mode === 'today') {
      from = today
      to = today
    } else if (mode === 'yesterday') {
      const y = new Date()
      y.setDate(y.getDate() - 1)
      const yStr = y.toISOString().split('T')[0]
      from = yStr
      to = yStr
    } else if (mode === '7days') {
      const p = new Date()
      p.setDate(p.getDate() - 7)
      from = p.toISOString().split('T')[0]
      to = today
    } else if (mode === '30days') {
      const p = new Date()
      p.setDate(p.getDate() - 30)
      from = p.toISOString().split('T')[0]
      to = today
    } else if (mode === 'all') {
      from = ''
      to = ''
    }

    setDateFrom(from)
    setDateTo(to)
    fetchFilteredRecords(from, to)
  }

  // Reset / Bersihkan Filter: mengembalikan tampilan ke default kosong
  const handleResetFilter = () => {
    setIsFilterApplied(false)
    setDateFilterMode(null)
    setDateFrom('')
    setDateTo('')
    setSelectedLocation('all')
    setSelectedDept('all')
    setSelectedStatus('all')
    setSelectedSource('all')
    setSearch('')
    setDbRecords([])
  }

  // Gabungkan dbRecords dan records dari attendanceStore (deduplikasi berdasarkan id atau empId_date)
  const combinedRecords = useMemo(() => {
    const map = new Map()

    // 1. Prioritaskan dbRecords
    for (const r of dbRecords) {
      const key = `${r.empId}_${r.date}`
      map.set(key, {
        id: r.id,
        empId: r.empId,
        date: r.date,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        status: r.status || 'Present',
        lateMinutes: r.lateMinutes || 0,
        penaltyAmount: r.penaltyAmount || 0,
        note: r.note || '',
        employeeName: r.employee?.name,
        employeeDept: r.employee?.dept,
        employeeLocation: r.employee?.location,
        checkInLat: r.checkInLat,
        checkInLng: r.checkInLng,
        checkInDistance: r.checkInDistance,
        checkInLocation: r.checkInLocation,
        checkOutLat: r.checkOutLat,
        checkOutLng: r.checkOutLng,
        checkOutDistance: r.checkOutDistance,
        checkOutLocation: r.checkOutLocation,
        isWithinRadius: r.isWithinRadius,
        accuracyMeters: r.accuracyMeters,
        isMockGps: r.isMockGps,
        mockGpsReason: r.mockGpsReason,
      })
    }

    // 2. Lengkapi dari attendanceStore
    for (const r of records) {
      const key = `${r.userId || r.empId}_${r.date}`
      if (!map.has(key)) {
        map.set(key, {
          id: r.id,
          empId: r.userId || r.empId,
          date: r.date,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          status: r.status || 'Present',
          lateMinutes: r.lateMinutes || 0,
          penaltyAmount: r.penaltyAmount || 0,
          note: r.note || '',
          employeeName: r.name,
          checkInLat: r.checkInLat,
          checkInLng: r.checkInLng,
          checkInDistance: r.checkInDistance,
          checkInLocation: r.checkInLocation,
          checkOutLat: r.checkOutLat,
          checkOutLng: r.checkOutLng,
          checkOutDistance: r.checkOutDistance,
          checkOutLocation: r.checkOutLocation,
          isWithinRadius: r.isWithinRadius,
          accuracyMeters: r.accuracyMeters,
          isMockGps: r.isMockGps,
          mockGpsReason: r.mockGpsReason,
        })
      }
    }

    // Sambungkan data lengkap dari employeeStore
    const result = Array.from(map.values()).map((rec) => {
      const emp = employees.find((e) => e.id === Number(rec.empId))
      const locRaw = emp?.workLocationCode || emp?.location || rec.employeeLocation || 'HO'
      const locCode = resolveLocationCode(locRaw, emp?.dept || rec.employeeDept)
      return {
        ...rec,
        employeeName: emp?.name || rec.employeeName || `Employee #${rec.empId}`,
        nik: emp?.nik || `EMP${rec.empId}`,
        dept: emp?.dept || rec.employeeDept || 'General',
        locationCode: locCode,
        locationLabel: LOCATION_LABELS[locCode] || locRaw,
        photo: emp?.photo || null,
      }
    })

    return result.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  }, [dbRecords, records, employees])

  // Filter Logika Data Harian (filteredRecords)
  const filteredRecords = useMemo(() => {
    if (!isFilterApplied) return []

    return combinedRecords.filter((rec) => {
      // 1. Date Range Filter
      if (dateFrom && rec.date < dateFrom) return false
      if (dateTo && rec.date > dateTo) return false

      // 2. Location Filter
      if (selectedLocation !== 'all' && rec.locationCode !== selectedLocation) return false

      // 3. Dept Filter
      if (selectedDept !== 'all' && rec.dept !== selectedDept) return false

      // 4. Status Filter
      if (selectedStatus !== 'all' && rec.status !== selectedStatus) return false

      // 5. Source Filter
      if (selectedSource !== 'all') {
        const src = getRecordSource(rec)
        if (src !== selectedSource) return false
      }

      // 6. Search Filter
      if (search) {
        const q = search.toLowerCase()
        const matchName = rec.employeeName?.toLowerCase().includes(q)
        const matchNik = rec.nik?.toLowerCase().includes(q)
        if (!matchName && !matchNik) return false
      }

      return true
    })
  }, [combinedRecords, isFilterApplied, dateFrom, dateTo, selectedLocation, selectedDept, selectedStatus, selectedSource, search])

  // Agregasi Ringkasan Per Karyawan (employeeSummaries)
  const employeeSummaries = useMemo(() => {
    if (!isFilterApplied) return []

    const map = new Map()

    // 1. Daftarkan seluruh karyawan aktif
    employees.forEach((emp) => {
      const locRaw = emp.workLocationCode || emp.location || 'HO'
      const locCode = resolveLocationCode(locRaw, emp.dept)

      if (selectedLocation !== 'all' && locCode !== selectedLocation) return
      if (selectedDept !== 'all' && emp.dept !== selectedDept) return
      if (search) {
        const q = search.toLowerCase()
        const matchName = emp.name?.toLowerCase().includes(q)
        const matchNik = emp.nik?.toLowerCase().includes(q)
        if (!matchName && !matchNik) return
      }

      map.set(emp.id, {
        empId: emp.id,
        employeeName: emp.name,
        nik: emp.nik || `EMP${emp.id}`,
        dept: emp.dept || 'General',
        locationCode: locCode,
        locationLabel: LOCATION_LABELS[locCode] || locRaw,
        photo: emp.photo || null,
        presentDays: 0,
        lateDays: 0,
        totalLateMinutes: 0,
        totalPenalty: 0,
        halfDayCuts: 0,
        leaveDays: 0,
        absentDays: 0,
        totalRecords: 0,
        records: [],
      })
    })

    // 2. Akumulasikan data presensi sesuai rentang tanggal
    combinedRecords.forEach((rec) => {
      if (dateFrom && rec.date < dateFrom) return
      if (dateTo && rec.date > dateTo) return

      if (selectedSource !== 'all') {
        const src = getRecordSource(rec)
        if (src !== selectedSource) return
      }

      let summary = map.get(Number(rec.empId))
      if (!summary) {
        const locCode = rec.locationCode || 'ho'
        if (selectedLocation !== 'all' && locCode !== selectedLocation) return
        if (selectedDept !== 'all' && rec.dept !== selectedDept) return
        if (search) {
          const q = search.toLowerCase()
          const matchName = rec.employeeName?.toLowerCase().includes(q)
          const matchNik = rec.nik?.toLowerCase().includes(q)
          if (!matchName && !matchNik) return
        }

        summary = {
          empId: rec.empId,
          employeeName: rec.employeeName,
          nik: rec.nik || `EMP${rec.empId}`,
          dept: rec.dept || 'General',
          locationCode: locCode,
          locationLabel: LOCATION_LABELS[locCode] || locCode,
          photo: rec.photo || null,
          presentDays: 0,
          lateDays: 0,
          totalLateMinutes: 0,
          totalPenalty: 0,
          halfDayCuts: 0,
          leaveDays: 0,
          absentDays: 0,
          totalRecords: 0,
          records: [],
        }
        map.set(Number(rec.empId), summary)
      }

      summary.records.push(rec)
      summary.totalRecords++

      if (rec.status === 'Present') {
        summary.presentDays++
      } else if (rec.status === 'Late') {
        summary.lateDays++
        summary.totalLateMinutes += Number(rec.lateMinutes) || 0
        summary.totalPenalty += Number(rec.penaltyAmount) || 0
        if (rec.note && rec.note.includes('Setengah Hari')) {
          summary.halfDayCuts++
        }
      } else if (rec.status === 'Leave') {
        summary.leaveDays++
      } else if (rec.status === 'Absent') {
        summary.absentDays++
      }
    })

    // 3. Kalkulasi Reward & Filter Status
    let list = Array.from(map.values()).map((s) => {
      s.records.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      const isRewardEligible = s.presentDays > 0 && s.lateDays === 0 && s.absentDays === 0 && s.halfDayCuts === 0
      return {
        ...s,
        isRewardEligible,
        rewardAmount: isRewardEligible ? 200000 : 0,
      }
    })

    if (selectedStatus === 'Late') {
      list = list.filter((s) => s.lateDays > 0)
    } else if (selectedStatus === 'Present') {
      list = list.filter((s) => s.presentDays > 0 && s.lateDays === 0)
    } else if (selectedStatus === 'Absent') {
      list = list.filter((s) => s.absentDays > 0)
    } else if (selectedStatus === 'Leave') {
      list = list.filter((s) => s.leaveDays > 0)
    }

    return list.sort((a, b) => a.employeeName.localeCompare(b.employeeName))
  }, [combinedRecords, employees, isFilterApplied, dateFrom, dateTo, selectedLocation, selectedDept, selectedStatus, selectedSource, search])

  // Metrik Stat Cards
  const summary = useMemo(() => {
    if (!isFilterApplied) {
      return {
        total: 0,
        present: 0,
        late: 0,
        absent: 0,
        leave: 0,
        totalPenalty: 0,
        eligibleRewardCount: 0,
      }
    }

    let present = 0
    let late = 0
    let absent = 0
    let leave = 0
    let totalPenalty = 0

    filteredRecords.forEach((r) => {
      if (r.status === 'Present') present++
      else if (r.status === 'Late') late++
      else if (r.status === 'Absent') absent++
      else if (r.status === 'Leave') leave++

      if (r.penaltyAmount) {
        totalPenalty += Number(r.penaltyAmount) || 0
      }
    })

    const eligibleRewardCount = employeeSummaries.filter((e) => e.isRewardEligible).length

    return {
      total: filteredRecords.length,
      present,
      late,
      absent,
      leave,
      totalPenalty,
      eligibleRewardCount,
    }
  }, [filteredRecords, employeeSummaries, isFilterApplied])

  // ── Pagination Computations ───────────────────────────────────────────
  // Tab 1: Ringkasan Per Karyawan
  const summaryTotalPages = useMemo(() => {
    return Math.ceil(employeeSummaries.length / summaryPageSize) || 1
  }, [employeeSummaries.length, summaryPageSize])

  const pagedSummaries = useMemo(() => {
    const start = (summaryPage - 1) * summaryPageSize
    return employeeSummaries.slice(start, start + summaryPageSize)
  }, [employeeSummaries, summaryPage, summaryPageSize])

  // Tab 2: Log Presensi Harian
  const dailyTotalPages = useMemo(() => {
    return Math.ceil(filteredRecords.length / dailyPageSize) || 1
  }, [filteredRecords.length, dailyPageSize])

  const pagedDailyRecords = useMemo(() => {
    const start = (dailyPage - 1) * dailyPageSize
    return filteredRecords.slice(start, start + dailyPageSize)
  }, [filteredRecords, dailyPage, dailyPageSize])

  // Modal Drill-down Karyawan
  const modalRecords = selectedEmpDetail?.records || []
  const modalTotalPages = useMemo(() => {
    return Math.ceil(modalRecords.length / modalPageSize) || 1
  }, [modalRecords.length, modalPageSize])

  const pagedModalRecords = useMemo(() => {
    const start = (modalPage - 1) * modalPageSize
    return modalRecords.slice(start, start + modalPageSize)
  }, [modalRecords, modalPage, modalPageSize])

  // ── Data & Memo Khusus Tab Fingerspot ────────────────────────────────────
  const fingerspotRecords = useMemo(() => {
    return combinedRecords.filter((rec) => {
      const isFspot = getRecordSource(rec) === 'fingerspot'
      if (!isFspot) return false

      if (dateFrom && rec.date < dateFrom) return false
      if (dateTo && rec.date > dateTo) return false
      if (selectedLocation !== 'all' && rec.locationCode !== selectedLocation) return false
      if (selectedDept !== 'all' && rec.dept !== selectedDept) return false
      if (selectedStatus !== 'all' && rec.status !== selectedStatus) return false
      if (search) {
        const q = search.toLowerCase()
        const matchName = rec.employeeName?.toLowerCase().includes(q)
        const matchNik = rec.nik?.toLowerCase().includes(q)
        if (!matchName && !matchNik) return false
      }
      return true
    })
  }, [combinedRecords, dateFrom, dateTo, selectedLocation, selectedDept, selectedStatus, search])

  const allFingerspotCount = useMemo(() => {
    return combinedRecords.filter((rec) => getRecordSource(rec) === 'fingerspot').length
  }, [combinedRecords])

  const fingerspotTotalPages = useMemo(() => {
    return Math.ceil(fingerspotRecords.length / fingerspotPageSize) || 1
  }, [fingerspotRecords.length, fingerspotPageSize])

  const pagedFingerspotRecords = useMemo(() => {
    const start = (fingerspotPage - 1) * fingerspotPageSize
    return fingerspotRecords.slice(start, start + fingerspotPageSize)
  }, [fingerspotRecords, fingerspotPage, fingerspotPageSize])

  const fingerspotTotalPenalty = useMemo(() => {
    return fingerspotRecords.reduce((acc, r) => acc + (Number(r.penaltyAmount) || 0), 0)
  }, [fingerspotRecords])

  const handleViewFingerspotShortcut = () => {
    setActiveTab('fingerspot')
    setIsFilterApplied(true)
    setSelectedSource('fingerspot')
    if (dbRecords.length === 0) {
      const today = todayStr()
      setDateFrom('2026-11-16')
      setDateTo(today)
      fetchFilteredRecords('2026-11-16', today)
    }
  }

  const handleExportFingerspotExcel = () => {
    const headers = [
      'ID Karyawan',
      'NIK',
      'Nama Karyawan',
      'Departemen',
      'Lokasi Kerja',
      'Tanggal Presensi',
      'Jam Masuk',
      'Mesin Masuk',
      'Jam Pulang',
      'Mesin Pulang',
      'Status',
      'Keterlambatan (Menit)',
      'Denda (Rp)',
      'Catatan / Log Mesin',
    ]
    const rows = fingerspotRecords.map((r) => [
      r.empId,
      r.nik,
      r.employeeName,
      r.dept,
      r.locationLabel,
      r.date,
      r.checkIn || '-',
      r.checkInLocation || 'Mesin Fingerspot',
      r.checkOut || '-',
      r.checkOutLocation || 'Mesin Fingerspot',
      r.status,
      r.lateMinutes || 0,
      r.penaltyAmount || 0,
      r.note || '-',
    ])
    const filename = `Data_Presensi_Fingerspot_${dateFrom || 'all'}_sd_${dateTo || 'all'}_${new Date().toISOString().slice(0, 10)}`
    exportCsv(filename, headers, rows)
  }

  // Export CSV
  const handleExportCsv = () => {
    const periodLabel = dateFrom && dateTo ? `${dateFrom}_sd_${dateTo}` : dateFilterMode

    if (activeTab === 'summary') {
      const headers = [
        'NIK',
        'Nama Karyawan',
        'Departemen',
        'Lokasi Kerja',
        'Hari Hadir',
        'Hari Telat',
        'Total Menit Telat',
        'Denda Telat (Rp)',
        'Potong 0.5 Hari',
        'Cuti / Sakit',
        'Alpha',
        'Reward Disiplin (Rp)',
        'Status Reward',
      ]
      const rows = employeeSummaries.map((s) => [
        s.nik,
        s.employeeName,
        s.dept,
        s.locationLabel,
        s.presentDays,
        s.lateDays,
        s.totalLateMinutes,
        s.totalPenalty,
        s.halfDayCuts,
        s.leaveDays,
        s.absentDays,
        s.rewardAmount,
        s.isRewardEligible ? 'Eligible (Rp 200.000)' : 'Gugur',
      ])
      const filename = `Rekap_Presensi_Karyawan_${periodLabel}_${new Date().toISOString().slice(0, 10)}`
      exportCsv(filename, headers, rows)
    } else {
      const headers = [
        'NIK',
        'Nama Karyawan',
        'Departemen',
        'Lokasi Kerja',
        'Sumber Presensi',
        'Tanggal',
        'Check In',
        'Check Out',
        'Status',
        'Terlambat (Menit)',
        'Denda Keterlambatan (Rp)',
        'Lokasi Target Presensi',
        'Jarak Check-In (Meter)',
        'Status Geofencing',
        'Mock/Fake GPS',
        'Catatan / Alasan',
      ]
      const rows = filteredRecords.map((r) => {
        const src = getRecordSource(r)
        const srcLabel = src === 'fingerspot' ? 'Mesin Fingerspot' : src === 'mobile' ? 'Mobile GPS' : 'Manual'
        return [
          r.nik,
          r.employeeName,
          r.dept,
          r.locationLabel,
          srcLabel,
          r.date,
          r.checkIn || '-',
          r.checkOut || '-',
          r.status,
          r.lateMinutes || 0,
          r.penaltyAmount || 0,
          r.checkInLocation || '-',
          r.checkInDistance != null ? Math.round(r.checkInDistance) : '-',
          r.isWithinRadius === true ? 'Dalam Radius (<=300m)' : r.isWithinRadius === false ? 'Luar Radius (>300m)' : '-',
          r.isMockGps ? `Ya (${r.mockGpsReason || 'Detected'})` : 'Tidak',
          r.note || '-',
        ]
      })
      const filename = `Log_Presensi_Harian_${periodLabel}_${new Date().toISOString().slice(0, 10)}`
      exportCsv(filename, headers, rows)
    }
  }

  // Individual CSV Export
  const handleExportIndividualCsv = (empSummary) => {
    if (!empSummary) return
    const headers = [
      'NIK',
      'Nama Karyawan',
      'Departemen',
      'Lokasi Kerja',
      'Tanggal',
      'Hari',
      'Check In',
      'Check Out',
      'Status',
      'Terlambat (Menit)',
      'Denda Keterlambatan (Rp)',
      'Lokasi Target Presensi',
      'Jarak Check-In (Meter)',
      'Status Geofencing',
      'Mock/Fake GPS',
      'Catatan / Keterangan',
    ]

    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
    const rows = empSummary.records.map((r) => {
      const d = r.date ? new Date(r.date) : null
      const dayName = d && !isNaN(d.getDay()) ? dayNames[d.getDay()] : '-'
      return [
        empSummary.nik,
        empSummary.employeeName,
        empSummary.dept,
        empSummary.locationLabel,
        r.date,
        dayName,
        r.checkIn || '-',
        r.checkOut || '-',
        r.status,
        r.lateMinutes || 0,
        r.penaltyAmount || 0,
        r.checkInLocation || '-',
        r.checkInDistance != null ? Math.round(r.checkInDistance) : '-',
        r.isWithinRadius === true ? 'Dalam Radius (<=300m)' : r.isWithinRadius === false ? 'Luar Radius (>300m)' : '-',
        r.isMockGps ? `Ya (${r.mockGpsReason || 'Detected'})` : 'Tidak',
        r.note || '-',
      ]
    })

    const periodLabel = dateFrom && dateTo ? `${dateFrom}_sd_${dateTo}` : 'all'
    const safeName = (empSummary.employeeName || 'karyawan').replace(/[^a-zA-Z0-9]/g, '_')
    const filename = `Presensi_${safeName}_${periodLabel}`
    exportCsv(filename, headers, rows)
  }

  // Open Edit Modal
  const handleEditClick = (rec) => {
    setEditingRecord(rec)
    setCalcEditPreview(null)
    setEditForm({
      checkIn: rec.checkIn || '',
      checkOut: rec.checkOut || '',
      status: rec.status || 'Present',
      penaltyAmount: rec.penaltyAmount || 0,
      lateMinutes: rec.lateMinutes || 0,
      note: rec.note || '',
    })
    setEditModalOpen(true)
    if (rec.checkIn) {
      handleRecalculateEdit(rec.checkIn, rec.date, rec.empId)
    }
  }

  // Save Edit Presensi
  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingRecord) return

    try {
      const payload = {
        checkIn: editForm.checkIn || null,
        checkOut: editForm.checkOut || null,
        status: editForm.status,
        penaltyAmount: Number(editForm.penaltyAmount) || 0,
        lateMinutes: Number(editForm.lateMinutes) || 0,
        note: editForm.note || null,
      }

      const res = await fetch(`/api/attendance/${editingRecord.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        updateRecord(editingRecord.id, payload)
        setActionMsg({ type: 'success', text: `Presensi ${editingRecord.employeeName} (${editingRecord.date}) berhasil diperbarui.` })
        fetchFilteredRecords(dateFrom, dateTo)
        setEditModalOpen(false)

        // Perbarui data modal drill-down jika sedang dibuka
        if (selectedEmpDetail) {
          setSelectedEmpDetail((prev) => {
            if (!prev) return null
            const updatedRecords = prev.records.map((r) =>
              r.id === editingRecord.id ? { ...r, ...payload } : r
            )
            let presentDays = 0, lateDays = 0, totalLateMinutes = 0, totalPenalty = 0, halfDayCuts = 0
            updatedRecords.forEach((r) => {
              if (r.status === 'Present') presentDays++
              else if (r.status === 'Late') {
                lateDays++
                totalLateMinutes += Number(r.lateMinutes) || 0
                totalPenalty += Number(r.penaltyAmount) || 0
                if (r.note && r.note.includes('Setengah Hari')) halfDayCuts++
              }
            })
            const isRewardEligible = presentDays > 0 && lateDays === 0 && halfDayCuts === 0
            return {
              ...prev,
              records: updatedRecords,
              presentDays,
              lateDays,
              totalLateMinutes,
              totalPenalty,
              halfDayCuts,
              isRewardEligible,
              rewardAmount: isRewardEligible ? 200000 : 0,
            }
          })
        }
      } else {
        setActionMsg({ type: 'error', text: 'Gagal memperbarui presensi di server.' })
      }
    } catch (err) {
      console.error(err)
      setActionMsg({ type: 'error', text: 'Terjadi kendala jaringan saat menyimpan koreksi.' })
    }
  }

  // Delete Record
  const handleDeleteRecord = async (rec) => {
    if (!confirm(`Hapus data presensi ${rec.employeeName} pada tanggal ${rec.date}?`)) return

    try {
      const res = await fetch(`/api/attendance/${rec.id}`, { method: 'DELETE' })
      if (res.ok || res.status === 204) {
        setActionMsg({ type: 'success', text: `Data presensi berhasil dihapus.` })
        fetchFilteredRecords(dateFrom, dateTo)
        if (selectedEmpDetail) {
          setSelectedEmpDetail((prev) => {
            if (!prev) return null
            const updatedRecords = prev.records.filter((r) => r.id !== rec.id)
            return {
              ...prev,
              records: updatedRecords,
            }
          })
        }
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Gagal menghapus presensi.' })
    }
  }

  // Handle Tambah Presensi Manual
  const handleSaveAdd = async (e) => {
    e.preventDefault()
    if (!addForm.empId) {
      alert('Pilih karyawan terlebih dahulu.')
      return
    }

    try {
      const payload = {
        empId: Number(addForm.empId),
        date: addForm.date,
        checkIn: addForm.checkIn || null,
        checkOut: addForm.checkOut || null,
        status: addForm.status,
        penaltyAmount: Number(addForm.penaltyAmount) || 0,
        note: addForm.note || null,
      }

      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        addRecord(payload)
        setActionMsg({ type: 'success', text: 'Presensi manual berhasil dicatat.' })
        fetchFilteredRecords(dateFrom, dateTo)
        setAddModalOpen(false)
        setCalcAddPreview(null)
        setAddForm({
          empId: '',
          date: todayStr(),
          checkIn: '09:00',
          checkOut: '18:00',
          status: 'Present',
          penaltyAmount: 0,
          note: '',
        })
      } else {
        setActionMsg({ type: 'error', text: 'Gagal mencatat presensi di database.' })
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Terjadi kesalahan sistem saat menyimpan.' })
    }
  }

  // List unique departments (14 departemen resmi)
  const allDepts = useMemo(() => {
    const set = new Set(OFFICIAL_DEPARTMENTS)
    employees.forEach((e) => {
      if (e.dept && !e.dept.startsWith('AG -') && !e.dept.startsWith('AM -') && !e.dept.startsWith('BP -')) {
        set.add(e.dept)
      }
    })
    if (Array.isArray(departments)) {
      departments.forEach((d) => {
        if (d.name && !d.name.startsWith('AG -') && !d.name.startsWith('AM -') && !d.name.startsWith('BP -')) {
          set.add(d.name)
        }
      })
    }
    return Array.from(set).sort()
  }, [employees, departments])

  return (
    <div className="pb-12">
      <PageHeader
        icon="🕒"
        title={t('Attendance Management', 'Attendance Management')}
        subtitle={t(
          'Kelola dan pantau seluruh data presensi, rekap periode cut-off, keterlambatan, serta denda karyawan se-perusahaan.',
          'Manage and monitor employee attendance, cutoff summaries, late penalties, and clock corrections company-wide.'
        )}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/sysadmin/settings/work-location"
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-sm"
              title="Buka pengaturan aturan jam kerja, toleransi, dan denda keterlambatan"
            >
              <Icon e="⚙️" size={14} />
              <span>Aturan Jam Kerja</span>
            </Link>
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition shadow-sm"
              title={`Unduh ${activeTab === 'summary' ? 'Ringkasan Karyawan' : 'Log Harian'} ke file CSV`}
            >
              <Icon e="📥" size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSyncModalOpen(true)
                setSyncResultMsg(null)
              }}
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition shadow-sm cursor-pointer"
              title="Tarik data presensi mesin Fingerspot Gudang via API Cloud"
            >
              <Icon e="⚡" size={14} />
              <span>Sync Fingerspot (Gudang)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadModalOpen(true)
                setUploadFile(null)
                setUploadNormalizedLogs([])
                setUploadSelectedSns(null)
                setUploadMergePreview(null)
                setUploadPinMappings({})
                setUploadResult(null)
                setUploadErrors([])
                loadRegisteredGudangDevices()
              }}
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition shadow-sm cursor-pointer"
              title="Unggah file export Fingerspot (.fia, Excel, atau CSV) dan lihat summary sebelum merge"
            >
              <Icon e="📤" size={14} />
              <span>Upload .fia / Excel</span>
            </button>
            <button
              type="button"
              onClick={handleViewFingerspotShortcut}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition shadow-sm cursor-pointer ${
                activeTab === 'fingerspot'
                  ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
              title="Buka langsung daftar hasil import & sinkronisasi mesin Fingerspot"
            >
              <Icon e="📟" size={14} />
              <span>Hasil Fingerspot {allFingerspotCount > 0 ? `(${allFingerspotCount})` : ''}</span>
            </button>
            <button
              onClick={() => setAddModalOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg text-white shadow-sm transition"
              style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
            >
              <Icon e="➕" size={14} />
              <span>Tambah Presensi</span>
            </button>
          </div>
        }
      />

      {/* Alert Notifikasi */}
      {actionMsg && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between ${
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

      {/* Ringkasan Metrik (Stat Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <StatCard title="Total Tercatat" value={isFilterApplied ? summary.total : '—'} icon="📋" tone="brand" />
        <StatCard title="Hadir Tepat" value={isFilterApplied ? summary.present : '—'} icon="✅" tone="green" />
        <StatCard title="Terlambat" value={isFilterApplied ? summary.late : '—'} icon="⏰" tone="orange" />
        <StatCard title="Alpha / Absen" value={isFilterApplied ? summary.absent : '—'} icon="🚫" tone="red" />
        <StatCard title="Cuti / Izin" value={isFilterApplied ? summary.leave : '—'} icon="🏖️" tone="blue" />
        <StatCard
          title="Total Denda"
          value={isFilterApplied ? `Rp ${summary.totalPenalty.toLocaleString('id-ID')}` : '—'}
          icon="💰"
          tone="purple"
        />
      </div>

      {/* Filter Panel */}
      <div className="bg-white rounded-xl border border-gray-200/80 p-4 mb-6 shadow-sm">
        {/* Preset Periode & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-gray-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-gray-500 mr-1.5">Periode:</span>
            {[
              { id: 'cutoff', label: '⚡ Cut-Off (26-25)' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'today', label: 'Hari Ini' },
              { id: 'yesterday', label: 'Kemarin' },
              { id: '7days', label: '7 Hari' },
              { id: '30days', label: '30 Hari' },
              { id: 'all', label: 'Semua' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => handleSelectPreset(p.id)}
                className={`px-2.5 py-1 text-xs rounded-md transition font-medium ${
                  dateFilterMode === p.id && isFilterApplied
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {p.label}
              </button>
            ))}

            {isFilterApplied && (
              <button
                onClick={handleResetFilter}
                className="ml-2 px-2.5 py-1 text-xs rounded-md transition font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1"
                title="Bersihkan filter dan kembalikan ke default kosong"
              >
                <Icon e="🔄" size={12} />
                <span>Bersihkan</span>
              </button>
            )}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <input
              type="text"
              placeholder="Cari NIK atau Nama..."
              value={search}
              onChange={(e) => {
                const val = e.target.value
                setSearch(val)
                if (val && !isFilterApplied) {
                  const co = calculateCutoffRange()
                  setDateFilterMode('cutoff')
                  setDateFrom(co.dateFrom)
                  setDateTo(co.dateTo)
                  fetchFilteredRecords(co.dateFrom, co.dateTo)
                }
              }}
              className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg pl-8 pr-3 py-1.5 text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-teal-600 transition"
            />
            <span className="absolute left-2.5 top-2 text-gray-400 text-xs">🔍</span>
          </div>
        </div>

        {/* Input Rentang Tanggal Manual */}
        <div className="flex flex-wrap items-center gap-2 mb-3 pb-3 border-b border-gray-100 text-xs text-gray-600">
          <span className="font-semibold text-gray-500">Rentang Tanggal:</span>
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400 text-[11px]">Dari</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                const val = e.target.value
                setDateFrom(val)
                setDateFilterMode('custom')
                if (val && dateTo) {
                  fetchFilteredRecords(val, dateTo)
                }
              }}
              className="border border-gray-200 rounded px-2.5 py-1 text-xs text-gray-700 font-mono bg-gray-50 focus:bg-white focus:outline-teal-600"
            />
          </div>
          <span className="text-gray-400 text-xs">—</span>
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400 text-[11px]">Sampai</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                const val = e.target.value
                setDateTo(val)
                setDateFilterMode('custom')
                if (dateFrom && val) {
                  fetchFilteredRecords(dateFrom, val)
                }
              }}
              className="border border-gray-200 rounded px-2.5 py-1 text-xs text-gray-700 font-mono bg-gray-50 focus:bg-white focus:outline-teal-600"
            />
          </div>

          <button
            onClick={() => fetchFilteredRecords(dateFrom, dateTo)}
            className="px-3 py-1 text-xs font-semibold rounded-md bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition"
            title="Muat data sesuai rentang tanggal"
          >
            Terapkan
          </button>

          {(dateFrom || dateTo) && isFilterApplied && (
            <span className="text-[11px] text-teal-700 font-medium bg-teal-50 border border-teal-100 px-2.5 py-0.5 rounded-full sm:ml-auto">
              🗓️ Rentang Aktif: <strong className="font-mono">{dateFrom || 'Awal'}</strong> s/d <strong className="font-mono">{dateTo || 'Akhir'}</strong>
            </span>
          )}
        </div>

        {/* Filter Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Lokasi Kerja */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Lokasi Kerja</label>
            <select
              value={selectedLocation}
              onChange={(e) => {
                const val = e.target.value
                setSelectedLocation(val)
                if (val !== 'all' && !isFilterApplied) {
                  const co = calculateCutoffRange()
                  setDateFilterMode('cutoff')
                  setDateFrom(co.dateFrom)
                  setDateTo(co.dateTo)
                  fetchFilteredRecords(co.dateFrom, co.dateTo)
                }
              }}
              className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 focus:bg-white focus:outline-teal-600"
            >
              <option value="all">Semua Lokasi Kerja</option>
              <option value="ho">Head Office (HO)</option>
              <option value="gudang">Gudang (Warehouse)</option>
              <option value="sales">Area Sales (Others)</option>
              <option value="livestream">Livestream (Manhattan)</option>
            </select>
          </div>

          {/* Departemen */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Departemen</label>
            <select
              value={selectedDept}
              onChange={(e) => {
                const val = e.target.value
                setSelectedDept(val)
                if (val !== 'all' && !isFilterApplied) {
                  const co = calculateCutoffRange()
                  setDateFilterMode('cutoff')
                  setDateFrom(co.dateFrom)
                  setDateTo(co.dateTo)
                  fetchFilteredRecords(co.dateFrom, co.dateTo)
                }
              }}
              className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 focus:bg-white focus:outline-teal-600"
            >
              <option value="all">Semua Departemen</option>
              {allDepts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Status Kehadiran</label>
            <select
              value={selectedStatus}
              onChange={(e) => {
                const val = e.target.value
                setSelectedStatus(val)
                if (val !== 'all' && !isFilterApplied) {
                  const co = calculateCutoffRange()
                  setDateFilterMode('cutoff')
                  setDateFrom(co.dateFrom)
                  setDateTo(co.dateTo)
                  fetchFilteredRecords(co.dateFrom, co.dateTo)
                }
              }}
              className="w-full text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 focus:bg-white focus:outline-teal-600"
            >
              <option value="all">Semua Status</option>
              <option value="Present">Hadir Tepat Waktu (Present)</option>
              <option value="Late">Terlambat (Late)</option>
              <option value="Absent">Alpha / Tidak Hadir (Absent)</option>
              <option value="Leave">Cuti / Izin (Leave)</option>
            </select>
          </div>

          {/* Sumber Presensi (BARU) */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 flex items-center justify-between">
              <span>Sumber Presensi</span>
              {selectedSource === 'fingerspot' && (
                <span className="text-[10px] text-teal-700 font-bold bg-teal-50 px-1.5 rounded">Fingerspot Aktif</span>
              )}
            </label>
            <select
              value={selectedSource}
              onChange={(e) => {
                const val = e.target.value
                setSelectedSource(val)
                if (val !== 'all' && !isFilterApplied) {
                  const co = calculateCutoffRange()
                  setDateFilterMode('cutoff')
                  setDateFrom(co.dateFrom)
                  setDateTo(co.dateTo)
                  fetchFilteredRecords(co.dateFrom, co.dateTo)
                }
              }}
              className={`w-full text-xs rounded-lg px-2.5 py-1.5 font-semibold transition outline-none ${
                selectedSource === 'fingerspot'
                  ? 'bg-teal-50 border-teal-300 text-teal-900 border'
                  : 'bg-gray-50 border border-gray-200 text-gray-700 focus:bg-white focus:outline-teal-600'
              }`}
            >
              <option value="all">Semua Sumber</option>
              <option value="fingerspot">📟 Mesin Fingerspot (API / Excel)</option>
              <option value="mobile">📱 Mobile GPS (Live Tap)</option>
              <option value="manual">✏️ Input Manual HR</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tab Switcher View Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex p-1 bg-gray-100 rounded-xl border border-gray-200/80 shadow-2xs">
          <button
            onClick={() => setActiveTab('summary')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'summary'
                ? 'bg-white text-teal-900 shadow-sm border border-gray-200/60'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Icon e="👥" size={14} />
            <span>Ringkasan Per Karyawan ({employeeSummaries.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('daily')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'daily'
                ? 'bg-white text-teal-900 shadow-sm border border-gray-200/60'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Icon e="📋" size={14} />
            <span>Log Presensi Harian ({filteredRecords.length})</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('fingerspot')
              if (!isFilterApplied && dbRecords.length === 0) {
                handleViewFingerspotShortcut()
              }
            }}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition ${
              activeTab === 'fingerspot'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-teal-800 hover:text-teal-950 hover:bg-teal-50/50'
            }`}
          >
            <Icon e="📟" size={14} />
            <span>Hasil Mesin Fingerspot ({fingerspotRecords.length})</span>
          </button>
        </div>

        <div className="text-xs text-gray-500 font-medium">
          {activeTab === 'summary' ? (
            <span>Menampilkan rekapitulasi kehadiran per karyawan selama periode terpilih</span>
          ) : activeTab === 'daily' ? (
            <span>Menampilkan riwayat check-in/out harian seluruh karyawan</span>
          ) : (
            <span>Menampilkan hasil sinkronisasi dan import mesin biometrik Fingerspot Gudang</span>
          )}
        </div>
      </div>

      {/* Konten Tabel Sesuai Tab Aktif */}
      <div className="bg-white rounded-xl border border-gray-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-gray-400">
            <div className="w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Memuat data presensi dari database...
          </div>
        ) : !isFilterApplied && activeTab !== 'fingerspot' ? (
          /* DEFAULT KOSONG: PANDUAN PILIH FILTER */
          <div className="py-16 px-4 text-center">
            <div className="w-14 h-14 bg-teal-50 text-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-2xs border border-teal-100">
              <Icon e="🗓️" size={28} />
            </div>
            <h3 className="text-sm font-bold text-gray-800">Data Presensi Belum Difilter</h3>
            <p className="text-xs text-gray-500 max-w-md mx-auto mt-1 mb-5">
              Silakan pilih periode cut-off atau rentang tanggal di atas untuk memuat ringkasan performa kehadiran dan riwayat harian karyawan.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => handleSelectPreset('cutoff')}
                className="px-4 py-2 text-xs font-semibold rounded-lg text-white shadow-xs transition"
                style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
              >
                <span>⚡ Tampilkan Periode Cut-Off (26-25)</span>
              </button>
              <button
                onClick={() => handleSelectPreset('month')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 shadow-2xs transition"
              >
                <span>Tampilkan Bulan Ini</span>
              </button>
              <button
                onClick={() => handleSelectPreset('today')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 shadow-2xs transition"
              >
                <span>Tampilkan Hari Ini</span>
              </button>
            </div>
          </div>
        ) : activeTab === 'summary' ? (
          /* TAB 1: RINGKASAN PER KARYAWAN */
          employeeSummaries.length === 0 ? (
            <EmptyState
              title="Tidak Ada Data Karyawan"
              description="Tidak ditemukan ringkasan karyawan yang sesuai dengan kriteria filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <DataTable
                headers={[
                  'Karyawan',
                  'Departemen & Lokasi',
                  'Hari Hadir',
                  'Keterlambatan',
                  'Total Denda',
                  'Potong 0.5 Hari',
                  'Cuti / Sakit',
                  'Reward Disiplin',
                  'Aksi',
                ]}
              >
                {pagedSummaries.map((s, idx) => {
                  const badgeStyle = LOCATION_BADGE_STYLE[s.locationCode] || 'bg-gray-100 text-gray-600'

                  return (
                    <Tr key={`summary-emp-${s.empId}-${idx}`}>
                      {/* Karyawan */}
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={s.employeeName} photo={s.photo} />
                          <div>
                            <p className="text-xs font-semibold text-gray-900 leading-tight">{s.employeeName}</p>
                            <p className="text-[10px] text-gray-400 font-mono mt-0.5">{s.nik}</p>
                          </div>
                        </div>
                      </Td>

                      {/* Departemen & Lokasi */}
                      <Td>
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-xs text-gray-800 font-medium">{s.dept}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${badgeStyle}`}>
                            {s.locationLabel}
                          </span>
                        </div>
                      </Td>

                      {/* Hari Hadir */}
                      <Td>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-gray-900">{s.presentDays}</span>
                          <span className="text-[11px] text-gray-400">hari</span>
                        </div>
                      </Td>

                      {/* Keterlambatan */}
                      <Td>
                        {s.lateDays > 0 ? (
                          <div>
                            <span className="text-xs font-bold text-amber-700">{s.lateDays} hari</span>
                            <span className="text-[11px] text-gray-500 ml-1">({s.totalLateMinutes} mnt)</span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">0 hari</span>
                        )}
                      </Td>

                      {/* Total Denda */}
                      <Td>
                        {s.totalPenalty > 0 ? (
                          <span className="text-xs font-bold text-rose-600">
                            Rp {s.totalPenalty.toLocaleString('id-ID')}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Rp 0</span>
                        )}
                      </Td>

                      {/* Potong 0.5 Hari */}
                      <Td>
                        {s.halfDayCuts > 0 ? (
                          <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                            {s.halfDayCuts}x Potong
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </Td>

                      {/* Cuti / Izin */}
                      <Td>
                        {s.leaveDays > 0 ? (
                          <span className="text-xs font-semibold text-blue-700">{s.leaveDays} hari</span>
                        ) : (
                          <span className="text-xs text-gray-400">0 hari</span>
                        )}
                      </Td>

                      {/* Status Reward Disiplin */}
                      <Td>
                        {s.isRewardEligible ? (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                            <span>🏆 Rp 200.000</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-400 bg-gray-50 px-2 py-0.5 rounded border border-gray-200">
                            Gugur
                          </span>
                        )}
                      </Td>

                      {/* Aksi: Tombol Rincian */}
                      <Td>
                        <button
                          onClick={() => setSelectedEmpDetail(s)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition shadow-2xs"
                          title="Lihat rincian riwayat presensi harian karyawan ini"
                        >
                          <Icon e="👁️" size={12} />
                          <span>Rincian</span>
                        </button>
                      </Td>
                    </Tr>
                  )
                })}
              </DataTable>
              <PaginationFooter
                page={summaryPage}
                pageSize={summaryPageSize}
                totalItems={employeeSummaries.length}
                totalPages={summaryTotalPages}
                onPageChange={setSummaryPage}
                onPageSizeChange={setSummaryPageSize}
                itemLabel="karyawan"
              />
            </div>
          )
        ) : activeTab === 'daily' ? (
          /* TAB 2: LOG PRESENSI HARIAN */
          filteredRecords.length === 0 ? (
            <EmptyState
              title="Tidak Ada Data Presensi Harian"
              description="Tidak ditemukan riwayat presensi yang sesuai dengan kriteria filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <DataTable
                headers={[
                  'Karyawan',
                  'Departemen & Lokasi',
                  'Tanggal',
                  'Masuk',
                  'Pulang',
                  'Status',
                  'Keterlambatan',
                  'Denda',
                  'Aksi',
                ]}
              >
                {pagedDailyRecords.map((r, idx) => {
                  const badgeStyle = LOCATION_BADGE_STYLE[r.locationCode] || 'bg-gray-100 text-gray-600'
                  const isLate = r.status === 'Late'
                  const hasDenda = Number(r.penaltyAmount) > 0

                  return (
                    <Tr key={`att-${r.id ? `rec-${r.id}` : `emp-${r.empId}`}-${r.date}-${idx}`}>
                      {/* Karyawan */}
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={r.employeeName} photo={r.photo} />
                          <div>
                            <p className="text-xs font-semibold text-gray-900 leading-tight">{r.employeeName}</p>
                            <p className="text-[10px] text-gray-400 font-mono mt-0.5">{r.nik}</p>
                          </div>
                        </div>
                      </Td>

                      {/* Dept & Lokasi */}
                      <Td>
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-xs text-gray-800 font-medium">{r.dept}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${badgeStyle}`}>
                            {r.locationLabel}
                          </span>
                        </div>
                      </Td>

                      {/* Tanggal */}
                      <Td>
                        <span className="text-xs font-medium text-gray-700">{r.date}</span>
                      </Td>

                      {/* Jam Masuk */}
                      <Td>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-xs font-mono font-semibold ${
                                isLate ? 'text-amber-600' : r.checkIn ? 'text-emerald-700' : 'text-gray-400'
                              }`}
                            >
                              {r.checkIn || '—'}
                            </span>
                            {(() => {
                              const src = getRecordSource(r)
                              if (src === 'fingerspot') {
                                return (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-teal-100 text-teal-800 border border-teal-200" title="Presensi dari Mesin Fingerspot">
                                    <Icon e="📟" size={10} /> Fingerspot
                                  </span>
                                )
                              }
                              if (src === 'mobile') {
                                return (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-blue-50 text-blue-800 border border-blue-200" title="Presensi Mobile GPS">
                                    <Icon e="📱" size={10} /> Mobile
                                  </span>
                                )
                              }
                              return (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-gray-100 text-gray-700">
                                  <Icon e="✏️" size={10} /> Manual
                                </span>
                              )
                            })()}
                          </div>
                          {r.checkInLocation && (
                            <span className="text-[10px] text-gray-500 font-medium truncate max-w-[150px]" title={r.checkInLocation}>
                              📍 {r.checkInLocation}
                            </span>
                          )}
                          {r.isMockGps ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-200 w-fit" title={r.mockGpsReason || 'Terdeteksi indikasi mock/fake GPS'}>
                              🚨 Mock GPS
                            </span>
                          ) : r.isWithinRadius === false || (r.checkInDistance != null && r.checkInDistance > 300) ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200 w-fit" title={`Jarak: ${Math.round(r.checkInDistance || 0)}m dari titik target (Batas: 300m)`}>
                              ⚠️ Luar Radius ({Math.round(r.checkInDistance || 0)}m)
                            </span>
                          ) : r.checkInDistance != null ? (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-medium text-emerald-700">
                              ✓ {Math.round(r.checkInDistance)}m
                            </span>
                          ) : null}
                        </div>
                      </Td>

                      {/* Jam Pulang */}
                      <Td>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-mono text-gray-600">{r.checkOut || '—'}</span>
                          {r.checkOutDistance != null && (
                            <span className={`text-[9px] font-medium ${r.checkOutDistance > 300 ? 'text-amber-700' : 'text-gray-400'}`}>
                              {r.checkOutDistance > 300 ? `⚠️ ${Math.round(r.checkOutDistance)}m` : `✓ ${Math.round(r.checkOutDistance)}m`}
                            </span>
                          )}
                        </div>
                      </Td>

                      {/* Status */}
                      <Td>
                        <StatusBadge tone={STATUS_TONES[r.status] || 'default'}>{r.status}</StatusBadge>
                      </Td>

                      {/* Keterlambatan */}
                      <Td>
                        {r.lateMinutes > 0 ? (
                          <div>
                            <span className="text-xs font-semibold text-amber-700">{r.lateMinutes} mnt</span>
                            {r.note && (
                              <p className="text-[10px] text-gray-500 max-w-[150px] truncate" title={r.note}>
                                {r.note}
                              </p>
                            )}
                          </div>
                        ) : r.note ? (
                          <p className="text-[10px] text-gray-500 max-w-[150px] truncate" title={r.note}>
                            {r.note}
                          </p>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </Td>

                      {/* Denda */}
                      <Td>
                        {hasDenda ? (
                          <span className="text-xs font-bold text-rose-600">
                            Rp {Number(r.penaltyAmount).toLocaleString('id-ID')}
                          </span>
                        ) : r.status === 'Late' && r.note && r.note.includes('Setengah Hari') ? (
                          <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">
                            Potong 0.5 Hari
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Rp 0</span>
                        )}
                      </Td>

                      {/* Aksi HR */}
                      <Td>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleEditClick(r)}
                            className="p-1.5 rounded-md text-gray-500 hover:text-teal-700 hover:bg-teal-50 transition"
                            title="Koreksi Presensi HR"
                          >
                            <Icon e="✏️" size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteRecord(r)}
                            className="p-1.5 rounded-md text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Hapus Data Presensi"
                          >
                            <Icon e="🗑️" size={13} />
                          </button>
                        </div>
                      </Td>
                    </Tr>
                  )
                })}
              </DataTable>
              <PaginationFooter
                page={dailyPage}
                pageSize={dailyPageSize}
                totalItems={filteredRecords.length}
                totalPages={dailyTotalPages}
                onPageChange={setDailyPage}
                onPageSizeChange={setDailyPageSize}
                itemLabel="entri log presensi"
              />
            </div>
          )
        ) : (
          /* TAB 3: HASIL MESIN FINGERSPOT */
          <div className="p-4 sm:p-6 space-y-4">
            {/* Header Ringkasan & Action Bar */}
            <div className="p-4 bg-teal-50/70 border border-teal-200/80 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center text-lg flex-shrink-0 shadow-sm">
                  📟
                </div>
                <div>
                  <h3 className="text-sm font-bold text-teal-950 flex items-center gap-2">
                    Hasil Sinkronisasi &amp; Import Mesin Biometrik Fingerspot
                    <span className="text-xs px-2 py-0.5 rounded-full bg-teal-200/80 text-teal-900 font-bold">
                      {fingerspotRecords.length} Data Terdeteksi
                    </span>
                  </h3>
                  <p className="text-xs text-teal-800/80 mt-0.5">
                    Data presensi otomatis hasil scan mesin Fingerspot Cloud (Gudang &amp; Multi-Device) dengan kalkulasi denda keterlambatan otomatis.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap self-end md:self-auto">
                <button
                  type="button"
                  onClick={handleExportFingerspotExcel}
                  disabled={fingerspotRecords.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-teal-300 text-teal-900 text-xs font-semibold hover:bg-teal-100 transition shadow-2xs cursor-pointer disabled:opacity-40"
                  title="Unduh data presensi Fingerspot ke CSV / Excel"
                >
                  <Icon e="📥" size={13} />
                  <span>Export Excel Fingerspot</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSyncModalOpen(true)
                    setSyncResultMsg(null)
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition shadow-2xs cursor-pointer"
                  title="Tarik log scan terbaru dari seluruh mesin"
                >
                  <Icon e="⚡" size={13} />
                  <span>Tarik Data Terbaru</span>
                </button>
              </div>
            </div>

            {/* Sub-Stat Cards Fingerspot */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <div className="text-gray-400 font-medium">Total Presensi Fingerspot</div>
                <div className="text-base font-bold text-gray-900 mt-0.5">{fingerspotRecords.length} presensi</div>
              </div>
              <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl">
                <div className="text-emerald-700 font-medium">Hadir Tepat Waktu</div>
                <div className="text-base font-bold text-emerald-800 mt-0.5">
                  {fingerspotRecords.filter(r => r.status === 'Present').length} presensi
                </div>
              </div>
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl">
                <div className="text-amber-700 font-medium">Terlambat (Late)</div>
                <div className="text-base font-bold text-amber-800 mt-0.5">
                  {fingerspotRecords.filter(r => r.status === 'Late').length} presensi
                </div>
              </div>
              <div className="p-3 bg-rose-50/80 border border-rose-200 rounded-xl">
                <div className="text-rose-700 font-medium">Total Denda Terhitung</div>
                <div className="text-base font-bold text-rose-700 mt-0.5">
                  Rp {fingerspotTotalPenalty.toLocaleString('id-ID')}
                </div>
              </div>
            </div>

            {/* Table Fingerspot */}
            {fingerspotRecords.length === 0 ? (
              <EmptyState
                title="Tidak Ada Data Presensi Fingerspot"
                description="Belum ada data scan mesin Fingerspot untuk kriteria atau rentang tanggal ini. Silakan klik tombol 'Tarik Data Terbaru' atau ubah tanggal."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
                <DataTable
                  headers={[
                    'Karyawan',
                    'Departemen',
                    'Tanggal',
                    'Scan Masuk',
                    'Scan Pulang',
                    'Status',
                    'Keterlambatan',
                    'Denda',
                    'Catatan / Log Mesin',
                  ]}
                >
                  {pagedFingerspotRecords.map((r, idx) => {
                    const isLate = r.status === 'Late'
                    const hasDenda = Number(r.penaltyAmount) > 0
                    return (
                      <Tr key={`fspot-rec-${r.id || r.empId}-${r.date}-${idx}`}>
                        {/* Karyawan */}
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <EmployeeAvatar name={r.employeeName} photo={r.photo} />
                            <div>
                              <p className="text-xs font-semibold text-gray-900 leading-tight">{r.employeeName}</p>
                              <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                                NIK: {r.nik} · ID: {r.empId}
                              </p>
                            </div>
                          </div>
                        </Td>

                        {/* Dept & Lokasi */}
                        <Td>
                          <div className="flex flex-col gap-1 items-start">
                            <span className="text-xs text-gray-800 font-medium">{r.dept}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-amber-50 text-amber-700 border-amber-200">
                              {r.locationLabel || 'Gudang'}
                            </span>
                          </div>
                        </Td>

                        {/* Tanggal */}
                        <Td>
                          <span className="text-xs font-semibold text-gray-800">{r.date}</span>
                        </Td>

                        {/* Scan Masuk */}
                        <Td>
                          <div className="flex flex-col gap-0.5">
                            <span className={`text-xs font-mono font-bold ${isLate ? 'text-amber-600' : 'text-emerald-700'}`}>
                              {r.checkIn || '—'}
                            </span>
                            <span className="text-[10px] text-gray-500 font-medium truncate max-w-[170px]" title={r.checkInLocation}>
                              📍 {r.checkInLocation || 'Mesin Fingerspot'}
                            </span>
                          </div>
                        </Td>

                        {/* Scan Pulang */}
                        <Td>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-mono font-semibold text-gray-700">
                              {r.checkOut || '—'}
                            </span>
                            <span className="text-[10px] text-gray-400 font-medium truncate max-w-[170px]" title={r.checkOutLocation}>
                              📍 {r.checkOutLocation || r.checkInLocation || 'Mesin Fingerspot'}
                            </span>
                          </div>
                        </Td>

                        {/* Status */}
                        <Td>
                          <StatusBadge tone={STATUS_TONES[r.status] || 'default'}>{r.status}</StatusBadge>
                        </Td>

                        {/* Keterlambatan */}
                        <Td>
                          {r.lateMinutes > 0 ? (
                            <span className="text-xs font-bold text-amber-700">
                              {r.lateMinutes} mnt
                            </span>
                          ) : (
                            <span className="text-xs text-emerald-700 font-medium">Tepat Waktu</span>
                          )}
                        </Td>

                        {/* Denda */}
                        <Td>
                          {hasDenda ? (
                            <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                              Rp {Number(r.penaltyAmount).toLocaleString('id-ID')}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">Rp 0</span>
                          )}
                        </Td>

                        {/* Catatan / Log Mesin */}
                        <Td>
                          <span className="text-[11px] text-gray-600 max-w-[200px] truncate block" title={r.note}>
                            {r.note || 'Sync Mesin Fingerspot'}
                          </span>
                        </Td>
                      </Tr>
                    )
                  })}
                </DataTable>
                <PaginationFooter
                  page={fingerspotPage}
                  pageSize={fingerspotPageSize}
                  totalItems={fingerspotRecords.length}
                  totalPages={fingerspotTotalPages}
                  onPageChange={setFingerspotPage}
                  onPageSizeChange={setFingerspotPageSize}
                  itemLabel="data presensi Fingerspot"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Drill-Down Rincian Presensi Individual Karyawan */}
      {selectedEmpDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden border border-gray-200 flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-teal-950 text-white">
              <div className="flex items-center gap-3">
                <EmployeeAvatar name={selectedEmpDetail.employeeName} photo={selectedEmpDetail.photo} size="w-10 h-10" />
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>{selectedEmpDetail.employeeName}</span>
                    <span className="text-[10px] bg-white/20 text-teal-100 font-mono px-2 py-0.5 rounded">
                      {selectedEmpDetail.nik}
                    </span>
                  </h3>
                  <p className="text-xs text-gray-300">
                    {selectedEmpDetail.dept} • {selectedEmpDetail.locationLabel}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedEmpDetail(null)}
                className="text-gray-300 hover:text-white text-xl font-bold p-1"
              >
                ×
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Periode Banner */}
              <div className="bg-teal-50/70 border border-teal-100 rounded-xl p-3 flex flex-wrap items-center justify-between text-xs text-teal-900 gap-2">
                <div className="flex items-center gap-2">
                  <Icon e="🗓️" size={16} />
                  <span className="font-semibold">
                    Periode Presensi: {dateFrom || 'Awal'} s/d {dateTo || 'Akhir'}
                  </span>
                  <span className="text-[11px] text-teal-700 bg-white px-2 py-0.5 rounded-full border border-teal-200">
                    {selectedEmpDetail.records.length} hari tercatat
                  </span>
                </div>
                <button
                  onClick={() => handleExportIndividualCsv(selectedEmpDetail)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-teal-100 border border-teal-200 rounded-lg text-teal-800 font-semibold text-xs shadow-2xs transition"
                >
                  <Icon e="📥" size={13} />
                  <span>Unduh CSV Karyawan</span>
                </button>
              </div>

              {/* KPI Mini Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-emerald-800">Hadir Tepat</p>
                  <p className="text-lg font-bold text-emerald-950 mt-0.5">
                    {selectedEmpDetail.presentDays}{' '}
                    <span className="text-xs font-normal text-emerald-700">hari</span>
                  </p>
                </div>
                <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-amber-800">Terlambat</p>
                  <p className="text-lg font-bold text-amber-950 mt-0.5">
                    {selectedEmpDetail.lateDays}{' '}
                    <span className="text-xs font-normal text-amber-700">
                      hari ({selectedEmpDetail.totalLateMinutes} mnt)
                    </span>
                  </p>
                </div>
                <div className="bg-rose-50/60 border border-rose-200/80 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-rose-800">Total Denda</p>
                  <p className="text-lg font-bold text-rose-950 mt-0.5">
                    Rp {selectedEmpDetail.totalPenalty.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-indigo-800">Reward Disiplin</p>
                  <p className="text-sm font-bold text-indigo-950 mt-1">
                    {selectedEmpDetail.isRewardEligible ? '🏆 Rp 200.000' : '❌ Gugur'}
                  </p>
                </div>
              </div>

              {/* Tabel Riwayat Harian Karyawan */}
              <div>
                <h4 className="text-xs font-bold text-gray-800 mb-2 flex items-center justify-between">
                  <span>Riwayat Presensi Harian ({selectedEmpDetail.records.length} Hari)</span>
                </h4>
                {selectedEmpDetail.records.length === 0 ? (
                  <div className="text-center py-8 text-xs text-gray-400 bg-gray-50 rounded-xl border border-gray-100">
                    Tidak ada catatan presensi untuk karyawan ini pada periode yang dipilih.
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-600 border-b border-gray-200 font-semibold">
                        <tr>
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-2">Masuk & Lokasi</th>
                          <th className="py-2.5 px-2">Pulang</th>
                          <th className="py-2.5 px-2">Status</th>
                          <th className="py-2.5 px-2">Keterlambatan</th>
                          <th className="py-2.5 px-2">Denda</th>
                          <th className="py-2.5 px-3">Catatan / Alasan</th>
                          <th className="py-2.5 px-2 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pagedModalRecords.map((r, idx) => {
                          const isLate = r.status === 'Late'
                          const d = r.date ? new Date(r.date) : null
                          const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
                          const dayLabel = d && !isNaN(d.getDay()) ? dayNames[d.getDay()] : ''

                          return (
                            <tr key={`emp-detail-row-${r.id || r.date}-${idx}`} className="hover:bg-gray-50/80">
                              <td className="py-2 px-3 font-medium text-gray-900">
                                <span>{r.date}</span>
                                {dayLabel && (
                                  <span className="text-[10px] text-gray-400 ml-1.5 font-normal">({dayLabel})</span>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <div className="flex flex-col gap-0.5">
                                  <span
                                    className={`font-mono font-semibold ${
                                      isLate ? 'text-amber-600' : r.checkIn ? 'text-emerald-700' : 'text-gray-400'
                                    }`}
                                  >
                                    {r.checkIn || '—'}
                                  </span>
                                  {r.checkInLocation && (
                                    <span className="text-[10px] text-gray-500 font-medium truncate max-w-[140px]" title={r.checkInLocation}>
                                      📍 {r.checkInLocation}
                                    </span>
                                  )}
                                  {r.isMockGps ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-200 w-fit">
                                      🚨 Mock GPS
                                    </span>
                                  ) : r.isWithinRadius === false || (r.checkInDistance != null && r.checkInDistance > 300) ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200 w-fit">
                                      ⚠️ Luar ({Math.round(r.checkInDistance || 0)}m)
                                    </span>
                                  ) : r.checkInDistance != null ? (
                                    <span className="text-[9px] text-emerald-700 font-medium">
                                      ✓ {Math.round(r.checkInDistance)}m
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="py-2 px-2 font-mono text-gray-600">
                                {r.checkOut || '—'}
                                {r.checkOutDistance != null && (
                                  <span className="block text-[9px] text-gray-400">
                                    {Math.round(r.checkOutDistance)}m
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <StatusBadge tone={STATUS_TONES[r.status] || 'default'}>{r.status}</StatusBadge>
                              </td>
                              <td className="py-2 px-2">
                                {r.lateMinutes > 0 ? (
                                  <span className="font-semibold text-amber-700">{r.lateMinutes} mnt</span>
                                ) : (
                                  <span className="text-gray-400">—</span>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                {Number(r.penaltyAmount) > 0 ? (
                                  <span className="font-bold text-rose-600">
                                    Rp {Number(r.penaltyAmount).toLocaleString('id-ID')}
                                  </span>
                                ) : r.status === 'Late' && r.note && r.note.includes('Setengah Hari') ? (
                                  <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                                    0.5 Hari
                                  </span>
                                ) : (
                                  <span className="text-gray-400">Rp 0</span>
                                )}
                              </td>
                              <td
                                className="py-2 px-3 text-[11px] text-gray-600 max-w-[160px] truncate"
                                title={r.note || ''}
                              >
                                {r.note || '—'}
                              </td>
                              <td className="py-2 px-2 text-right">
                                <button
                                  onClick={() => handleEditClick(r)}
                                  className="p-1 rounded text-gray-500 hover:text-teal-700 hover:bg-teal-50"
                                  title="Koreksi Presensi"
                                >
                                  <Icon e="✏️" size={13} />
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    {modalRecords.length > modalPageSize && (
                      <div className="flex items-center justify-between p-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-500">
                        <span>
                          Menampilkan <strong className="text-gray-800">{(modalPage - 1) * modalPageSize + 1}</strong>–<strong className="text-gray-800">{Math.min(modalPage * modalPageSize, modalRecords.length)}</strong> dari <strong className="text-gray-800">{modalRecords.length}</strong> hari
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setModalPage((p) => Math.max(1, p - 1))}
                            disabled={modalPage <= 1}
                            className="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 font-semibold transition cursor-pointer"
                          >
                            ‹ Prev
                          </button>
                          <span className="px-2 font-bold text-gray-700">
                            {modalPage} / {modalTotalPages}
                          </span>
                          <button
                            type="button"
                            onClick={() => setModalPage((p) => Math.min(modalTotalPages, p + 1))}
                            disabled={modalPage >= modalTotalPages}
                            className="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 font-semibold transition cursor-pointer"
                          >
                            Next ›
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-end bg-gray-50">
              <button
                type="button"
                onClick={() => setSelectedEmpDetail(null)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 rounded-lg transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit / Koreksi Presensi HR */}
      {editModalOpen && editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-teal-950 text-white">
              <div>
                <h3 className="text-sm font-bold">Koreksi Presensi HR</h3>
                <p className="text-[11px] text-gray-300">
                  {editingRecord.employeeName} ({editingRecord.nik}) • {editingRecord.date}
                </p>
              </div>
              <button
                onClick={() => setEditModalOpen(false)}
                className="text-gray-300 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">Jam Masuk (Check-In)</label>
                    <button
                      type="button"
                      onClick={() => handleRecalculateEdit(editForm.checkIn, editingRecord?.date, editingRecord?.empId)}
                      className="text-[10px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-0.5"
                      title="Hitung ulang otomatis berdasarkan aturan lokasi kerja"
                    >
                      <span>🔄 Hitung</span>
                    </button>
                  </div>
                  <input
                    type="time"
                    value={editForm.checkIn}
                    onChange={(e) => {
                      const newTime = e.target.value
                      setEditForm({ ...editForm, checkIn: newTime })
                      if (newTime) {
                        handleRecalculateEdit(newTime, editingRecord?.date, editingRecord?.empId)
                      }
                    }}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Jam Pulang (Check-Out)</label>
                  <input
                    type="time"
                    value={editForm.checkOut}
                    onChange={(e) => setEditForm({ ...editForm, checkOut: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
              </div>

              {/* Box Preview Hasil Kalkulasi Otomatis */}
              {calcEditPreview && (
                <div className="p-3 bg-gradient-to-r from-teal-50/80 to-blue-50/60 rounded-xl border border-teal-200/80 text-xs text-gray-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-950 flex items-center gap-1 text-[11px]">
                      <span>⚡ Kalkulasi Otomatis Hari Ini</span>
                      {calculatingEdit && <span className="text-[10px] text-teal-600 animate-pulse">(Menghitung...)</span>}
                    </span>
                    <span className="text-[10px] font-medium bg-white px-2 py-0.5 rounded-full border border-teal-200 text-teal-800">
                      {calcEditPreview.locationName} (Jadwal: {calcEditPreview.scheduledStart})
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Status</p>
                      <p
                        className={`text-xs font-bold ${
                          calcEditPreview.status === 'Late' ? 'text-amber-600' : 'text-emerald-700'
                        }`}
                      >
                        {calcEditPreview.status === 'Late' ? '⏰ Terlambat' : '✅ Tepat'}
                      </p>
                    </div>
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Keterlambatan</p>
                      <p className="text-xs font-bold text-gray-800">
                        {calcEditPreview.lateMinutes > 0 ? `${calcEditPreview.lateMinutes} mnt` : '0 mnt'}
                      </p>
                    </div>
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Denda</p>
                      <p
                        className={`text-xs font-bold ${
                          calcEditPreview.penaltyAmount > 0
                            ? 'text-rose-600'
                            : calcEditPreview.isHalfDayCut
                            ? 'text-purple-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {calcEditPreview.penaltyAmount > 0
                          ? `Rp ${calcEditPreview.penaltyAmount.toLocaleString('id-ID')}`
                          : calcEditPreview.isHalfDayCut
                          ? 'Potong 0.5 Hari'
                          : 'Rp 0'}
                      </p>
                    </div>
                  </div>

                  {calcEditPreview.penaltyLabel && calcEditPreview.penaltyLabel !== 'Tepat Waktu' && (
                    <p className="text-[10px] text-teal-900 bg-white/70 px-2 py-0.5 rounded border border-teal-100/60 truncate">
                      Aturan: {calcEditPreview.penaltyLabel}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Status Kehadiran</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600"
                  >
                    <option value="Present">Present (Hadir)</option>
                    <option value="Late">Late (Terlambat)</option>
                    <option value="Absent">Absent (Alpha)</option>
                    <option value="Leave">Leave (Cuti/Izin)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Denda Terlambat (Rp)</label>
                  <input
                    type="number"
                    value={editForm.penaltyAmount}
                    onChange={(e) => setEditForm({ ...editForm, penaltyAmount: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Menit Terlambat</label>
                <input
                  type="number"
                  value={editForm.lateMinutes}
                  onChange={(e) => setEditForm({ ...editForm, lateMinutes: e.target.value })}
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Catatan HR / Alasan Dispensasi
                </label>
                <textarea
                  rows={2}
                  value={editForm.note}
                  onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                  placeholder="Contoh: Dispensasi dinas luar, kendala teknis sidik jari, dll."
                  className="w-full text-xs border border-gray-200 rounded-lg p-2.5 focus:outline-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white rounded-lg shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  Simpan Koreksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Presensi Manual HR */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-teal-950 text-white">
              <div>
                <h3 className="text-sm font-bold">Catat Presensi Manual HR</h3>
                <p className="text-[11px] text-gray-300">Input kehadiran karyawan secara langsung ke database</p>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="text-gray-300 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Pilih Karyawan *</label>
                <select
                  required
                  value={addForm.empId}
                  onChange={(e) => {
                    const id = e.target.value
                    setAddForm({ ...addForm, empId: id })
                    if (id && addForm.checkIn) {
                      handleRecalculateAdd(id, addForm.checkIn, addForm.date)
                    }
                  }}
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600"
                >
                  <option value="">-- Pilih Karyawan --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.nik}) - {emp.dept || 'General'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Presensi *</label>
                <input
                  type="date"
                  required
                  value={addForm.date}
                  onChange={(e) => {
                    const d = e.target.value
                    setAddForm({ ...addForm, date: d })
                    if (addForm.empId && addForm.checkIn) {
                      handleRecalculateAdd(addForm.empId, addForm.checkIn, d)
                    }
                  }}
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">Jam Masuk (Check-In)</label>
                    <button
                      type="button"
                      onClick={() => handleRecalculateAdd(addForm.empId, addForm.checkIn, addForm.date)}
                      className="text-[10px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-0.5"
                    >
                      <span>🔄 Hitung</span>
                    </button>
                  </div>
                  <input
                    type="time"
                    value={addForm.checkIn}
                    onChange={(e) => {
                      const t = e.target.value
                      setAddForm({ ...addForm, checkIn: t })
                      if (addForm.empId && t) {
                        handleRecalculateAdd(addForm.empId, t, addForm.date)
                      }
                    }}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Jam Pulang (Check-Out)</label>
                  <input
                    type="time"
                    value={addForm.checkOut}
                    onChange={(e) => setAddForm({ ...addForm, checkOut: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
              </div>

              {/* Box Preview Hasil Kalkulasi Otomatis (Tambah Manual) */}
              {calcAddPreview && (
                <div className="p-3 bg-gradient-to-r from-teal-50/80 to-blue-50/60 rounded-xl border border-teal-200/80 text-xs text-gray-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-950 flex items-center gap-1 text-[11px]">
                      <span>⚡ Kalkulasi Otomatis Hari Ini</span>
                    </span>
                    <span className="text-[10px] font-medium bg-white px-2 py-0.5 rounded-full border border-teal-200 text-teal-800">
                      {calcAddPreview.locationName} (Jadwal: {calcAddPreview.scheduledStart})
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Status</p>
                      <p
                        className={`text-xs font-bold ${
                          calcAddPreview.status === 'Late' ? 'text-amber-600' : 'text-emerald-700'
                        }`}
                      >
                        {calcAddPreview.status === 'Late' ? '⏰ Terlambat' : '✅ Tepat'}
                      </p>
                    </div>
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Keterlambatan</p>
                      <p className="text-xs font-bold text-gray-800">
                        {calcAddPreview.lateMinutes > 0 ? `${calcAddPreview.lateMinutes} mnt` : '0 mnt'}
                      </p>
                    </div>
                    <div className="bg-white/80 p-1.5 rounded-lg border border-teal-100">
                      <p className="text-[10px] text-gray-400">Denda</p>
                      <p
                        className={`text-xs font-bold ${
                          calcAddPreview.penaltyAmount > 0
                            ? 'text-rose-600'
                            : calcAddPreview.isHalfDayCut
                            ? 'text-purple-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {calcAddPreview.penaltyAmount > 0
                          ? `Rp ${calcAddPreview.penaltyAmount.toLocaleString('id-ID')}`
                          : calcAddPreview.isHalfDayCut
                          ? 'Potong 0.5 Hari'
                          : 'Rp 0'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Status Kehadiran</label>
                  <select
                    value={addForm.status}
                    onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600"
                  >
                    <option value="Present">Present (Hadir)</option>
                    <option value="Late">Late (Terlambat)</option>
                    <option value="Absent">Absent (Alpha)</option>
                    <option value="Leave">Leave (Cuti/Izin)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Denda Terlambat (Rp)</label>
                  <input
                    type="number"
                    value={addForm.penaltyAmount}
                    onChange={(e) => setAddForm({ ...addForm, penaltyAmount: e.target.value })}
                    className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-teal-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Catatan Presensi Manual</label>
                <textarea
                  rows={2}
                  value={addForm.note}
                  onChange={(e) => setAddForm({ ...addForm, note: e.target.value })}
                  placeholder="Keterangan tambahan..."
                  className="w-full text-xs border border-gray-200 rounded-lg p-2.5 focus:outline-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white rounded-lg shadow-sm cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #052B52, #039299)' }}
                >
                  Simpan Presensi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Dialog: Sync API Fingerspot Gudang ── */}
      {syncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gray-50/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-teal-100 text-teal-700 rounded-xl">
                  <Icon e="⚡" size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">
                    Tarik Data Presensi Mesin Fingerspot (Gudang)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Sinkronisasi scan log biometrik karyawan gudang dari API Fingerspot.iO
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 text-xs">
              {/* Result Notification */}
              {syncResultMsg && (
                <div
                  className={`p-3.5 rounded-xl border flex items-start justify-between ${
                    syncResultMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium leading-relaxed">{syncResultMsg.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSyncResultMsg(null)}
                    className="text-xs font-bold opacity-60 hover:opacity-100 ml-2"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Target Location Banner */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-amber-900 flex items-start gap-2.5">
                <span className="text-base">🏢</span>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-bold">Target Lokasi: Gudang (Fullfilment & Supplychain)</div>
                    {fingerspotSimMode !== null && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          fingerspotSimMode
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {fingerspotSimMode ? '🧪 Mode Simulasi UAT' : '📡 Live Fingerspot.IO'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                    Data scan akan otomatis dikelompokkan menjadi jam masuk dan jam pulang, dicocokkan dengan PIN/NIK karyawan gudang, serta dihitung denda keterlambatannya secara otomatis.
                    {fingerspotSimMode && ' (Mode Simulasi menghasilkan data Senin–Sabtu pada rentang tanggal yang dipilih.)'}
                  </div>
                </div>
              </div>

              {/* Preset Tanggal */}
              <div>
                <label className="block font-bold text-gray-700 mb-2">Pilih Periode Penarikan Data:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSyncDateMode('today')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      syncDateMode === 'today'
                        ? 'border-teal-600 bg-teal-50/60 text-teal-900 font-bold ring-1 ring-teal-500'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="text-xs">Hari Ini</div>
                    <div className="text-[10px] text-gray-500 font-normal">{todayStr()}</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSyncDateMode('yesterday')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      syncDateMode === 'yesterday'
                        ? 'border-teal-600 bg-teal-50/60 text-teal-900 font-bold ring-1 ring-teal-500'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="text-xs">Kemarin</div>
                    <div className="text-[10px] text-gray-500 font-normal">
                      {(() => {
                        const d = new Date()
                        d.setDate(d.getDate() - 1)
                        return d.toISOString().split('T')[0]
                      })()}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSyncDateMode('7days')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      syncDateMode === '7days'
                        ? 'border-teal-600 bg-teal-50/60 text-teal-900 font-bold ring-1 ring-teal-500'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="text-xs">7 Hari Terakhir</div>
                    <div className="text-[10px] text-gray-500 font-normal">Minggu ini</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSyncDateMode('custom')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      syncDateMode === 'custom'
                        ? 'border-teal-600 bg-teal-50/60 text-teal-900 font-bold ring-1 ring-teal-500'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="text-xs">Rentang Kustom</div>
                    <div className="text-[10px] text-gray-500 font-normal">Pilih tanggal bebas</div>
                  </button>
                </div>
              </div>

              {/* Custom Date Inputs */}
              {syncDateMode === 'custom' && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">Dari Tanggal:</label>
                    <input
                      type="date"
                      value={syncStartDate}
                      onChange={(e) => setSyncStartDate(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">Sampai Tanggal:</label>
                    <input
                      type="date"
                      value={syncEndDate}
                      onChange={(e) => setSyncEndDate(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 px-6 py-3.5 bg-gray-50/50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-100 transition cursor-pointer"
              >
                Tutup
              </button>

              <button
                type="button"
                disabled={isSyncingFingerspot}
                onClick={handleExecuteFingerspotSync}
                className="inline-flex items-center gap-2 px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSyncingFingerspot ? (
                  <>
                    <span className="animate-spin inline-block">⏳</span>
                    Menghubungi API Fingerspot...
                  </>
                ) : (
                  <>
                    <span>⚡</span>
                    Mulai Tarik Data Presensi
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Dialog: Upload .fia / Excel & Summary Sebelum Merge ── */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-teal-50/50">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-teal-100 text-teal-800 rounded-xl text-base">📤</span>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">
                    Upload &amp; Summary Merge Absensi Fingerspot (.fia / Excel / CSV)
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Ambil daftar mesin Gudang terdaftar, tinjau summary before-after, lalu merge aman ke tabel Absensi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              {/* Daftar Mesin Gudang yang Sudah Didaftarkan */}
              <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <span>🏭</span>
                    <span>Mesin Gudang Terdaftar di Sistem (FingerspotDevice)</span>
                  </div>
                  <span className="text-[10px] text-emerald-700 font-semibold">
                    {loadingRegisteredDevices
                      ? 'Memuat daftar mesin...'
                      : `${registeredDevices.length} mesin terdaftar (${registeredDevices.filter((d) => d.isActive).length} sync API aktif)`}
                  </span>
                </div>
                {registeredDevices.length === 0 && !loadingRegisteredDevices ? (
                  <p className="text-[11px] text-amber-700">
                    Belum ada mesin Fingerspot terdaftar. Anda dapat menambahkannya di Pengaturan Lokasi Kerja.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {registeredDevices.map((dev) => (
                      <div
                        key={dev.id}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] ${
                          dev.isActive
                            ? 'bg-white border-emerald-300 text-emerald-900'
                            : 'bg-gray-50 border-gray-200 text-gray-500'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${dev.isActive ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                        <span className="font-bold">{dev.deviceName}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 bg-emerald-50 text-emerald-800 rounded">
                          {dev.cloudId || dev.deviceSn}
                        </span>
                        <span className="text-[10px] text-gray-500">({dev.locationLabel || 'Gudang'})</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Petunjuk & Unduh Template */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 text-xs">
                <div>
                  <div className="font-bold text-blue-900 flex items-center gap-1.5">
                    <span>💡 Format Didukung: Ekspor Mesin (.fia), Excel (.xlsx), &amp; CSV</span>
                  </div>
                  <p className="text-blue-700 text-[11px] mt-0.5">
                    File `.fia` (termasuk multi-SN) otomatis didekode &amp; dicocokkan dengan mesin Gudang terdaftar.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => generateFingerspotTemplate('raw_log')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-100/60 border border-blue-200 text-blue-800 rounded-lg text-[11px] font-semibold transition cursor-pointer shadow-2xs"
                  >
                    <span>📥 Template Log Scan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => generateFingerspotTemplate('daily_summary')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-100/60 border border-blue-200 text-blue-800 rounded-lg text-[11px] font-semibold transition cursor-pointer shadow-2xs"
                  >
                    <span>📥 Template Rekap Harian</span>
                  </button>
                </div>
              </div>

              {/* Upload Input Area */}
              <div className="border-2 border-dashed border-gray-300 hover:border-teal-500 rounded-2xl p-5 text-center transition bg-gray-50/50 hover:bg-teal-50/20">
                <input
                  type="file"
                  id="fingerspot-file-input"
                  accept=".fia, .xlsx, .xls, .csv, .txt"
                  onChange={handleSelectUploadFile}
                  className="hidden"
                />
                <label
                  htmlFor="fingerspot-file-input"
                  className="cursor-pointer flex flex-col items-center justify-center gap-1.5"
                >
                  <span className="p-2.5 bg-white border border-gray-200 rounded-2xl text-xl shadow-xs">
                    📂
                  </span>
                  <div>
                    <span className="font-bold text-xs text-teal-800 hover:underline">
                      Klik untuk memilih file (.fia / Excel / CSV)
                    </span>{' '}
                    <span className="text-xs text-gray-500">
                      {uploadFile ? `• Terpilih: ${uploadFile.name}` : ''}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-400">
                    Format: Fingerspot (.fia), Excel (.xlsx, .xls), atau CSV (.csv, .txt)
                  </p>
                </label>
              </div>

              {/* Error messages */}
              {uploadErrors.length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-1">
                  {uploadErrors.map((err, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>{err}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Result message */}
              {uploadResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
                    uploadResult.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span>{uploadResult.text}</span>
                  {uploadResult.type === 'success' && (
                    <span className="text-[10px] bg-emerald-200 text-emerald-900 font-bold px-2 py-0.5 rounded-full">
                      Merged ke DB
                    </span>
                  )}
                </div>
              )}

              {/* Loading Summary Indicator */}
              {uploadPreviewLoading && (
                <div className="p-4 text-center text-xs text-teal-700 bg-teal-50/60 border border-teal-100 rounded-xl font-medium">
                  ⏳ Menghitung summary data mesin terdaftar &amp; perbandingan data absensi DB...
                </div>
              )}

              {/* Summary Data Sebelum Merge */}
              {uploadFile && uploadNormalizedLogs.length > 0 && uploadMergePreview && (
                <div className="space-y-4 pt-2 border-t border-gray-100">
                  {/* Bagian 1: Ringkasan Per Mesin & Filter SN */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs text-gray-900">
                          1. Filter Mesin Sumber Data ({uploadFormatType === 'fia' ? 'File .fia' : uploadFormatType === 'daily_summary' ? 'Rekap Harian' : 'Log Scan'})
                        </div>
                        <p className="text-[11px] text-gray-500">
                          Secara default hanya SN mesin Gudang yang sudah didaftarkan yang dicentang untuk di-merge.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectSnPreset('registered')}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg cursor-pointer"
                        >
                          Mesin Terdaftar Saja
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectSnPreset('all')}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 rounded-lg cursor-pointer"
                        >
                          Pilih Semua SN di File
                        </button>
                      </div>
                    </div>

                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200">
                          <tr>
                            <th className="py-2 px-3 w-10">Pilih</th>
                            <th className="py-2 px-3">Mesin / Nama</th>
                            <th className="py-2 px-3">SN / Cloud ID</th>
                            <th className="py-2 px-3">Status Pendaftaran</th>
                            <th className="py-2 px-3 text-right">Scan</th>
                            <th className="py-2 px-3 text-right">PIN Unik</th>
                            <th className="py-2 px-3">Rentang Tanggal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-[11px]">
                          {(uploadMergePreview.deviceSummary || [])
                            .filter((d) => d.totalScans > 0)
                            .map((dev) => {
                              const checked = (uploadSelectedSns || []).some(
                                (s) => s.toUpperCase() === dev.sn.toUpperCase()
                              )
                              return (
                                <tr key={dev.sn} className={checked ? 'bg-teal-50/30' : 'opacity-70'}>
                                  <td className="py-2 px-3">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => handleToggleUploadSn(dev.sn)}
                                      className="rounded border-gray-300 text-teal-600 cursor-pointer"
                                    />
                                  </td>
                                  <td className="py-2 px-3 font-semibold text-gray-900">{dev.deviceName}</td>
                                  <td className="py-2 px-3 font-mono text-gray-700">{dev.sn}</td>
                                  <td className="py-2 px-3">
                                    {dev.isRegistered ? (
                                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">
                                        ✓ Terdaftar ({dev.locationLabel})
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px] font-semibold">
                                        Belum Didaftarkan
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-bold">{dev.totalScans}</td>
                                  <td className="py-2 px-3 text-right font-mono">{dev.uniquePinsCount}</td>
                                  <td className="py-2 px-3 text-gray-600">
                                    {dev.dateMin && dev.dateMax ? `${dev.dateMin} s/d ${dev.dateMax}` : '—'}
                                  </td>
                                </tr>
                              )
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bagian 2: Kartu Statistik Summary Sebelum Merge */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                      <div className="text-[10px] text-teal-700 font-semibold uppercase">Data Baru (Insert)</div>
                      <div className="text-lg font-extrabold text-teal-900 mt-0.5">
                        {uploadMergePreview.stats?.createCount || 0}
                      </div>
                      <div className="text-[10px] text-teal-700">entri harian baru</div>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                      <div className="text-[10px] text-indigo-700 font-semibold uppercase">Merge Data DB</div>
                      <div className="text-lg font-extrabold text-indigo-900 mt-0.5">
                        {uploadMergePreview.stats?.mergeUpdateCount || 0}
                      </div>
                      <div className="text-[10px] text-indigo-700">gabung jam terpagi/akhir</div>
                    </div>
                    <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                      <div className="text-[10px] text-gray-600 font-semibold uppercase">Sudah Sama</div>
                      <div className="text-lg font-extrabold text-gray-800 mt-0.5">
                        {uploadMergePreview.stats?.unchangedCount || 0}
                      </div>
                      <div className="text-[10px] text-gray-500">tidak perlu ubah</div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="text-[10px] text-amber-800 font-semibold uppercase">PIN Belum Cocok</div>
                      <div className="text-lg font-extrabold text-amber-900 mt-0.5">
                        {uploadMergePreview.stats?.unmatchedPinsCount || 0}
                      </div>
                      <div className="text-[10px] text-amber-700">
                        {uploadMergePreview.stats?.skippedUnmatchedCount || 0} hari ter-skip
                      </div>
                    </div>
                  </div>

                  {/* Bagian 3: Tabs Detail Summary */}
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 pb-2 mb-2.5">
                      <button
                        type="button"
                        onClick={() => setUploadSummaryTab('employees')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          uploadSummaryTab === 'employees'
                            ? 'bg-teal-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        Ringkasan Per Karyawan ({uploadMergePreview.employeeSummary?.length || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadSummaryTab('daily')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          uploadSummaryTab === 'daily'
                            ? 'bg-teal-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        Preview Merge Harian ({uploadMergePreview.dailyPreview?.length || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadSummaryTab('mapping')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          uploadSummaryTab === 'mapping'
                            ? 'bg-amber-600 text-white'
                            : (uploadMergePreview.unmatchedPins?.length || 0) > 0
                            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        Mapping PIN Belum Cocok ({uploadMergePreview.unmatchedPins?.length || 0})
                      </button>
                    </div>

                    {/* Tab A: Ringkasan Per Karyawan */}
                    {uploadSummaryTab === 'employees' && (
                      <div className="border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Karyawan</th>
                              <th className="py-2 px-3">PIN Mesin</th>
                              <th className="py-2 px-3">Mesin Asal</th>
                              <th className="py-2 px-3 text-right">Hari</th>
                              <th className="py-2 px-3 text-right">Scan</th>
                              <th className="py-2 px-3">Status Merge</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-[11px]">
                            {(uploadMergePreview.employeeSummary || []).length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-4 text-center text-gray-500">
                                  Belum ada karyawan yang cocok pada SN terpilih. Cek tab Mapping PIN jika ada PIN belum cocok.
                                </td>
                              </tr>
                            ) : (
                              uploadMergePreview.employeeSummary.map((emp) => (
                                <tr key={emp.empId} className="hover:bg-gray-50">
                                  <td className="py-2 px-3">
                                    <div className="font-bold text-gray-900">{emp.empName}</div>
                                    <div className="text-[10px] text-gray-500">
                                      NIK: {emp.empNik} • {emp.dept}
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 font-mono text-gray-700">{emp.pins.join(', ')}</td>
                                  <td className="py-2 px-3 text-gray-600">{emp.devices.join(', ')}</td>
                                  <td className="py-2 px-3 text-right font-bold">{emp.totalDays}</td>
                                  <td className="py-2 px-3 text-right font-mono">{emp.totalScans}</td>
                                  <td className="py-2 px-3 space-x-1">
                                    {emp.createDays > 0 && (
                                      <span className="px-1.5 py-0.5 bg-teal-100 text-teal-800 rounded text-[10px] font-semibold">
                                        {emp.createDays} Baru
                                      </span>
                                    )}
                                    {emp.mergeDays > 0 && (
                                      <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-800 rounded text-[10px] font-semibold">
                                        {emp.mergeDays} Merge
                                      </span>
                                    )}
                                    {emp.unchangedDays > 0 && (
                                      <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[10px]">
                                        {emp.unchangedDays} Sama
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Tab B: Preview Merge Harian Before -> After */}
                    {uploadSummaryTab === 'daily' && (
                      <div className="border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Tanggal</th>
                              <th className="py-2 px-3">Karyawan</th>
                              <th className="py-2 px-3">DB Saat Ini</th>
                              <th className="py-2 px-3">Scan File</th>
                              <th className="py-2 px-3">Hasil Merge</th>
                              <th className="py-2 px-3">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-[11px]">
                            {(uploadMergePreview.dailyPreview || []).slice(0, 100).map((row) => (
                              <tr key={`${row.empId}_${row.date}`} className="hover:bg-gray-50">
                                <td className="py-1.5 px-3 font-mono text-gray-800">{row.date}</td>
                                <td className="py-1.5 px-3">
                                  <div className="font-semibold text-gray-900">{row.empName}</div>
                                  <div className="text-[10px] text-gray-400">{row.devices.join(', ')}</div>
                                </td>
                                <td className="py-1.5 px-3 font-mono text-gray-500">
                                  {row.existingCheckIn
                                    ? `${row.existingCheckIn} – ${row.existingCheckOut || '—'}`
                                    : 'Belum ada'}
                                </td>
                                <td className="py-1.5 px-3 font-mono text-teal-700">
                                  {row.fileEarliest}
                                  {row.fileLatest ? ` – ${row.fileLatest}` : ''} ({row.scansCount}x)
                                </td>
                                <td className="py-1.5 px-3 font-mono font-bold text-gray-900">
                                  {row.mergedCheckIn} – {row.mergedCheckOut || '—'}{' '}
                                  <span
                                    className={`font-sans text-[10px] px-1.5 py-0.5 rounded ${
                                      row.status === 'Late'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {row.status}
                                  </span>
                                </td>
                                <td className="py-1.5 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      row.actionType === 'CREATE'
                                        ? 'bg-teal-100 text-teal-800'
                                        : row.actionType === 'UNCHANGED'
                                        ? 'bg-gray-100 text-gray-600'
                                        : 'bg-indigo-100 text-indigo-800'
                                    }`}
                                  >
                                    {row.actionType === 'CREATE'
                                      ? 'Baru'
                                      : row.actionType === 'MERGE_ADD_OUT'
                                      ? 'Lengkapi Pulang'
                                      : row.actionType === 'MERGE_UPDATE'
                                      ? 'Merge Update'
                                      : 'Sama'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Tab C: Pemetaan PIN Belum Cocok */}
                    {uploadSummaryTab === 'mapping' && (
                      <div className="space-y-2.5">
                        <label className="flex items-center gap-2 text-xs text-gray-700 font-medium">
                          <input
                            type="checkbox"
                            checked={uploadSavePinMappings}
                            onChange={(e) => setUploadSavePinMappings(e.target.checked)}
                            className="rounded border-gray-300 text-teal-600"
                          />
                          <span>Simpan pemetaan PIN ke Master Karyawan (fingerspotPin) agar upload berikutnya otomatis cocok</span>
                        </label>

                        <div className="border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-amber-50/70 text-gray-700 font-semibold border-b border-gray-200 sticky top-0">
                              <tr>
                                <th className="py-2 px-3">PIN</th>
                                <th className="py-2 px-3">Nama di Mesin</th>
                                <th className="py-2 px-3">Mesin</th>
                                <th className="py-2 px-3 text-right">Scan</th>
                                <th className="py-2 px-3">Petakan ke Karyawan PeopleHub</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-[11px]">
                              {(uploadMergePreview.unmatchedPins || []).length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-4 text-center text-emerald-700 font-semibold">
                                    ✓ Semua PIN pada mesin terpilih sudah cocok dengan Master Karyawan!
                                  </td>
                                </tr>
                              ) : (
                                uploadMergePreview.unmatchedPins.map((u) => {
                                  const topSuggest = u.suggestedEmployees?.[0]
                                  return (
                                    <tr key={`${u.pin}_${u.sn}`}>
                                      <td className="py-2 px-3 font-mono font-bold text-gray-900">{u.pin}</td>
                                      <td className="py-2 px-3 text-gray-800">{u.name || '—'}</td>
                                      <td className="py-2 px-3 text-gray-500">{u.deviceName}</td>
                                      <td className="py-2 px-3 text-right font-mono">{u.scanCount}</td>
                                      <td className="py-2 px-3 space-y-1">
                                        <div className="flex items-center gap-1.5">
                                          <select
                                            value={uploadPinMappings[u.pin] || ''}
                                            onChange={(e) => handleUpdatePinMapping(u.pin, e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-300 rounded-lg text-[11px] bg-white"
                                          >
                                            <option value="">-- Skip / Belum Dipetakan --</option>
                                            {employees.map((emp) => (
                                              <option key={emp.id} value={emp.id}>
                                                {emp.name} ({emp.nik})
                                              </option>
                                            ))}
                                          </select>
                                          {topSuggest && !uploadPinMappings[u.pin] && (
                                            <button
                                              type="button"
                                              onClick={() => handleUpdatePinMapping(u.pin, topSuggest.id)}
                                              className="px-2 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-[10px] font-semibold whitespace-nowrap cursor-pointer"
                                              title={`Saran otomatis: ${topSuggest.name} (${topSuggest.nik})`}
                                            >
                                              Pakai: {topSuggest.name.split(' ')[0]}
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  )
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 px-6 py-3.5 bg-gray-50/50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-100 transition cursor-pointer"
              >
                Tutup
              </button>

              <button
                type="button"
                disabled={
                  uploadProcessing ||
                  uploadPreviewLoading ||
                  !uploadMergePreview ||
                  ((uploadMergePreview.stats?.createCount || 0) + (uploadMergePreview.stats?.mergeUpdateCount || 0) === 0)
                }
                onClick={handleExecuteUploadFingerspot}
                className="inline-flex items-center gap-2 px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {uploadProcessing ? (
                  <>
                    <span className="animate-spin inline-block">⏳</span>
                    <span>Memproses Merge Presensi...</span>
                  </>
                ) : (
                  <>
                    <span>💾</span>
                    <span>
                      Merge &amp; Simpan ke Absensi (
                      {(uploadMergePreview?.stats?.createCount || 0) +
                        (uploadMergePreview?.stats?.mergeUpdateCount || 0)}{' '}
                      Perubahan)
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

