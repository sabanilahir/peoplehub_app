'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import * as XLSX from 'xlsx'
import { useEmployeeStore } from '@/store/employeeStore'
import {
  PageHeader,
  StatCard,
} from '@/components/ui'
import {
  Clock,
  MapPin,
  Calendar,
  AlertTriangle,
  Award,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  X,
  Building2,
  Warehouse,
  Briefcase,
  Video,
  Search,
  Navigation,
  Compass,
  ExternalLink,
  ShieldCheck,
  Check,
  Loader2,
  RotateCcw,
  Upload,
  Download,
  FileSpreadsheet,
  AlertCircle,
  Fingerprint,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Info,
} from 'lucide-react'

function WorkLocationSettingsContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    tabParam === 'geofencing' ? 'geofencing' : tabParam === 'fingerspot' ? 'fingerspot' : 'rules'
  ) // 'rules' | 'geofencing' | 'fingerspot'

  useEffect(() => {
    if (tabParam === 'geofencing' || tabParam === 'rules' || tabParam === 'fingerspot') {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const [configs, setConfigs] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Fingerspot API Integration State
  const [fingerspotSettings, setFingerspotSettings] = useState({
    apiUrl: 'https://developer.fingerspot.io/api',
    apiToken: '',
    cloudId: '',
    deviceSn: 'FSPOT-GUDANG-01',
    deviceName: 'Mesin Fingerspot Gudang',
    syncEnabled: true,
    simulationMode: true,
    autoSyncInterval: 30,
    cronSecret: 'san_fingerspot_cron_key_2026',
    lastSyncAt: null,
    lastSyncStatus: 'NO_DATA',
    lastSyncMessage: 'Belum pernah disinkronkan',
    lastSyncCount: 0,
  })
  const [loadingFingerspot, setLoadingFingerspot] = useState(false)
  const [savingFingerspot, setSavingFingerspot] = useState(false)
  const [syncingFingerspot, setSyncingFingerspot] = useState(false)
  const [testingConnection, setTestingConnection] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [showToken, setShowToken] = useState(false)
  const [copiedCron, setCopiedCron] = useState(false)
  const [copiedCronParam, setCopiedCronParam] = useState(false)

  // Fingerspot Multi-Device Management State
  const [devices, setDevices] = useState([])
  const [loadingDevices, setLoadingDevices] = useState(false)
  const [showDeviceModal, setShowDeviceModal] = useState(false)
  const [editingDevice, setEditingDevice] = useState(null)
  const [deviceForm, setDeviceForm] = useState({
    deviceName: '',
    deviceSn: '',
    cloudId: '',
    apiToken: '',
    apiUrl: 'https://developer.fingerspot.io/api',
    locationLabel: 'Gudang',
    isActive: true,
    sortOrder: 1,
  })
  const [savingDevice, setSavingDevice] = useState(false)
  const [testingDeviceId, setTestingDeviceId] = useState(null)
  const [deviceTestResults, setDeviceTestResults] = useState({})
  const [modalTesting, setModalTesting] = useState(false)
  const [modalTestResult, setModalTestResult] = useState(null)
  const [showDeviceToken, setShowDeviceToken] = useState(false)

  // Geofencing Target Locations State
  const storeEmployees = useEmployeeStore((s) => s.employees)
  const updateEmployee = useEmployeeStore((s) => s.updateEmployee)
  const [targets, setTargets] = useState([])
  const [loadingTargets, setLoadingTargets] = useState(false)
  const [targetSearch, setTargetSearch] = useState('')
  const [employees, setEmployees] = useState([])
  const [toastMsg, setToastMsg] = useState(null)

  // Fingerspot PIN Employee Mapping State
  const [pinSearch, setPinSearch] = useState('')
  const [pinFilterStatus, setPinFilterStatus] = useState('all') // 'all' | 'mapped' | 'unmapped'
  const [pinFilterLocation, setPinFilterLocation] = useState('all')
  const [pinInputs, setPinInputs] = useState({})
  const [savingPinId, setSavingPinId] = useState(null)
  const [pinFeedback, setPinFeedback] = useState({})
  const [importingPin, setImportingPin] = useState(false)
  const [pinPage, setPinPage] = useState(1)
  const pinFileInputRef = useRef(null)

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 4000)
  }

  // Merge API employees with Zustand store employees so dropdown is always populated
  const availableEmployees = (() => {
    const map = new Map()
    ;(storeEmployees || []).forEach((emp) => {
      if (emp?.id) map.set(String(emp.id), emp)
    })
    ;(employees || []).forEach((emp) => {
      if (emp?.id) map.set(String(emp.id), emp)
    })
    return Array.from(map.values()).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    )
  })()

  // Modal Target Create / Edit
  const [showTargetModal, setShowTargetModal] = useState(false)
  const [savingTarget, setSavingTarget] = useState(false)
  const [geocodingLoading, setGeocodingLoading] = useState(false)
  const [targetForm, setTargetForm] = useState({
    id: null,
    code: '',
    name: '',
    type: 'sales_distributor',
    employeeId: '',
    employeeName: '',
    distributorName: '',
    address: '',
    city: '',
    province: '',
    latitude: '',
    longitude: '',
    radiusMeters: 300,
    active: true,
    notes: '',
  })

  // Bulk Upload / Import Modal State
  const [showImportModal, setShowImportModal] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [parsedRows, setParsedRows] = useState([])
  const [importErrors, setImportErrors] = useState([])
  const [importMode, setImportMode] = useState('upsert') // 'upsert' | 'insert_only' | 'replace_all'
  const [isImporting, setIsImporting] = useState(false)
  const fileInputRef = useRef(null)

  // Modal Rules Create / Edit
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [locationCode, setLocationCode] = useState('')
  const [locationName, setLocationName] = useState('')
  const [workDays, setWorkDays] = useState('Senin - Jumat')
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(0) // Default 0 menit
  const [rewardAmount, setRewardAmount] = useState(200000)
  const [rewardCriteria, setRewardCriteria] = useState('Reward Kehadiran didapatkan jika dalam periode cut off tidak ada Telat, Casual Leave, Cuti, Sick Leave, izin setengah hari (full attandance)')
  const [active, setActive] = useState(true)

  // Dynamic schedules & penalties
  const [schedules, setSchedules] = useState([
    { day: 'Senin - Jumat', startTime: '09:00', endTime: '18:00', breakMinutes: 60, isOff: false },
    { day: 'Sabtu', startTime: '00:00', endTime: '00:00', breakMinutes: 0, isOff: true },
  ])
  const [latePenalties, setLatePenalties] = useState([
    { min: 1, max: 10, amount: 10000, deductionType: 'fixed', salaryFraction: 0, label: '1 - 10 Menit : 10.000' },
    { min: 11, max: 20, amount: 20000, deductionType: 'fixed', salaryFraction: 0, label: '11 - 20 Menit : 20.000' },
    { min: 21, max: 9999, amount: 0, deductionType: 'half_day_salary', salaryFraction: 0.5, label: 'Lebih dari 20 Menit tanpa pemberitahuan : Gaji Setengah Hari' },
  ])

  // Fetch all configs
  const fetchConfigs = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/settings/work-location')
      const data = await res.json()
      if (data.success) {
        setConfigs(data.configs || [])
      }
    } catch (err) {
      console.error('Error fetching work location configs:', err)
    } finally {
      setLoading(false)
    }
  }

  // Fetch all targets (HO & Area Sales Distributors)
  const fetchTargets = async () => {
    try {
      setLoadingTargets(true)
      const res = await fetch('/api/work-locations/targets?active=false')
      const data = await res.json()
      if (data.success) {
        setTargets(data.targets || [])
      }
    } catch (err) {
      console.error('Error fetching targets:', err)
    } finally {
      setLoadingTargets(false)
    }
  }

  // Fetch all employees for dropdown
  const fetchEmployees = async () => {
    try {
      const res = await fetch('/api/employees?limit=500')
      const data = await res.json()
      if (Array.isArray(data)) {
        setEmployees(data)
      } else if (Array.isArray(data?.employees)) {
        setEmployees(data.employees)
      }
    } catch (err) {}
  }

  useEffect(() => {
    fetchConfigs()
    fetchTargets()
    fetchEmployees()
  }, [])

  // Fingerspot API Handlers
  const fetchFingerspotSettings = async () => {
    try {
      setLoadingFingerspot(true)
      const res = await fetch('/api/attendance/fingerspot/settings')
      const data = await res.json()
      if (data.success && data.data) {
        setFingerspotSettings(data.data)
      }
    } catch (err) {
      console.error('Error fetching fingerspot settings:', err)
    } finally {
      setLoadingFingerspot(false)
    }
  }

  const handleSaveFingerspotSettings = async (e) => {
    if (e) e.preventDefault()
    try {
      setSavingFingerspot(true)
      const res = await fetch('/api/attendance/fingerspot/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', ...fingerspotSettings }),
      })
      const data = await res.json()
      if (data.success) {
        showToast('✅ Pengaturan Fingerspot berhasil disimpan!')
        setFingerspotSettings(data.data)
      } else {
        alert(data.error || 'Gagal menyimpan pengaturan Fingerspot')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat menyimpan pengaturan')
    } finally {
      setSavingFingerspot(false)
    }
  }

  const handleTestFingerspotConnection = async () => {
    try {
      setTestingConnection(true)
      setTestResult(null)
      const res = await fetch('/api/attendance/fingerspot/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test_connection', ...fingerspotSettings }),
      })
      const data = await res.json()
      setTestResult(data)
    } catch (err) {
      setTestResult({ success: false, error: `Kesalahan jaringan: ${err.message}` })
    } finally {
      setTestingConnection(false)
    }
  }

  // Fingerspot Devices Handlers
  const fetchFingerspotDevices = async () => {
    try {
      setLoadingDevices(true)
      const res = await fetch('/api/attendance/fingerspot/devices')
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setDevices(data.data)
      }
    } catch (err) {
      console.error('Error fetching fingerspot devices:', err)
    } finally {
      setLoadingDevices(false)
    }
  }

  const handleOpenAddDevice = () => {
    setEditingDevice(null)
    setDeviceForm({
      deviceName: '',
      deviceSn: '',
      cloudId: '',
      apiToken: '',
      apiUrl: 'https://developer.fingerspot.io/api',
      locationLabel: 'Gudang',
      isActive: true,
      sortOrder: (devices.length || 0) + 1,
    })
    setModalTestResult(null)
    setShowDeviceModal(true)
  }

  const handleOpenEditDevice = (dev) => {
    setEditingDevice(dev)
    setDeviceForm({
      deviceName: dev.deviceName || '',
      deviceSn: dev.deviceSn || '',
      cloudId: dev.cloudId || '',
      apiToken: dev.apiToken || '',
      apiUrl: dev.apiUrl || 'https://developer.fingerspot.io/api',
      locationLabel: dev.locationLabel || 'Gudang',
      isActive: dev.isActive !== undefined ? dev.isActive : true,
      sortOrder: dev.sortOrder || 1,
    })
    setModalTestResult(null)
    setShowDeviceModal(true)
  }

  const handleSaveDevice = async (e) => {
    if (e) e.preventDefault()
    if (!deviceForm.cloudId || !deviceForm.apiToken) {
      alert('Cloud ID dan API Token (Bearer) wajib diisi.')
      return
    }

    try {
      setSavingDevice(true)
      const isEdit = Boolean(editingDevice?.id)
      const url = '/api/attendance/fingerspot/devices'
      const method = isEdit ? 'PUT' : 'POST'
      const payload = isEdit ? { id: editingDevice.id, ...deviceForm } : deviceForm

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        showToast(`✅ ${data.message}`)
        setShowDeviceModal(false)
        await fetchFingerspotDevices()
      } else {
        alert(data.error || 'Gagal menyimpan data perangkat')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat menyimpan perangkat')
    } finally {
      setSavingDevice(false)
    }
  }

  const handleDeleteDevice = async (id, name) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus perangkat "${name}"?`)) return
    try {
      const res = await fetch(`/api/attendance/fingerspot/devices?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (data.success) {
        showToast(`✅ ${data.message}`)
        await fetchFingerspotDevices()
      } else {
        alert(data.error || 'Gagal menghapus perangkat')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat menghapus perangkat')
    }
  }

  const handleToggleDeviceActive = async (id, currentStatus) => {
    try {
      const res = await fetch('/api/attendance/fingerspot/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle', id, isActive: !currentStatus }),
      })
      const data = await res.json()
      if (data.success) {
        showToast(data.message)
        await fetchFingerspotDevices()
      } else {
        alert(data.error || 'Gagal mengubah status perangkat')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat mengubah status perangkat')
    }
  }

  const handleTestSingleDevice = async (dev) => {
    try {
      setTestingDeviceId(dev.id)
      setDeviceTestResults((prev) => ({ ...prev, [dev.id]: null }))
      const res = await fetch('/api/attendance/fingerspot/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', ...dev }),
      })
      const data = await res.json()
      setDeviceTestResults((prev) => ({ ...prev, [dev.id]: data }))
    } catch (err) {
      setDeviceTestResults((prev) => ({
        ...prev,
        [dev.id]: { success: false, error: `Kesalahan jaringan: ${err.message}` },
      }))
    } finally {
      setTestingDeviceId(null)
    }
  }

  const handleTestModalDevice = async () => {
    if (!deviceForm.cloudId || !deviceForm.apiToken) {
      alert('Cloud ID dan API Token harus diisi terlebih dahulu untuk diuji.')
      return
    }
    try {
      setModalTesting(true)
      setModalTestResult(null)
      const res = await fetch('/api/attendance/fingerspot/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', ...deviceForm }),
      })
      const data = await res.json()
      setModalTestResult(data)
    } catch (err) {
      setModalTestResult({ success: false, error: `Kesalahan jaringan: ${err.message}` })
    } finally {
      setModalTesting(false)
    }
  }

  const handleSyncFingerspotNow = async () => {
    try {
      setSyncingFingerspot(true)
      const today = new Date().toISOString().split('T')[0]
      const res = await fetch('/api/attendance/fingerspot/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: today,
          endDate: today,
          forceMock: false,
        }),
      })
      const data = await res.json()
      if (data.success) {
        showToast(`✅ ${data.message}`)
        await Promise.all([fetchFingerspotSettings(), fetchFingerspotDevices()])
      } else {
        alert(data.error || 'Gagal sinkronisasi data Fingerspot')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat sinkronisasi')
    } finally {
      setSyncingFingerspot(false)
    }
  }

  // Fingerspot PIN Employee Mapping Handlers
  const handleSavePin = async (empId) => {
    const currentEmp = (storeEmployees || []).find((e) => e.id === empId)
    const pinVal = (
      pinInputs[empId] !== undefined
        ? pinInputs[empId]
        : (currentEmp?.fingerspotPin || '')
    ).trim()

    try {
      setSavingPinId(empId)
      await updateEmployee(empId, { fingerspotPin: pinVal })
      setPinFeedback((prev) => ({ ...prev, [empId]: 'saved' }))
      showToast(`PIN Fingerspot untuk ${currentEmp?.name || 'karyawan'} berhasil disimpan!`)
      setTimeout(() => {
        setPinFeedback((prev) => {
          const next = { ...prev }
          delete next[empId]
          return next
        })
      }, 2500)
    } catch (err) {
      console.error(err)
      alert('Gagal menyimpan PIN: ' + err.message)
    } finally {
      setSavingPinId(null)
    }
  }

  const handleExportPinMapping = () => {
    const rows = (storeEmployees || []).map((emp) => ({
      'ID Karyawan': emp.id,
      'NIK': emp.nik || '',
      'Nama Karyawan': emp.name || '',
      'Departemen': emp.dept || '',
      'Lokasi Kerja': emp.location || '',
      'PIN Mesin Fingerspot': emp.fingerspotPin || '',
      'Status Mapping': emp.fingerspotPin ? 'Terpetakan' : 'Belum Terpetakan',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'PIN Fingerspot')
    XLSX.writeFile(
      wb,
      `Template_PIN_Fingerspot_${new Date().toISOString().slice(0, 10)}.xlsx`
    )
  }

  const handleImportPinMapping = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setImportingPin(true)
      const data = await file.arrayBuffer()
      const wb = XLSX.read(data, { type: 'array' })
      const ws = wb.Sheets[wb.SheetNames[0]]
      const json = XLSX.utils.sheet_to_json(ws, { defval: '' })

      if (!json || json.length === 0) {
        alert('File Excel/CSV kosong')
        return
      }

      let updatedCount = 0
      for (const row of json) {
        const rawNik = String(row['NIK'] || row['nik'] || row['Nik'] || '').trim().toLowerCase()
        const rawId = Number(row['ID Karyawan'] || row['ID'] || row['id'])
        const rawName = String(row['Nama Karyawan'] || row['Nama'] || row['nama'] || '').trim().toLowerCase()
        const pin = String(
          row['PIN Mesin Fingerspot'] ||
          row['PIN'] ||
          row['pin'] ||
          row['fingerspot_pin'] ||
          row['fingerspotPin'] ||
          ''
        ).trim()

        if (!pin) continue

        const targetEmp = (storeEmployees || []).find(
          (e) =>
            (rawNik && String(e.nik || '').trim().toLowerCase() === rawNik) ||
            (rawId && e.id === rawId) ||
            (rawName && String(e.name || '').trim().toLowerCase() === rawName)
        )

        if (targetEmp) {
          await updateEmployee(targetEmp.id, { fingerspotPin: pin })
          updatedCount++
        }
      }

      showToast(`✅ Berhasil mengimpor dan memetakan ${updatedCount} PIN Fingerspot karyawan!`)
    } catch (err) {
      console.error(err)
      alert('Gagal memproses file import: ' + err.message)
    } finally {
      setImportingPin(false)
      if (pinFileInputRef.current) pinFileInputRef.current.value = ''
    }
  }

  useEffect(() => {
    if (activeTab === 'fingerspot') {
      fetchFingerspotSettings()
      fetchFingerspotDevices()
    }
  }, [activeTab])

  // Geocoding handler
  const handleGeocode = async (addressQuery) => {
    if (!addressQuery) {
      alert('Silakan masukkan alamat atau kota distributor terlebih dahulu')
      return
    }
    try {
      setGeocodingLoading(true)
      const res = await fetch('/api/work-locations/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: addressQuery }),
      })
      const data = await res.json()
      if (data.success) {
        setTargetForm((prev) => ({
          ...prev,
          latitude: data.latitude,
          longitude: data.longitude,
        }))
        showToast(`✅ Koordinat ditemukan: ${data.latitude}, ${data.longitude}`)
      } else {
        alert(data.error || 'Lokasi tidak ditemukan. Coba tambahkan nama kota/kecamatan.')
      }
    } catch (err) {
      alert('Gagal menghubungi layanan geocoding peta')
    } finally {
      setGeocodingLoading(false)
    }
  }

  // Ambil koordinat GPS dari perangkat saat ini
  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      alert('Browser Anda tidak mendukung fitur Geolocation GPS')
      return
    }
    setGeocodingLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setTargetForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }))
        setGeocodingLoading(false)
        showToast(`📍 Koordinat GPS saat ini berhasil diambil (${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)})`)
      },
      (err) => {
        setGeocodingLoading(false)
        alert('Gagal mengambil lokasi GPS: ' + (err.message || 'Pastikan izin lokasi browser aktif'))
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  // Open Create Target Modal
  const handleOpenTargetCreate = (type = 'sales_distributor') => {
    setTargetForm({
      id: null,
      code: type === 'head_office' ? 'HO-MAIN' : `DIST-${String(targets.length + 1).padStart(2, '0')}`,
      name: type === 'head_office' ? 'Head Office (HO)' : '',
      type,
      employeeId: '',
      employeeName: '',
      distributorName: '',
      address: '',
      city: '',
      province: '',
      latitude: '',
      longitude: '',
      radiusMeters: 300,
      active: true,
      notes: '',
    })
    setShowTargetModal(true)
  }

  // Open Edit Target Modal
  const handleOpenTargetEdit = (target) => {
    const existingHo =
      target.type === 'head_office' && !target.id
        ? targets.find((t) => t.type === 'head_office')
        : null
    const resolvedId = target.id || existingHo?.id || null

    setTargetForm({
      id: resolvedId,
      code: target.code || existingHo?.code || (target.type === 'head_office' ? 'HO-MAIN' : ''),
      name: target.name || (target.type === 'head_office' ? 'Head Office (HO)' : ''),
      type: target.type || 'sales_distributor',
      employeeId: target.employeeId ? String(target.employeeId) : '',
      employeeName: target.employeeName || '',
      distributorName: target.distributorName || '',
      address: target.address || '',
      city: target.city || '',
      province: target.province || '',
      latitude: target.latitude !== undefined ? target.latitude : '',
      longitude: target.longitude !== undefined ? target.longitude : '',
      radiusMeters: target.radiusMeters || 300,
      active: target.active !== undefined ? target.active : true,
      notes: target.notes || '',
    })
    setShowTargetModal(true)
  }

  // Save Target Location
  const handleSaveTarget = async (e) => {
    e.preventDefault()

    const resolvedName = (
      targetForm.name ||
      targetForm.distributorName ||
      (targetForm.type === 'head_office' ? 'Head Office (HO)' : '')
    ).trim()

    const latNum = parseFloat(String(targetForm.latitude).replace(',', '.'))
    const lngNum = parseFloat(String(targetForm.longitude).replace(',', '.'))

    if (!resolvedName || Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      alert('Nama lokasi/distributor, latitude, dan longitude wajib diisi dengan format angka yang benar')
      return
    }

    try {
      setSavingTarget(true)

      // Jika tipe head_office namun targetForm.id kosong, cek apakah sudah ada record head_office di database
      let targetId = targetForm.id
      if (!targetId && targetForm.type === 'head_office') {
        const existingHo = targets.find((t) => t.type === 'head_office')
        if (existingHo?.id) targetId = existingHo.id
      }

      const url = targetId
        ? `/api/work-locations/targets/${targetId}`
        : '/api/work-locations/targets'
      const method = targetId ? 'PUT' : 'POST'

      const payload = {
        ...targetForm,
        id: targetId,
        name: resolvedName,
        distributorName:
          targetForm.type === 'head_office'
            ? resolvedName
            : targetForm.distributorName || resolvedName,
        latitude: latNum,
        longitude: lngNum,
        radiusMeters: Number(targetForm.radiusMeters) || 300,
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (data.success) {
        setShowTargetModal(false)
        await fetchTargets()
        showToast(
          targetId
            ? `✅ Titik lokasi "${resolvedName}" berhasil diperbarui!`
            : `✅ Titik lokasi baru "${resolvedName}" berhasil ditambahkan!`
        )
      } else {
        alert(data.error || 'Gagal menyimpan target lokasi')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat menyimpan titik lokasi')
    } finally {
      setSavingTarget(false)
    }
  }

  // Delete Target Location
  const handleDeleteTarget = async (id, name) => {
    if (!confirm(`Hapus titik lokasi distributor "${name}"?`)) return
    try {
      const res = await fetch(`/api/work-locations/targets/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        fetchTargets()
      } else {
        alert(data.error || 'Gagal menghapus lokasi')
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Bulk Upload & Export Titik Distributor Area Sales ──────────
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        'Kode Lokasi': 'DIST-01',
        'Nama Karyawan Sales': 'Rini Indriani',
        'Nama Distributor': 'PT Rezeki Kita',
        'Alamat Kantor': 'Jln. A Yani Km 14,5 Samping Bank BRI, Kel. Gambut, Kec. Gambut',
        'Kota': 'Banjarmasin / Gambut',
        'Provinsi': 'Kalimantan Selatan',
        'Latitude': -3.4047,
        'Longitude': 114.6706,
        'Radius (Meter)': 300,
        'Status Aktif': 'Ya',
        'Catatan': 'Distributor Area Sales Kalimantan Selatan',
      },
      {
        'Kode Lokasi': 'DIST-02',
        'Nama Karyawan Sales': 'Dedi Irawan',
        'Nama Distributor': 'CV Sinar Abadi',
        'Alamat Kantor': 'Jl. Raya Darmo No. 45',
        'Kota': 'Surabaya',
        'Provinsi': 'Jawa Timur',
        'Latitude': -7.2891,
        'Longitude': 112.7383,
        'Radius (Meter)': 300,
        'Status Aktif': 'Ya',
        'Catatan': 'Distributor Area Surabaya',
      },
    ]

    const ws = XLSX.utils.json_to_sheet(templateData)
    ws['!cols'] = [
      { wch: 14 },
      { wch: 22 },
      { wch: 25 },
      { wch: 45 },
      { wch: 20 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 35 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template Distributor')
    XLSX.writeFile(wb, 'Template_Titik_Distributor_Sales.xlsx')
  }

  const handleDownloadCsvTemplate = () => {
    const csvContent =
      'Kode Lokasi,Nama Karyawan Sales,Nama Distributor,Alamat Kantor,Kota,Provinsi,Latitude,Longitude,Radius (Meter),Status Aktif,Catatan\n' +
      'DIST-01,Rini Indriani,PT Rezeki Kita,"Jln. A Yani Km 14,5 Samping Bank BRI, Kel. Gambut, Kec. Gambut",Banjarmasin / Gambut,Kalimantan Selatan,-3.4047,114.6706,300,Ya,Distributor Area Sales Kalimantan Selatan\n' +
      'DIST-02,Dedi Irawan,CV Sinar Abadi,Jl. Raya Darmo No. 45,Surabaya,Jawa Timur,-7.2891,112.7383,300,Ya,Distributor Area Surabaya\n'

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'Template_Titik_Distributor_Sales.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleExportExcel = () => {
    const salesTargets = targets.filter((t) => t.type === 'sales_distributor')
    if (salesTargets.length === 0) {
      alert('Tidak ada data distributor sales untuk diexport.')
      return
    }

    const exportData = salesTargets.map((t, idx) => ({
      'Kode Lokasi': t.code || `DIST-${String(idx + 1).padStart(2, '0')}`,
      'Nama Karyawan Sales': t.employeeName || '',
      'Nama Distributor': t.distributorName || t.name || '',
      'Alamat Kantor': t.address || '',
      'Kota': t.city || '',
      'Provinsi': t.province || '',
      'Latitude': t.latitude,
      'Longitude': t.longitude,
      'Radius (Meter)': t.radiusMeters || 300,
      'Status Aktif': t.active ? 'Ya' : 'Tidak',
      'Catatan': t.notes || '',
    }))

    const ws = XLSX.utils.json_to_sheet(exportData)
    ws['!cols'] = [
      { wch: 14 },
      { wch: 22 },
      { wch: 25 },
      { wch: 45 },
      { wch: 20 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 35 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Distributor Sales')
    const dateStr = new Date().toISOString().split('T')[0]
    XLSX.writeFile(wb, `Data_Titik_Distributor_Area_Sales_${dateStr}.xlsx`)
  }

  const handleExportCsv = () => {
    const salesTargets = targets.filter((t) => t.type === 'sales_distributor')
    if (salesTargets.length === 0) {
      alert('Tidak ada data distributor sales untuk diexport.')
      return
    }

    const header = [
      'Kode Lokasi',
      'Nama Karyawan Sales',
      'Nama Distributor',
      'Alamat Kantor',
      'Kota',
      'Provinsi',
      'Latitude',
      'Longitude',
      'Radius (Meter)',
      'Status Aktif',
      'Catatan',
    ]

    const rows = salesTargets.map((t, idx) => [
      t.code || `DIST-${String(idx + 1).padStart(2, '0')}`,
      `"${(t.employeeName || '').replace(/"/g, '""')}"`,
      `"${(t.distributorName || t.name || '').replace(/"/g, '""')}"`,
      `"${(t.address || '').replace(/"/g, '""')}"`,
      `"${(t.city || '').replace(/"/g, '""')}"`,
      `"${(t.province || '').replace(/"/g, '""')}"`,
      t.latitude,
      t.longitude,
      t.radiusMeters || 300,
      t.active ? 'Ya' : 'Tidak',
      `"${(t.notes || '').replace(/"/g, '""')}"`,
    ])

    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const dateStr = new Date().toISOString().split('T')[0]
    link.setAttribute('download', `Data_Titik_Distributor_Area_Sales_${dateStr}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportFile(file)
    setImportErrors([])
    setParsedRows([])

    try {
      const data = await file.arrayBuffer()
      const wb = XLSX.read(data, { type: 'array' })
      const firstSheetName = wb.SheetNames[0]
      const ws = wb.Sheets[firstSheetName]
      const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })

      if (rows.length === 0) {
        setImportErrors(['File Excel/CSV kosong atau tidak memiliki baris data.'])
        return
      }

      const existingSales = targets.filter((t) => t.type === 'sales_distributor')
      const existingCodeSet = new Set(existingSales.map((t) => (t.code || '').toUpperCase()))
      const existingPairSet = new Set(
        existingSales.map((t) => `${t.employeeName || ''}___${t.distributorName || t.name}`.trim().toLowerCase())
      )

      const validationErrors = []
      const processed = rows.map((row, idx) => {
        const rowNum = idx + 2

        const code = String(row['Kode Lokasi'] || row['Kode'] || row['code'] || '').trim()
        const employeeName = String(row['Nama Karyawan Sales'] || row['Nama Karyawan'] || row['employeeName'] || '').trim()
        const distributorName = String(row['Nama Distributor'] || row['Distributor'] || row['distributorName'] || row['Nama Titik'] || row['name'] || '').trim()
        const address = String(row['Alamat Kantor'] || row['Alamat'] || row['address'] || '').trim()
        const city = String(row['Kota'] || row['Kota / Kabupaten'] || row['city'] || '').trim()
        const province = String(row['Provinsi'] || row['province'] || '').trim()
        const rawLat = String(row['Latitude'] || row['lat'] || '').replace(',', '.').trim()
        const rawLng = String(row['Longitude'] || row['lng'] || row['long'] || '').replace(',', '.').trim()
        const rawRadius = row['Radius (Meter)'] || row['Radius'] || row['radiusMeters'] || 300
        const rawActive = String(row['Status Aktif'] || row['Status'] || row['active'] || 'Ya').trim().toLowerCase()
        const notes = String(row['Catatan'] || row['notes'] || '').trim()

        const latNum = parseFloat(rawLat)
        const lngNum = parseFloat(rawLng)
        const radiusNum = parseInt(rawRadius, 10) || 300
        const isActive = rawActive === 'ya' || rawActive === 'true' || rawActive === '1' || rawActive === 'yes'

        const rowErrors = []
        if (!distributorName) rowErrors.push('Nama distributor kosong')
        if (isNaN(latNum) || latNum < -90 || latNum > 90) rowErrors.push(`Latitude tidak valid: ${rawLat}`)
        if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) rowErrors.push(`Longitude tidak valid: ${rawLng}`)

        if (rowErrors.length > 0) {
          validationErrors.push(`Baris ${rowNum}: ${rowErrors.join(', ')}`)
        }

        const isUpdate = (code && existingCodeSet.has(code.toUpperCase())) ||
          existingPairSet.has(`${employeeName}___${distributorName}`.trim().toLowerCase())

        return {
          _rowNum: rowNum,
          _isValid: rowErrors.length === 0,
          _errorMsg: rowErrors.join(', '),
          _actionType: isUpdate ? 'update' : 'new',
          code,
          employeeName,
          distributorName,
          name: distributorName,
          address,
          city,
          province,
          latitude: isNaN(latNum) ? 0 : latNum,
          longitude: isNaN(lngNum) ? 0 : lngNum,
          radiusMeters: radiusNum,
          active: isActive,
          notes,
        }
      })

      setParsedRows(processed)
      setImportErrors(validationErrors)
    } catch (err) {
      console.error(err)
      setImportErrors([`Gagal membaca file: ${err.message}`])
    }
  }

  const handleExecuteBulkImport = async () => {
    const validRows = parsedRows.filter((r) => r._isValid)
    if (validRows.length === 0) {
      alert('Tidak ada baris data valid yang dapat disimpan.')
      return
    }

    if (importMode === 'replace_all') {
      const confirmReplace = confirm(
        '⚠️ PERINGATAN: Mode "Ganti Seluruh Data" akan menghapus SELURUH titik distributor sales lama dan menggantinya dengan isi file ini. Lanjutkan?'
      )
      if (!confirmReplace) return
    }

    try {
      setIsImporting(true)
      const res = await fetch('/api/work-locations/targets/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targets: validRows,
          mode: importMode,
        }),
      })

      const data = await res.json()
      if (data.success) {
        showToast(`✅ ${data.message}`)
        setShowImportModal(false)
        setParsedRows([])
        setImportFile(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        await fetchTargets()
      } else {
        alert(data.error || 'Gagal memproses upload massal.')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan saat upload.')
    } finally {
      setIsImporting(false)
    }
  }

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingId(null)
    setLocationCode('')
    setLocationName('')
    setWorkDays('Senin - Jumat')
    setGracePeriodMinutes(0)
    setRewardAmount(200000)
    setRewardCriteria('Reward Kehadiran didapatkan jika dalam periode cut off tidak ada Telat, Casual Leave, Cuti, Sick Leave, izin setengah hari (full attandance)')
    setActive(true)
    setSchedules([
      { day: 'Senin - Jumat', startTime: '09:00', endTime: '18:00', breakMinutes: 60, isOff: false },
      { day: 'Sabtu', startTime: '00:00', endTime: '00:00', breakMinutes: 0, isOff: true },
    ])
    setLatePenalties([
      { min: 1, max: 10, amount: 10000, deductionType: 'fixed', salaryFraction: 0, label: '1 - 10 Menit : 10.000' },
      { min: 11, max: 20, amount: 20000, deductionType: 'fixed', salaryFraction: 0, label: '11 - 20 Menit : 20.000' },
      { min: 21, max: 9999, amount: 0, deductionType: 'half_day_salary', salaryFraction: 0.5, label: 'Lebih dari 20 Menit tanpa pemberitahuan : Gaji Setengah Hari' },
    ])
    setShowModal(true)
  }

  // Open Edit Modal
  const handleOpenEdit = (cfg) => {
    setEditingId(cfg.id)
    setLocationCode(cfg.locationCode)
    setLocationName(cfg.locationName)
    setWorkDays(cfg.workDays)
    setGracePeriodMinutes(cfg.gracePeriodMinutes || 0)
    setRewardAmount(cfg.rewardAmount || 0)
    setRewardCriteria(cfg.rewardCriteria || '')
    setActive(cfg.active)
    setSchedules(Array.isArray(cfg.schedules) ? cfg.schedules : [])
    setLatePenalties(Array.isArray(cfg.latePenalties) ? cfg.latePenalties : [])
    setShowModal(true)
  }

  // Save Config
  const handleSave = async (e) => {
    e.preventDefault()
    if (!locationCode || !locationName) {
      alert('Kode lokasi dan nama lokasi wajib diisi')
      return
    }

    try {
      setSaving(true)
      const payload = {
        locationCode,
        locationName,
        workDays,
        gracePeriodMinutes: Number(gracePeriodMinutes),
        schedules,
        latePenalties,
        rewardAmount: Number(rewardAmount),
        rewardCriteria,
        active,
      }

      const url = editingId
        ? `/api/settings/work-location/${editingId}`
        : '/api/settings/work-location'
      const method = editingId ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (data.success) {
        setShowModal(false)
        fetchConfigs()
      } else {
        alert(data.error || 'Gagal menyimpan konfigurasi')
      }
    } catch (err) {
      console.error(err)
      alert('Terjadi kesalahan jaringan')
    } finally {
      setSaving(false)
    }
  }

  // Delete Config
  const handleDelete = async (id, name) => {
    if (!confirm(`Hapus konfigurasi aturan untuk lokasi "${name}"?`)) return
    try {
      const res = await fetch(`/api/settings/work-location/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        fetchConfigs()
      } else {
        alert(data.error || 'Gagal menghapus')
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Dynamic Schedule Helpers
  const addScheduleRow = () => {
    setSchedules([
      ...schedules,
      { day: 'Sabtu', startTime: '09:00', endTime: '15:00', breakMinutes: 60, isOff: false },
    ])
  }

  const updateScheduleRow = (idx, field, val) => {
    const updated = [...schedules]
    updated[idx] = { ...updated[idx], [field]: val }
    setSchedules(updated)
  }

  const removeScheduleRow = (idx) => {
    setSchedules(schedules.filter((_, i) => i !== idx))
  }

  // Dynamic Penalty Helpers
  const addPenaltyRow = () => {
    const last = latePenalties[latePenalties.length - 1]
    const nextMin = last ? Number(last.max) + 1 : 1
    const nextMax = nextMin + 15
    setLatePenalties([
      ...latePenalties,
      { min: nextMin, max: nextMax, amount: 25000, deductionType: 'fixed', salaryFraction: 0, label: `${nextMin} - ${nextMax} Menit : 25.000` },
    ])
  }

  const updatePenaltyRow = (idx, field, val) => {
    const updated = [...latePenalties]
    updated[idx] = { ...updated[idx], [field]: val }
    if (field === 'deductionType' && val === 'half_day_salary') {
      updated[idx].amount = 0
      updated[idx].salaryFraction = 0.5
      updated[idx].label = `> ${updated[idx].min - 1 || 20} Menit : Gaji Setengah Hari`
    }
    setLatePenalties(updated)
  }

  const removePenaltyRow = (idx) => {
    setLatePenalties(latePenalties.filter((_, i) => i !== idx))
  }

  const getLocationIcon = (code) => {
    const c = code.toLowerCase()
    if (c.includes('gudang') || c.includes('warehouse')) return <Warehouse className='w-5 h-5 text-amber-600' />
    if (c.includes('sales')) return <Briefcase className='w-5 h-5 text-blue-600' />
    if (c.includes('live')) return <Video className='w-5 h-5 text-rose-600' />
    return <Building2 className='w-5 h-5 text-teal-600' />
  }

  const getLocationAliasBadge = (code) => {
    const c = code.toLowerCase()
    if (c === 'sales') return <span className='text-[10px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded border border-blue-200'>Data Karyawan: Others</span>
    if (c === 'livestream') return <span className='text-[10px] bg-purple-50 text-purple-700 font-bold px-2 py-0.5 rounded border border-purple-200'>Data Karyawan: Manhattan</span>
    if (c === 'ho') return <span className='text-[10px] bg-teal-50 text-teal-700 font-bold px-2 py-0.5 rounded border border-teal-200'>Data Karyawan: Head Office</span>
    if (c === 'gudang') return <span className='text-[10px] bg-amber-50 text-amber-700 font-bold px-2 py-0.5 rounded border border-amber-200'>Data Karyawan: Gudang</span>
    return null
  }

  return (
    <div className='space-y-6 pb-12'>
      {/* Page Header */}
      <PageHeader
        icon='🏢'
        title='Konfigurasi Lokasi Kerja & Geofencing Presensi'
        subtitle='Manajemen aturan jam kerja, denda keterlambatan, koordinat Head Office, serta titik distributor Area Sales (Radius 300m).'
        actions={
          activeTab === 'rules' ? (
            <button
              onClick={handleOpenCreate}
              className='inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition cursor-pointer'
            >
              <Plus className='w-4 h-4' />
              Tambah Aturan Lokasi
            </button>
          ) : activeTab === 'geofencing' ? (
            <button
              onClick={() => handleOpenTargetCreate('sales_distributor')}
              className='inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition cursor-pointer'
            >
              <Plus className='w-4 h-4' />
              Tambah Titik Distributor
            </button>
          ) : (
            <button
              type='button'
              onClick={handleSyncFingerspotNow}
              disabled={syncingFingerspot}
              className='inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition disabled:opacity-50 cursor-pointer'
            >
              <RefreshCw className={`w-4 h-4 ${syncingFingerspot ? 'animate-spin' : ''}`} />
              {syncingFingerspot ? 'Sinkronisasi...' : 'Sync API Sekarang'}
            </button>
          )
        }
      />

      {/* Tab Navigation */}
      <div className='flex items-center flex-wrap gap-3 border-b border-gray-200 pb-3'>
        <button
          onClick={() => setActiveTab('rules')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl transition cursor-pointer ${
            activeTab === 'rules'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 bg-white border border-gray-200'
          }`}
        >
          <Clock className='w-4 h-4' />
          Aturan Jam Kerja, Toleransi & Denda
        </button>
        <button
          onClick={() => setActiveTab('geofencing')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl transition cursor-pointer ${
            activeTab === 'geofencing'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 bg-white border border-gray-200'
          }`}
        >
          <MapPin className='w-4 h-4' />
          Geofencing & Koordinat (HO & Area Sales)
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
              activeTab === 'geofencing' ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {targets.length || 23}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('fingerspot')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl transition cursor-pointer ${
            activeTab === 'fingerspot'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 bg-white border border-gray-200'
          }`}
        >
          <Fingerprint className='w-4 h-4' />
          Mesin Fingerspot (Gudang)
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
              fingerspotSettings.syncEnabled
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {fingerspotSettings.syncEnabled ? 'Aktif' : 'Nonaktif'}
          </span>
        </button>
      </div>

      {activeTab === 'rules' && (
        <>
          {/* Top StatCards */}
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-4'>
        <StatCard
          icon='📍'
          label='Total Bagian / Lokasi'
          value={`${configs.length} Bagian`}
          hint='HO, Area Sales, Gudang, Livestream'
          tone='brand'
        />
        <StatCard
          icon='⏱️'
          label='Toleransi Keterlambatan'
          value='0 Menit'
          hint='Dihitung mulai menit ke-1'
          tone='red'
        />
        <StatCard
          icon='🏆'
          label='Reward Kehadiran'
          value='Rp 200.000 / bln'
          hint='Full attendance (HO, Sales, Gudang)'
          tone='green'
        />
        <StatCard
          icon='⚡'
          label='Sistem Kalkulasi'
          value='Parameter-Driven'
          hint='Zero Hardcode ke Presensi & Payroll'
          tone='blue'
        />
      </div>

      {/* Grid of Location Cards */}
      <div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
        {loading ? (
          <div className='col-span-2 py-12 text-center text-sm text-gray-500'>
            Memuat konfigurasi lokasi...
          </div>
        ) : configs.length === 0 ? (
          <div className='col-span-2 py-12 text-center text-sm text-gray-500'>
            Belum ada konfigurasi lokasi kerja.
          </div>
        ) : (
          configs.map((cfg) => {
            const scheds = Array.isArray(cfg.schedules) ? cfg.schedules : []
            const penalties = Array.isArray(cfg.latePenalties) ? cfg.latePenalties : []

            return (
              <div
                key={cfg.id}
                className='flex flex-col justify-between rounded-3xl border border-gray-200/90 bg-white p-6 shadow-sm hover:shadow-md transition'
              >
                <div className='space-y-4'>
                  {/* Card Top */}
                  <div className='flex items-start justify-between'>
                    <div className='flex items-center gap-3'>
                      <div className='flex h-11 w-11 items-center justify-center rounded-2xl bg-gray-50 border border-gray-200/80 shadow-xs'>
                        {getLocationIcon(cfg.locationCode)}
                      </div>
                      <div>
                        <div className='flex items-center gap-2 flex-wrap'>
                          <h3 className='text-base font-bold text-gray-900'>{cfg.locationName}</h3>
                          <span className='rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] font-bold text-gray-600 uppercase'>
                            {cfg.locationCode}
                          </span>
                          {getLocationAliasBadge(cfg.locationCode)}
                        </div>
                        <p className='text-xs text-gray-500 mt-0.5 font-medium'>
                          {cfg.workDays}
                          {cfg.locationCode === 'gudang' && (
                            <span className='ml-2 inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200'>
                              Fingerprint (Fingerspot)
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className='flex items-center gap-2'>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          cfg.active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {cfg.active ? 'Aktif' : 'Non-Aktif'}
                      </span>
                    </div>
                  </div>

                  {/* Toleransi & Jam Kerja */}
                  <div className='rounded-2xl border border-gray-100 bg-gray-50/70 p-3.5 space-y-2 text-xs'>
                    <div className='flex items-center justify-between text-gray-700'>
                      <span className='font-semibold flex items-center gap-1.5'>
                        <Clock className='w-3.5 h-3.5 text-teal-600' />
                        Jadwal Jam Kerja Terparameterisasi:
                      </span>
                      <span className='font-bold text-red-600'>
                        Toleransi: {cfg.gracePeriodMinutes || 0} Menit
                      </span>
                    </div>

                    <div className='space-y-1.5 pt-1'>
                      {scheds.map((s, idx) => (
                        <div
                          key={idx}
                          className='flex items-center justify-between font-mono text-gray-800 bg-white px-3 py-1.5 rounded-lg border border-gray-200/60'
                        >
                          <span className='font-sans font-semibold text-gray-700'>{s.day || s.dayLabel}</span>
                          {s.isOff ? (
                            <span className='font-sans font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded'>Libur / Off</span>
                          ) : s.scheduleType === 'flexible_duration' ? (
                            <span className='font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded'>{s.note || `${s.durationHours || 4} Jam Live (dalam 24 Jam)`}</span>
                          ) : (
                            <span className='font-bold text-teal-800'>
                              {s.startTime} - {s.endTime}
                              {s.breakMinutes ? ` (Istirahat ${s.breakMinutes}m)` : ''}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tiering Denda Keterlambatan */}
                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-xs font-semibold text-gray-700'>
                      <span className='flex items-center gap-1.5 text-rose-700'>
                        <ShieldAlert className='w-3.5 h-3.5' />
                        Aturan Denda Keterlambatan Bertingkat:
                      </span>
                      <span className='text-[11px] text-gray-500 font-normal'>Dipotong Otomatis</span>
                    </div>

                    <div className='flex flex-wrap gap-1.5'>
                      {penalties.map((p, idx) => {
                        const isHalfDay = p.deductionType === 'half_day_salary'
                        let tone = isHalfDay ? 'bg-rose-100 text-rose-900 border-rose-300 font-bold' : 'bg-amber-50 text-amber-800 border-amber-200'

                        return (
                          <div
                            key={idx}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${tone}`}
                          >
                            <span>{p.label || `${p.min}-${p.max} mnt`}: </span>
                            {isHalfDay ? (
                              <span className='ml-1 text-rose-700 underline decoration-rose-400'>Gaji Setengah Hari</span>
                            ) : (
                              <strong className='font-bold ml-1'>Rp {Number(p.amount).toLocaleString('id-ID')}</strong>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Reward Kehadiran */}
                  {cfg.rewardAmount > 0 ? (
                    <div className='rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs'>
                      <div className='flex items-center justify-between text-emerald-900 font-bold'>
                        <span className='flex items-center gap-1.5'>
                          <Award className='w-4 h-4 text-emerald-600' />
                          Reward Kehadiran Penuh:
                        </span>
                        <span className='text-sm font-black text-emerald-700'>
                          Rp {cfg.rewardAmount.toLocaleString('id-ID')} / bln
                        </span>
                      </div>
                      {cfg.rewardCriteria && (
                        <p className='mt-1.5 text-[11px] text-emerald-800 leading-relaxed bg-white/60 p-2 rounded-lg border border-emerald-100'>
                          <strong>Catatan Syarat:</strong> {cfg.rewardCriteria}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className='rounded-2xl border border-gray-200/60 bg-gray-50 p-2.5 text-xs text-gray-500 flex items-center justify-between'>
                      <span>Reward Kehadiran:</span>
                      <span className='font-semibold text-gray-400'>Tidak ada</span>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className='flex items-center justify-end gap-2 border-t border-gray-100 pt-4 mt-5'>
                  <button
                    onClick={() => handleOpenEdit(cfg)}
                    className='inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-xs hover:bg-gray-50 hover:border-gray-300 transition'
                  >
                    <Edit2 className='w-3.5 h-3.5 text-teal-600' />
                    Edit Parameter
                  </button>
                  <button
                    onClick={() => handleDelete(cfg.id, cfg.locationName)}
                    className='inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 shadow-xs hover:bg-rose-50 hover:border-rose-300 transition'
                  >
                    <Trash2 className='w-3.5 h-3.5' />
                    Hapus
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
      </>
      )}

      {/* ── Toast Notification Banner ── */}
      {toastMsg && (
        <div className='rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center justify-between shadow-xs'>
          <span>{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className='text-emerald-600 hover:text-emerald-900'>
            <X className='w-4 h-4' />
          </button>
        </div>
      )}

      {/* ── TAB 2: GEOFENCING & TITIK LOKASI (HO & AREA SALES) ── */}
      {activeTab === 'geofencing' && (
        <div className='space-y-6'>
          {/* Top Geofencing StatCards */}
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-4'>
            <StatCard
              icon='📍'
              label='Total Titik Lokasi'
              value={`${targets.length} Titik`}
              hint={`1 Head Office + ${targets.filter((t) => t.type !== 'head_office').length} Distributor Sales`}
              tone='brand'
            />
            <StatCard
              icon='🎯'
              label='Radius Toleransi'
              value='300 Meter'
              hint='Batas maksimal geofencing absensi'
              tone='blue'
            />
            <StatCard
              icon='⚠️'
              label='Kebijakan Luar Radius'
              value='Mode B (Berperingatan)'
              hint='Wajib catatan dinas luar jika > 300m'
              tone='amber'
            />
            <StatCard
              icon='👥'
              label='Area Sales Terhubung'
              value={`${new Set(targets.filter(t => t.employeeId).map(t => t.employeeId)).size} Karyawan`}
              hint={`Dept: Sales Offline (${targets.filter((t) => t.type !== 'head_office').length} Titik)`}
              tone='green'
            />
          </div>

          {/* Head Office (HO) Static Target Card */}
          {(() => {
            const ho = targets.find((t) => t.type === 'head_office') || {
              type: 'head_office',
              code: 'HO-MAIN',
              name: 'Head Office (HO)',
              distributorName: 'Kantor Pusat Head Office',
              address: 'Jl. Terusan Bandengan Ruko Harmoni Mas Blok E No. 26, Pejagalan, Penjaringan, Jakarta Utara',
              city: 'Jakarta Utara',
              province: 'DKI Jakarta',
              latitude: -6.1373,
              longitude: 106.7840,
              radiusMeters: 300,
              active: true,
            }
            return (
              <div className='rounded-2xl border-2 border-teal-200 bg-gradient-to-r from-teal-50/80 via-white to-blue-50/50 p-5 shadow-xs'>
                <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-4'>
                  <div className='flex items-start gap-3.5'>
                    <div className='w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs'>
                      <Building2 className='w-6 h-6' />
                    </div>
                    <div>
                      <div className='flex items-center gap-2'>
                        <h3 className='font-bold text-gray-900 text-base'>{ho.name}</h3>
                        <span className='text-[10px] bg-teal-100 text-teal-800 font-bold px-2.5 py-0.5 rounded-full border border-teal-200'>
                          Pusat Head Office
                        </span>
                        <span className='text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full'>
                          Radius {ho.radiusMeters || 300}m
                        </span>
                      </div>
                      <p className='text-xs text-gray-600 mt-1 flex items-center gap-1.5'>
                        <MapPin className='w-3.5 h-3.5 text-gray-400 flex-shrink-0' />
                        {ho.address || 'Alamat kantor pusat HO belum diisi'}
                      </p>
                      <div className='flex items-center gap-4 mt-2 text-xs font-mono text-gray-500'>
                        <span>Latitude: <strong className='text-gray-800'>{ho.latitude}</strong></span>
                        <span>Longitude: <strong className='text-gray-800'>{ho.longitude}</strong></span>
                      </div>
                    </div>
                  </div>

                  <div className='flex items-center gap-2 flex-shrink-0'>
                    <a
                      href={`https://www.google.com/maps?q=${ho.latitude},${ho.longitude}`}
                      target='_blank'
                      rel='noreferrer'
                      className='inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition shadow-2xs'
                    >
                      <ExternalLink className='w-3.5 h-3.5 text-gray-500' />
                      Buka di Google Maps
                    </a>
                    <button
                      type='button'
                      onClick={() => handleOpenTargetEdit(ho)}
                      className='inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition shadow-2xs cursor-pointer'
                    >
                      <Edit2 className='w-3.5 h-3.5' />
                      Ubah Titik HO
                    </button>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Area Sales Distributors Management Table */}
          <div className='rounded-2xl border border-gray-200 bg-white shadow-xs overflow-hidden'>
            <div className='p-4 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-gray-50/50'>
              <div>
                <h3 className='font-bold text-gray-900 flex items-center gap-2'>
                  <Briefcase className='w-4 h-4 text-blue-600' />
                  Titik Lokasi Distributor Area Sales (20 Karyawan / 22 Titik)
                </h3>
                <p className='text-xs text-gray-500 mt-0.5'>
                  Presensi sales divalidasi geofencing terhadap titik kantor distributor yang ditugaskan (Mendukung multi-distributor).
                </p>
              </div>

              <div className='flex items-center flex-wrap gap-2'>
                <div className='relative'>
                  <Search className='w-4 h-4 text-gray-400 absolute left-3 top-2.5' />
                  <input
                    type='text'
                    value={targetSearch}
                    onChange={(e) => setTargetSearch(e.target.value)}
                    placeholder='Cari sales / distributor / kota...'
                    className='pl-9 pr-3.5 py-1.5 border border-gray-200 rounded-xl text-xs w-56 focus:outline-hidden focus:ring-2 focus:ring-teal-500 bg-white'
                  />
                </div>

                {/* Export Buttons */}
                <div className='flex items-center gap-1 border border-gray-300 rounded-xl bg-white p-0.5 shadow-2xs'>
                  <button
                    type='button'
                    onClick={handleExportExcel}
                    title='Export data distributor sales ke format Excel (.xlsx)'
                    className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-gray-700 hover:bg-gray-100 text-xs font-semibold transition cursor-pointer'
                  >
                    <Download className='w-3 h-3 text-emerald-600' />
                    Excel
                  </button>
                  <span className='w-px h-4 bg-gray-200'></span>
                  <button
                    type='button'
                    onClick={handleExportCsv}
                    title='Export data distributor sales ke format CSV (.csv)'
                    className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-gray-700 hover:bg-gray-100 text-xs font-semibold transition cursor-pointer'
                  >
                    <Download className='w-3 h-3 text-blue-600' />
                    CSV
                  </button>
                </div>

                {/* Upload CSV / Excel */}
                <button
                  type='button'
                  onClick={() => {
                    setShowImportModal(true)
                    setImportFile(null)
                    setParsedRows([])
                    setImportErrors([])
                  }}
                  title='Upload massal titik lokasi distributor dari file CSV / Excel'
                  className='inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer'
                >
                  <Upload className='w-3.5 h-3.5' />
                  Upload CSV / Excel
                </button>

                {/* Tambah Titik Manual */}
                <button
                  type='button'
                  onClick={() => handleOpenTargetCreate('sales_distributor')}
                  className='inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition shadow-2xs cursor-pointer'
                >
                  <Plus className='w-3.5 h-3.5' />
                  Tambah Titik
                </button>
              </div>
            </div>

            {/* Table */}
            <div className='overflow-x-auto'>
              <table className='w-full text-left border-collapse text-xs'>
                <thead>
                  <tr className='border-b border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-500 uppercase tracking-wider'>
                    <th className='py-3 px-4 w-12 text-center'>No</th>
                    <th className='py-3 px-4'>Karyawan Sales</th>
                    <th className='py-3 px-4'>Distributor & Kota</th>
                    <th className='py-3 px-4'>Alamat Kantor Distributor</th>
                    <th className='py-3 px-4'>Koordinat (Lat, Lng)</th>
                    <th className='py-3 px-4 text-center'>Radius</th>
                    <th className='py-3 px-4 text-center'>Status</th>
                    <th className='py-3 px-4 text-right'>Aksi</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-gray-100'>
                  {loadingTargets ? (
                    <tr>
                      <td colSpan={8} className='py-12 text-center text-gray-400'>
                        Memuat data titik distributor...
                      </td>
                    </tr>
                  ) : (() => {
                    const salesTargets = targets.filter((t) => t.type === 'sales_distributor')
                    const filtered = salesTargets.filter((t) => {
                      if (!targetSearch) return true
                      const s = targetSearch.toLowerCase()
                      return (
                        (t.employeeName || '').toLowerCase().includes(s) ||
                        (t.distributorName || '').toLowerCase().includes(s) ||
                        (t.name || '').toLowerCase().includes(s) ||
                        (t.city || '').toLowerCase().includes(s) ||
                        (t.address || '').toLowerCase().includes(s)
                      )
                    })

                    // Hitung jumlah distributor per employee
                    const empCounts = {}
                    salesTargets.forEach((t) => {
                      if (t.employeeId) empCounts[t.employeeId] = (empCounts[t.employeeId] || 0) + 1
                    })

                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={8} className='py-12 text-center text-gray-400'>
                            Tidak ada titik distributor yang cocok dengan pencarian.
                          </td>
                        </tr>
                      )
                    }

                    return filtered.map((t, idx) => {
                      const isMulti = t.employeeId && empCounts[t.employeeId] > 1
                      return (
                        <tr key={t.id} className='hover:bg-teal-50/20 transition'>
                          <td className='py-3 px-4 text-center text-gray-400 font-mono'>{idx + 1}</td>
                          <td className='py-3 px-4'>
                            <div className='flex items-center gap-2'>
                              <div className='w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] flex-shrink-0'>
                                {(t.employeeName || 'S').slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className='font-bold text-gray-900'>{t.employeeName || t.employee?.name || 'Belum Ditugaskan'}</p>
                                <div className='flex items-center gap-1.5 mt-0.5'>
                                  <span className='text-[10px] text-gray-400 font-mono'>ID: {t.employeeId || '-'}</span>
                                  {isMulti && (
                                    <span className='text-[9px] bg-purple-100 text-purple-700 font-bold px-1.5 py-0.2 rounded'>
                                      2 Distributor
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className='py-3 px-4'>
                            <p className='font-semibold text-gray-800'>{t.distributorName || t.name}</p>
                            <span className='inline-block text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md font-medium mt-0.5'>
                              {t.city || 'Nasional'}
                            </span>
                          </td>
                          <td className='py-3 px-4 max-w-xs'>
                            <p className='text-gray-600 line-clamp-2 leading-relaxed text-[11px]'>{t.address || '-'}</p>
                          </td>
                          <td className='py-3 px-4 font-mono text-[11px] text-gray-600'>
                            <div>Lat: <span className='text-gray-800'>{t.latitude}</span></div>
                            <div>Lng: <span className='text-gray-800'>{t.longitude}</span></div>
                          </td>
                          <td className='py-3 px-4 text-center'>
                            <span className='px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 font-semibold border border-teal-200 text-[10px]'>
                              {t.radiusMeters || 300}m
                            </span>
                          </td>
                          <td className='py-3 px-4 text-center'>
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              t.active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500'
                            }`}>
                              {t.active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className='py-3 px-4 text-right'>
                            <div className='flex items-center justify-end gap-1.5'>
                              <a
                                href={`https://www.google.com/maps?q=${t.latitude},${t.longitude}`}
                                target='_blank'
                                rel='noreferrer'
                                className='p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition'
                                title='Lihat Titik di Google Maps'
                              >
                                <ExternalLink className='w-4 h-4' />
                              </a>
                              <button
                                onClick={() => handleOpenTargetEdit(t)}
                                className='p-1.5 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition'
                                title='Edit Titik Distributor'
                              >
                                <Edit2 className='w-4 h-4' />
                              </button>
                              <button
                                onClick={() => handleDeleteTarget(t.id, t.distributorName || t.name)}
                                className='p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition'
                                title='Hapus Titik'
                              >
                                <Trash2 className='w-4 h-4' />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: MESIN FINGERSPOT (MULTI-DEVICE & GUDANG) ── */}
      {activeTab === 'fingerspot' && (
        <div className='space-y-6'>
          {/* Top Fingerspot StatCards */}
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-4'>
            <StatCard
              icon='⚡'
              label='Status Integrasi API'
              value={fingerspotSettings.syncEnabled ? 'Aktif Terhubung' : 'Nonaktif'}
              hint='Fingerspot.iO Cloud Sync'
              tone={fingerspotSettings.syncEnabled ? 'green' : 'amber'}
            />
            <StatCard
              icon='📡'
              label='Perangkat Mesin'
              value={`${devices.length} Perangkat`}
              hint={`${devices.filter((d) => d.isActive).length} Mesin Aktif Sinkronisasi`}
              tone='brand'
            />
            <StatCard
              icon='🔄'
              label='Waktu Sync Terakhir'
              value={
                fingerspotSettings.lastSyncAt
                  ? new Date(fingerspotSettings.lastSyncAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: 'short',
                    })
                  : 'Belum Ada'
              }
              hint={
                fingerspotSettings.lastSyncStatus === 'SUCCESS'
                  ? 'Sinkronisasi Berhasil'
                  : fingerspotSettings.lastSyncStatus === 'NO_DATA'
                  ? 'Tidak Ada Log Baru'
                  : fingerspotSettings.lastSyncStatus || 'Siap Sync'
              }
              tone={
                fingerspotSettings.lastSyncStatus === 'SUCCESS'
                  ? 'green'
                  : fingerspotSettings.lastSyncStatus === 'ERROR'
                  ? 'red'
                  : 'info'
              }
            />
            <StatCard
              icon='👥'
              label='Presensi Terproses'
              value={`${fingerspotSettings.lastSyncCount || 0} Data`}
              hint='Agregat Seluruh Mesin'
              tone='brand'
            />
          </div>

          {/* MAIN CARD: MANAJEMEN MULTI-DEVICE FINGERSPOT */}
          <div className='rounded-2xl border border-gray-200 bg-white p-6 shadow-xs'>
            <div className='flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 gap-3'>
              <div>
                <h3 className='font-bold text-gray-900 flex items-center gap-2'>
                  <Fingerprint className='w-5 h-5 text-teal-600' />
                  Daftar Perangkat Mesin Fingerspot Cloud
                </h3>
                <p className='text-xs text-gray-500 mt-1'>
                  Kelola hingga 5 perangkat mesin biometrik Fingerspot. Sistem akan menarik dan menggabungkan log scan dari seluruh mesin aktif secara simultan.
                </p>
              </div>

              <div className='flex items-center gap-2 flex-wrap'>
                <button
                  type='button'
                  onClick={handleOpenAddDevice}
                  className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition shadow-2xs cursor-pointer'
                >
                  <Plus className='w-3.5 h-3.5' />
                  Tambah Perangkat
                </button>

                <button
                  type='button'
                  onClick={handleSyncFingerspotNow}
                  disabled={syncingFingerspot}
                  className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-teal-300 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 transition shadow-2xs cursor-pointer disabled:opacity-50'
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingFingerspot ? 'animate-spin' : ''}`} />
                  {syncingFingerspot ? 'Menarik Seluruh Mesin...' : 'Sync Semua Mesin Sekarang'}
                </button>

                <Link
                  href="/hr/attendance"
                  className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-gray-700 text-xs font-semibold hover:bg-gray-100 transition shadow-2xs cursor-pointer'
                  title="Buka menu Upload Excel Fingerspot di modul Attendance"
                >
                  <Upload className='w-3.5 h-3.5' />
                  Upload Excel
                </Link>
              </div>
            </div>

            {/* Device Listing Table */}
            <div className='mt-5 overflow-x-auto rounded-xl border border-gray-200'>
              <table className='w-full text-left text-xs'>
                <thead className='bg-gray-50 text-gray-700 border-b border-gray-200 font-semibold'>
                  <tr>
                    <th className='py-3 px-3.5 text-center w-12'>No</th>
                    <th className='py-3 px-3.5'>Nama Mesin &amp; SN</th>
                    <th className='py-3 px-3.5'>Cloud ID &amp; Lokasi</th>
                    <th className='py-3 px-3.5'>API Token (Bearer)</th>
                    <th className='py-3 px-3.5 text-center'>Status Aktif</th>
                    <th className='py-3 px-3.5'>Status Sync Terakhir</th>
                    <th className='py-3 px-3.5 text-right'>Aksi</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-gray-100'>
                  {loadingDevices ? (
                    <tr>
                      <td colSpan={7} className='py-8 text-center text-gray-400'>
                        <Loader2 className='w-5 h-5 animate-spin mx-auto mb-2 text-teal-600' />
                        Memuat daftar perangkat Fingerspot...
                      </td>
                    </tr>
                  ) : devices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className='py-8 text-center text-gray-500'>
                        <p className='font-medium'>Belum ada perangkat Fingerspot terdaftar.</p>
                        <p className='text-[11px] text-gray-400 mt-1'>
                          Klik tombol &quot;+ Tambah Perangkat&quot; untuk menambahkan perangkat pertama Anda.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    devices.map((dev, idx) => {
                      const testRes = deviceTestResults[dev.id]
                      const isTestingThis = testingDeviceId === dev.id
                      const maskedToken = dev.apiToken
                        ? `${dev.apiToken.slice(0, 4)}••••••••${dev.apiToken.slice(-4)}`
                        : 'Belum diisi'

                      return (
                        <tr key={dev.id} className='hover:bg-gray-50/80 transition-colors'>
                          <td className='py-3 px-3.5 text-center font-bold text-gray-400'>{idx + 1}</td>
                          <td className='py-3 px-3.5'>
                            <div className='font-bold text-gray-900'>{dev.deviceName}</div>
                            <div className='flex items-center gap-1.5 mt-0.5'>
                              {dev.deviceSn ? (
                                <span className='font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded'>
                                  SN: {dev.deviceSn}
                                </span>
                              ) : (
                                <span className='text-[10px] text-gray-400 italic'>SN tidak ditentukan</span>
                              )}
                            </div>
                          </td>
                          <td className='py-3 px-3.5'>
                            <div className='font-mono font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded w-fit border border-teal-200/60'>
                              {dev.cloudId || '—'}
                            </div>
                            <div className='text-[11px] text-gray-500 mt-1 flex items-center gap-1'>
                              <MapPin className='w-3 h-3 text-gray-400' />
                              <span>{dev.locationLabel || 'Lokasi Umum'}</span>
                            </div>
                          </td>
                          <td className='py-3 px-3.5'>
                            <div className='font-mono text-gray-600 text-[11px] bg-gray-50 px-2 py-1 rounded border border-gray-200 w-fit'>
                              {maskedToken}
                            </div>
                            <div className='text-[10px] text-gray-400 mt-0.5 truncate max-w-[200px]'>
                              {dev.apiUrl}
                            </div>
                          </td>
                          <td className='py-3 px-3.5 text-center'>
                            <label className='relative inline-flex items-center cursor-pointer'>
                              <input
                                type='checkbox'
                                checked={dev.isActive}
                                onChange={() => handleToggleDeviceActive(dev.id, dev.isActive)}
                                className='sr-only peer'
                              />
                              <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600"></div>
                            </label>
                            <div className='text-[10px] font-semibold mt-0.5 text-gray-500'>
                              {dev.isActive ? (
                                <span className='text-emerald-600'>Aktif</span>
                              ) : (
                                <span className='text-gray-400'>Nonaktif</span>
                              )}
                            </div>
                          </td>
                          <td className='py-3 px-3.5'>
                            <div className='flex items-center gap-1.5'>
                              {dev.lastSyncStatus === 'SUCCESS' ? (
                                <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200'>
                                  <CheckCircle2 className='w-3 h-3' /> SUCCESS
                                </span>
                              ) : dev.lastSyncStatus === 'NO_DATA' ? (
                                <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200'>
                                  <Info className='w-3 h-3' /> NO DATA
                                </span>
                              ) : dev.lastSyncStatus === 'ERROR' ? (
                                <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200'>
                                  <AlertTriangle className='w-3 h-3' /> ERROR
                                </span>
                              ) : (
                                <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700'>
                                  STANDBY
                                </span>
                              )}
                              <span className='font-bold text-gray-700 text-[11px]'>
                                {dev.lastSyncCount || 0} log
                              </span>
                            </div>
                            <div className='text-[10px] text-gray-500 mt-1'>
                              {dev.lastSyncAt
                                ? new Date(dev.lastSyncAt).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : 'Belum sync'}
                            </div>
                            {dev.lastSyncMsg && dev.lastSyncStatus === 'ERROR' && (
                              <div className='text-[10px] text-rose-600 line-clamp-1 mt-0.5' title={dev.lastSyncMsg}>
                                {dev.lastSyncMsg}
                              </div>
                            )}

                            {/* Alert test result for this device */}
                            {testRes && (
                              <div
                                className={`mt-1.5 p-1.5 rounded text-[10px] flex items-center justify-between ${
                                  testRes.success
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                <span>{testRes.message || testRes.error}</span>
                                <button
                                  type='button'
                                  onClick={() =>
                                    setDeviceTestResults((prev) => ({ ...prev, [dev.id]: null }))
                                  }
                                  className='underline ml-2 cursor-pointer font-bold'
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </td>
                          <td className='py-3 px-3.5 text-right'>
                            <div className='flex items-center justify-end gap-1.5'>
                              <button
                                type='button'
                                onClick={() => handleTestSingleDevice(dev)}
                                disabled={isTestingThis}
                                className='p-1.5 rounded-lg border border-gray-200 hover:bg-teal-50 hover:text-teal-700 text-gray-600 transition cursor-pointer disabled:opacity-50'
                                title='Uji Koneksi Perangkat'
                              >
                                {isTestingThis ? (
                                  <Loader2 className='w-3.5 h-3.5 animate-spin text-teal-600' />
                                ) : (
                                  <CheckCircle2 className='w-3.5 h-3.5 text-teal-600' />
                                )}
                              </button>

                              <button
                                type='button'
                                onClick={() => handleOpenEditDevice(dev)}
                                className='p-1.5 rounded-lg border border-gray-200 hover:bg-blue-50 hover:text-blue-700 text-gray-600 transition cursor-pointer'
                                title='Edit Perangkat'
                              >
                                <Edit2 className='w-3.5 h-3.5 text-blue-600' />
                              </button>

                              <button
                                type='button'
                                onClick={() => handleDeleteDevice(dev.id, dev.deviceName)}
                                className='p-1.5 rounded-lg border border-gray-200 hover:bg-rose-50 hover:text-rose-700 text-gray-600 transition cursor-pointer'
                                title='Hapus Perangkat'
                              >
                                <Trash2 className='w-3.5 h-3.5 text-rose-600' />
                              </button>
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

          {/* CARD PENGATURAN GLOBAL & OTOMASI CRON */}
          <div className='rounded-2xl border border-gray-200 bg-white p-6 shadow-xs'>
            <div className='pb-4 border-b border-gray-100'>
              <h3 className='font-bold text-gray-900 flex items-center gap-2'>
                <Clock className='w-5 h-5 text-blue-600' />
                Pengaturan Global &amp; Otomasi Sinkronisasi
              </h3>
              <p className='text-xs text-gray-500 mt-1'>
                Pengaturan jadwal penarikan otomatis (interval crontab), mode pengujian data simulasi, dan otorisasi sistem.
              </p>
            </div>

            <form onSubmit={handleSaveFingerspotSettings} className='mt-5 space-y-4 text-xs'>
              {/* Toggle Sync Enabled */}
              <div className='flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-200'>
                <div>
                  <div className='font-bold text-gray-800 text-sm'>
                    Aktifkan Penarikan Data Otomatis (Global Sync)
                  </div>
                  <div className='text-gray-500 text-[11px] mt-0.5'>
                    Bila aktif, sistem mengizinkan cron scheduler untuk menarik data seluruh perangkat aktif secara otomatis.
                  </div>
                </div>
                <label className='relative inline-flex items-center cursor-pointer'>
                  <input
                    type='checkbox'
                    checked={fingerspotSettings.syncEnabled}
                    onChange={(e) =>
                      setFingerspotSettings({ ...fingerspotSettings, syncEnabled: e.target.checked })
                    }
                    className='sr-only peer'
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                </label>
              </div>

              {/* Toggle Simulation Mode */}
              <div className='flex items-center justify-between p-3.5 bg-amber-50/60 rounded-xl border border-amber-200/80'>
                <div>
                  <div className='font-bold text-amber-950 text-sm flex items-center gap-2'>
                    <span>Mode Simulasi / Testing Sandbox</span>
                    <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 border border-amber-300'>
                      Sandbox
                    </span>
                  </div>
                  <div className='text-gray-600 text-[11px] mt-0.5 max-w-2xl'>
                    Aktifkan jika perangkat fisik sedang offline atau untuk simulasi pengujian. Sistem akan mengenerate scan data presensi karyawan gudang nyata untuk memverifikasi alur denda dan rekonsiliasi.
                  </div>
                </div>
                <label className='relative inline-flex items-center cursor-pointer'>
                  <input
                    type='checkbox'
                    checked={fingerspotSettings.simulationMode ?? false}
                    onChange={(e) =>
                      setFingerspotSettings({
                        ...fingerspotSettings,
                        simulationMode: e.target.checked,
                      })
                    }
                    className='sr-only peer'
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                <div>
                  <label className='font-bold text-gray-700 block mb-1'>Interval Penarikan Otomatis (Menit):</label>
                  <input
                    type='number'
                    min='5'
                    max='180'
                    value={fingerspotSettings.autoSyncInterval || 30}
                    onChange={(e) =>
                      setFingerspotSettings({ ...fingerspotSettings, autoSyncInterval: Number(e.target.value) })
                    }
                    placeholder='30'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs bg-white'
                  />
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Rekomendasi: 30 menit sekali saat jam operasional.
                  </p>
                </div>

                <div>
                  <label className='font-bold text-gray-700 block mb-1'>Cron Secret Key (Otentikasi Scheduler):</label>
                  <input
                    type='text'
                    value={fingerspotSettings.cronSecret}
                    onChange={(e) =>
                      setFingerspotSettings({ ...fingerspotSettings, cronSecret: e.target.value })
                    }
                    placeholder='san_fingerspot_cron_key_2026'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs font-mono bg-white'
                  />
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Kunci rahasia untuk otorisasi eksekusi crontab pada VPS.
                  </p>
                </div>
              </div>

              <div className='flex items-center justify-end gap-3 pt-3 border-t border-gray-100'>
                <button
                  type='submit'
                  disabled={savingFingerspot}
                  className='inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-2xs disabled:opacity-50 cursor-pointer'
                >
                  {savingFingerspot ? (
                    <>
                      <Loader2 className='w-4 h-4 animate-spin' />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Check className='w-4 h-4' />
                      Simpan Pengaturan Global
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Card Panduan Penjadwalan VPS Rocky Linux */}
          <div className='rounded-2xl border border-blue-200 bg-blue-50/40 p-6 space-y-5'>
            <div className='flex items-start gap-3'>
              <div className='p-2 bg-blue-100 text-blue-700 rounded-xl mt-0.5 flex-shrink-0'>
                <Clock className='w-5 h-5' />
              </div>
              <div className='flex-1'>
                <h4 className='font-bold text-blue-950 text-sm'>
                  Panduan Pemasangan Penarikan Terjadwal Otomatis (Crontab VPS)
                </h4>
                <p className='text-xs text-blue-800 mt-1 leading-relaxed'>
                  Agar PeopleHub secara otomatis menarik presensi dari seluruh mesin Fingerspot aktif setiap 30 menit (tanpa harus klik tombol manual), pasang baris crontab berikut pada server Rocky Linux 9 Anda. Mendukung otorisasi via Header Bearer maupun Parameter URL (?key=...):
                </p>

                {/* Option 1: URL Parameter */}
                <div className='mt-4 space-y-1.5'>
                  <div className='flex items-center justify-between text-[11px] font-bold text-gray-700'>
                    <span>Opsi 1: Parameter URL (Praktis &amp; Mudah Diuji)</span>
                    <span className='text-[10px] text-gray-500 font-normal'>Dapat dites langsung lewat browser</span>
                  </div>
                  <div className='bg-gray-900 text-gray-100 p-3.5 rounded-xl font-mono text-[11px] flex items-center justify-between border border-gray-800 shadow-inner overflow-x-auto'>
                    <code className='text-emerald-300 break-all'>
                      */30 * * * * curl -s -X POST &quot;https://san-peoplehub.my.id/api/cron/fingerspot?key={fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026'}&quot; &gt; /dev/null 2&gt;&amp;1
                    </code>
                    <button
                      type='button'
                      onClick={() => {
                        const cmd = `*/30 * * * * curl -s -X POST "https://san-peoplehub.my.id/api/cron/fingerspot?key=${fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026'}" > /dev/null 2>&1`
                        navigator.clipboard.writeText(cmd)
                        setCopiedCronParam(true)
                        setTimeout(() => setCopiedCronParam(false), 3000)
                      }}
                      className='ml-3 px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-sans font-bold flex items-center gap-1 flex-shrink-0 transition cursor-pointer'
                    >
                      {copiedCronParam ? <Check className='w-3 h-3 text-emerald-400' /> : <Copy className='w-3 h-3' />}
                      {copiedCronParam ? 'Tersalin!' : 'Salin Opsi 1'}
                    </button>
                  </div>
                </div>

                {/* Option 2: Header Authorization */}
                <div className='mt-3 space-y-1.5'>
                  <div className='flex items-center justify-between text-[11px] font-bold text-gray-700'>
                    <span>Opsi 2: Header Authorization Bearer (Standar API)</span>
                  </div>
                  <div className='bg-gray-900 text-gray-100 p-3.5 rounded-xl font-mono text-[11px] flex items-center justify-between border border-gray-800 shadow-inner overflow-x-auto'>
                    <code className='text-cyan-300 break-all'>
                      */30 * * * * curl -s -X POST https://san-peoplehub.my.id/api/cron/fingerspot -H &quot;Authorization: Bearer {fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026'}&quot; &gt; /dev/null 2&gt;&amp;1
                    </code>
                    <button
                      type='button'
                      onClick={() => {
                        const cmd = `*/30 * * * * curl -s -X POST https://san-peoplehub.my.id/api/cron/fingerspot -H "Authorization: Bearer ${fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026'}" > /dev/null 2>&1`
                        navigator.clipboard.writeText(cmd)
                        setCopiedCron(true)
                        setTimeout(() => setCopiedCron(false), 3000)
                      }}
                      className='ml-3 px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-sans font-bold flex items-center gap-1 flex-shrink-0 transition cursor-pointer'
                    >
                      {copiedCron ? <Check className='w-3 h-3 text-emerald-400' /> : <Copy className='w-3 h-3' />}
                      {copiedCron ? 'Tersalin!' : 'Salin Opsi 2'}
                    </button>
                  </div>
                </div>

                {/* Testing Note */}
                <div className='mt-3 p-3 bg-white/80 rounded-xl border border-blue-100 text-[11px] text-gray-600 space-y-1'>
                  <div className='font-bold text-gray-800 flex items-center gap-1.5'>
                    <Sparkles className='w-3.5 h-3.5 text-blue-600' />
                    <span>Uji Langsung Cron via Browser:</span>
                  </div>
                  <p>
                    Anda dapat langsung menguji cron kapan saja dengan membuka URL berikut di browser:
                  </p>
                  <a
                    href={`/api/cron/fingerspot?key=${encodeURIComponent(fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026')}`}
                    target='_blank'
                    rel='noreferrer'
                    className='inline-flex items-center gap-1 text-teal-700 hover:text-teal-800 font-mono text-[10px] font-bold bg-teal-50 px-2 py-1 rounded-lg border border-teal-200 mt-0.5'
                  >
                    <span>/api/cron/fingerspot?key={fingerspotSettings.cronSecret || 'san_fingerspot_cron_key_2026'}</span>
                    <ExternalLink className='w-3 h-3' />
                  </a>
                </div>

                <div className='mt-2.5 text-[11px] text-blue-700 flex items-center gap-1.5'>
                  <CheckCircle2 className='w-3.5 h-3.5 text-blue-600 flex-shrink-0' />
                  <span>
                    Buka terminal SSH VPS Rocky Linux Anda, ketik <code>crontab -e</code>, tempel salah satu baris di atas pada baris paling bawah, lalu simpan (<code>:wq</code>).
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* CARD PEMETAAN PIN FINGERSPOT KE KARYAWAN */}
          {(() => {
            const allEmps = storeEmployees || []
            const mappedCount = allEmps.filter((e) => Boolean(e.fingerspotPin && String(e.fingerspotPin).trim())).length
            const unmappedCount = allEmps.length - mappedCount

            const filteredEmps = allEmps.filter((emp) => {
              // Status filter
              const hasPin = Boolean(emp.fingerspotPin && String(emp.fingerspotPin).trim())
              if (pinFilterStatus === 'mapped' && !hasPin) return false
              if (pinFilterStatus === 'unmapped' && hasPin) return false

              // Location filter
              if (pinFilterLocation !== 'all') {
                const locCode = String(emp.workLocationCode || '').toLowerCase()
                const locName = String(emp.location || '').toLowerCase()
                const deptName = String(emp.dept || '').toLowerCase()
                if (pinFilterLocation === 'gudang') {
                  if (!locCode.includes('gudang') && !locName.includes('gudang') && !deptName.includes('gudang') && !deptName.includes('fullfilment')) {
                    return false
                  }
                } else if (pinFilterLocation === 'ho') {
                  if (!locCode.includes('ho') && !locName.includes('head office') && !locName.includes('ho')) {
                    return false
                  }
                }
              }

              // Search query
              if (pinSearch.trim()) {
                const q = pinSearch.toLowerCase()
                const name = String(emp.name || '').toLowerCase()
                const nik = String(emp.nik || '').toLowerCase()
                const pin = String(emp.fingerspotPin || '').toLowerCase()
                const currentInputPin = String(pinInputs[emp.id] || '').toLowerCase()
                return name.includes(q) || nik.includes(q) || pin.includes(q) || currentInputPin.includes(q)
              }
              return true
            })

            const pageSize = 15
            const totalPages = Math.ceil(filteredEmps.length / pageSize) || 1
            const currentPage = Math.min(Math.max(pinPage, 1), totalPages)
            const paginatedEmps = filteredEmps.slice((currentPage - 1) * pageSize, currentPage * pageSize)

            return (
              <div className='rounded-2xl border border-gray-200 bg-white p-6 shadow-xs'>
                {/* Hidden File Input for Excel/CSV Import */}
                <input
                  type='file'
                  ref={pinFileInputRef}
                  onChange={handleImportPinMapping}
                  accept='.xlsx,.xls,.csv'
                  className='hidden'
                />

                <div className='flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 gap-3'>
                  <div>
                    <h3 className='font-bold text-gray-900 flex items-center gap-2'>
                      <Fingerprint className='w-5 h-5 text-teal-600' />
                      Pemetaan PIN Mesin Fingerspot ke Karyawan
                    </h3>
                    <p className='text-xs text-gray-500 mt-1'>
                      Petakan nomor PIN yang terdaftar pada mesin absensi Fingerspot (contoh: <code>300032</code>) ke master karyawan PeopleHub.
                    </p>
                  </div>

                  <div className='flex items-center gap-2 flex-wrap'>
                    <button
                      type='button'
                      onClick={() => pinFileInputRef.current?.click()}
                      disabled={importingPin}
                      className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-300 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 transition shadow-2xs cursor-pointer disabled:opacity-50'
                      title='Impor PIN massal dari file Excel / CSV'
                    >
                      <Upload className={`w-3.5 h-3.5 ${importingPin ? 'animate-spin' : ''}`} />
                      {importingPin ? 'Mengimpor...' : 'Import Excel / CSV'}
                    </button>

                    <button
                      type='button'
                      onClick={handleExportPinMapping}
                      className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-gray-700 text-xs font-semibold hover:bg-gray-100 transition shadow-2xs cursor-pointer'
                      title='Download template atau export mapping saat ini'
                    >
                      <Download className='w-3.5 h-3.5' />
                      Template / Export Excel
                    </button>
                  </div>
                </div>

                {/* Filter & Summary Bar */}
                <div className='mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs'>
                  {/* Status Pills */}
                  <div className='flex items-center gap-1.5 flex-wrap'>
                    <button
                      type='button'
                      onClick={() => { setPinFilterStatus('all'); setPinPage(1) }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                        pinFilterStatus === 'all'
                          ? 'bg-teal-700 text-white shadow-2xs font-bold'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Semua Karyawan ({allEmps.length})
                    </button>
                    <button
                      type='button'
                      onClick={() => { setPinFilterStatus('mapped'); setPinPage(1) }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                        pinFilterStatus === 'mapped'
                          ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      ✅ Terpetakan ({mappedCount})
                    </button>
                    <button
                      type='button'
                      onClick={() => { setPinFilterStatus('unmapped'); setPinPage(1) }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                        pinFilterStatus === 'unmapped'
                          ? 'bg-amber-600 text-white shadow-2xs font-bold'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      ⚠️ Belum Diisi ({unmappedCount})
                    </button>
                  </div>

                  {/* Filter Lokasi & Search Input */}
                  <div className='flex items-center gap-2 flex-wrap sm:flex-nowrap'>
                    <select
                      value={pinFilterLocation}
                      onChange={(e) => { setPinFilterLocation(e.target.value); setPinPage(1) }}
                      className='rounded-xl border border-gray-300 px-3 py-1.5 text-xs bg-white text-gray-700 outline-none focus:border-teal-500'
                    >
                      <option value='all'>Semua Lokasi / Dept</option>
                      <option value='gudang'>Khusus Gudang / Fullfilment</option>
                      <option value='ho'>Head Office</option>
                    </select>

                    <div className='relative min-w-[200px]'>
                      <Search className='w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5' />
                      <input
                        type='text'
                        value={pinSearch}
                        onChange={(e) => { setPinSearch(e.target.value); setPinPage(1) }}
                        placeholder='Cari Nama, NIK, atau PIN...'
                        className='w-full rounded-xl border border-gray-300 pl-8 pr-3 py-1.5 text-xs bg-white outline-none focus:border-teal-500'
                      />
                      {pinSearch && (
                        <button
                          type='button'
                          onClick={() => { setPinSearch(''); setPinPage(1) }}
                          className='absolute right-2 top-2 text-gray-400 hover:text-gray-600'
                        >
                          <X className='w-3.5 h-3.5' />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Table Employee PIN Mapping */}
                <div className='mt-4 overflow-x-auto rounded-xl border border-gray-200'>
                  <table className='w-full text-left text-xs'>
                    <thead className='bg-gray-50/80 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200'>
                      <tr>
                        <th className='py-3 px-4 w-12 text-center'>#</th>
                        <th className='py-3 px-4'>Karyawan</th>
                        <th className='py-3 px-4'>Lokasi &amp; Dept</th>
                        <th className='py-3 px-4 w-56'>PIN Mesin Fingerspot</th>
                        <th className='py-3 px-4 w-36 text-center'>Status</th>
                        <th className='py-3 px-4 w-28 text-center'>Aksi</th>
                      </tr>
                    </thead>
                    <tbody className='divide-y divide-gray-100 bg-white'>
                      {paginatedEmps.length === 0 ? (
                        <tr>
                          <td colSpan={6} className='py-8 text-center text-gray-400 italic'>
                            Tidak ada karyawan yang sesuai filter atau pencarian.
                          </td>
                        </tr>
                      ) : (
                        paginatedEmps.map((emp, idx) => {
                          const currentPin =
                            pinInputs[emp.id] !== undefined
                              ? pinInputs[emp.id]
                              : (emp.fingerspotPin || '')
                          const hasSavedPin = Boolean(emp.fingerspotPin && String(emp.fingerspotPin).trim())
                          const isSaving = savingPinId === emp.id
                          const isSuccess = pinFeedback[emp.id] === 'saved'
                          const isDirty = pinInputs[emp.id] !== undefined && pinInputs[emp.id] !== (emp.fingerspotPin || '')

                          return (
                            <tr key={emp.id} className='hover:bg-teal-50/30 transition'>
                              <td className='py-3 px-4 text-center font-mono text-gray-400 text-[11px]'>
                                {(currentPage - 1) * pageSize + idx + 1}
                              </td>
                              <td className='py-3 px-4'>
                                <div className='font-bold text-gray-900'>{emp.name}</div>
                                <div className='font-mono text-[11px] text-gray-500'>
                                  NIK: {emp.nik || '—'} · ID: {emp.id}
                                </div>
                              </td>
                              <td className='py-3 px-4'>
                                <span className='inline-flex items-center gap-1 font-medium text-gray-700'>
                                  <MapPin className='w-3 h-3 text-gray-400' />
                                  {emp.location || 'Head Office'}
                                </span>
                                <div className='text-[11px] text-gray-400'>
                                  {emp.dept || '—'}
                                </div>
                              </td>
                              <td className='py-3 px-4'>
                                <div className='flex items-center gap-1.5'>
                                  <input
                                    type='text'
                                    value={currentPin}
                                    onChange={(e) =>
                                      setPinInputs((prev) => ({
                                        ...prev,
                                        [emp.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault()
                                        handleSavePin(emp.id)
                                      }
                                    }}
                                    placeholder='Contoh: 300032'
                                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none transition ${
                                      isDirty
                                        ? 'border-amber-400 bg-amber-50/40 text-amber-900 font-bold'
                                        : 'border-gray-200 bg-white text-gray-800 focus:border-teal-500'
                                    }`}
                                  />
                                </div>
                              </td>
                              <td className='py-3 px-4 text-center'>
                                {hasSavedPin ? (
                                  <span className='inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800'>
                                    <CheckCircle2 className='w-3 h-3' />
                                    Terpetakan
                                  </span>
                                ) : (
                                  <span className='inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800'>
                                    <AlertCircle className='w-3 h-3' />
                                    Belum Diisi
                                  </span>
                                )}
                              </td>
                              <td className='py-3 px-4 text-center'>
                                <button
                                  type='button'
                                  onClick={() => handleSavePin(emp.id)}
                                  disabled={isSaving}
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer shadow-2xs ${
                                    isSuccess
                                      ? 'bg-emerald-600 text-white'
                                      : isDirty
                                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                                      : 'bg-teal-600 text-white hover:bg-teal-700'
                                  } disabled:opacity-50`}
                                >
                                  {isSaving ? (
                                    <Loader2 className='w-3 h-3 animate-spin' />
                                  ) : isSuccess ? (
                                    <>
                                      <Check className='w-3 h-3' />
                                      Tersimpan
                                    </>
                                  ) : (
                                    'Simpan'
                                  )}
                                </button>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {filteredEmps.length > pageSize && (
                  <div className='mt-4 flex items-center justify-between text-xs text-gray-500 border-t border-gray-100 pt-3'>
                    <div>
                      Menampilkan {(currentPage - 1) * pageSize + 1} -{' '}
                      {Math.min(currentPage * pageSize, filteredEmps.length)} dari {filteredEmps.length} karyawan
                    </div>
                    <div className='flex items-center gap-1'>
                      <button
                        type='button'
                        onClick={() => setPinPage((p) => Math.max(p - 1, 1))}
                        disabled={currentPage <= 1}
                        className='px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                      >
                        Sebelumnya
                      </button>
                      <span className='px-2 font-medium text-gray-700'>
                        {currentPage} / {totalPages}
                      </span>
                      <button
                        type='button'
                        onClick={() => setPinPage((p) => Math.min(p + 1, totalPages))}
                        disabled={currentPage >= totalPages}
                        className='px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                      >
                        Selanjutnya
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {/* ── Modal Dialog: Tambah / Edit Konfigurasi ── */}
      {showModal && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto'>
          <div className='w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto my-8'>
            <div className='flex items-center justify-between border-b border-gray-100 pb-4'>
              <div>
                <h3 className='text-lg font-bold text-gray-900'>
                  {editingId ? 'Edit Parameter Lokasi / Bagian' : 'Tambah Parameter Lokasi / Bagian'}
                </h3>
                <p className='text-xs text-gray-500'>
                  Konfigurasi jadwal kerja, denda bertingkat, dan reward kehadiran secara parameter-driven.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className='rounded-xl p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            <form onSubmit={handleSave} className='mt-4 space-y-4 text-xs'>
              {/* Kode & Nama */}
              <div className='grid grid-cols-2 gap-3'>
                <div>
                  <label className='font-semibold text-gray-700'>Kode Bagian (ID Unik):</label>
                  <input
                    type='text'
                    value={locationCode}
                    onChange={(e) => setLocationCode(e.target.value.toLowerCase().trim())}
                    placeholder='Contoh: ho, sales, gudang, livestream'
                    disabled={Boolean(editingId)}
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 font-mono text-sm'
                  />
                </div>
                <div>
                  <label className='font-semibold text-gray-700'>Nama Bagian / Tampilan:</label>
                  <input
                    type='text'
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder='Contoh: Head Office (HO)'
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-sm font-semibold'
                  />
                </div>
              </div>

              <div className='grid grid-cols-2 gap-3'>
                <div>
                  <label className='font-semibold text-gray-700'>Hari Kerja Ringkas:</label>
                  <input
                    type='text'
                    value={workDays}
                    onChange={(e) => setWorkDays(e.target.value)}
                    placeholder='Senin - Jumat / Senin - Sabtu'
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-sm'
                  />
                </div>
                <div>
                  <label className='font-semibold text-gray-700'>Toleransi Keterlambatan (Menit):</label>
                  <input
                    type='number'
                    value={gracePeriodMinutes}
                    onChange={(e) => setGracePeriodMinutes(e.target.value)}
                    placeholder='0'
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 font-mono text-sm font-bold text-red-600'
                  />
                  <span className='text-[10px] text-gray-400'>
                    Toleransi 0 menit = keterlambatan dihitung mulai menit ke-1.
                  </span>
                </div>
              </div>

              {/* Dynamic Schedules */}
              <div className='rounded-2xl border border-gray-200 bg-gray-50/50 p-4 space-y-3'>
                <div className='flex items-center justify-between'>
                  <span className='font-bold text-gray-900 flex items-center gap-1.5'>
                    <Clock className='w-4 h-4 text-teal-600' />
                    Jadwal Jam Kerja (Senin–Jumat vs Sabtu vs Fleksibel):
                  </span>
                  <button
                    type='button'
                    onClick={addScheduleRow}
                    className='inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-800'
                  >
                    <Plus className='w-3 h-3' />
                    Tambah Baris Jadwal
                  </button>
                </div>

                <div className='space-y-2'>
                  {schedules.map((row, idx) => (
                    <div key={idx} className='flex items-center gap-2 bg-white p-2.5 rounded-xl border border-gray-200'>
                      <input
                        type='text'
                        value={row.day}
                        onChange={(e) => updateScheduleRow(idx, 'day', e.target.value)}
                        placeholder='Hari (Senin-Jumat / Sabtu)'
                        className='w-1/3 rounded-lg border border-gray-300 p-1.5 text-xs font-semibold'
                      />
                      
                      <label className='flex items-center gap-1 text-[11px] font-semibold text-gray-600 whitespace-nowrap cursor-pointer'>
                        <input
                          type='checkbox'
                          checked={Boolean(row.isOff)}
                          onChange={(e) => updateScheduleRow(idx, 'isOff', e.target.checked)}
                          className='rounded text-rose-600'
                        />
                        Libur/Off
                      </label>

                      {!row.isOff && (
                        <>
                          <input
                            type='text'
                            value={row.startTime}
                            onChange={(e) => updateScheduleRow(idx, 'startTime', e.target.value)}
                            placeholder='09:00'
                            className='w-20 rounded-lg border border-gray-300 p-1.5 font-mono text-xs text-center font-bold'
                          />
                          <span className='text-gray-400'>s/d</span>
                          <input
                            type='text'
                            value={row.endTime}
                            onChange={(e) => updateScheduleRow(idx, 'endTime', e.target.value)}
                            placeholder='18:00'
                            className='w-20 rounded-lg border border-gray-300 p-1.5 font-mono text-xs text-center font-bold'
                          />
                        </>
                      )}

                      <button
                        type='button'
                        onClick={() => removeScheduleRow(idx)}
                        className='text-gray-400 hover:text-rose-600 p-1 ml-auto'
                      >
                        <X className='w-4 h-4' />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dynamic Tiering Late Penalties */}
              <div className='rounded-2xl border border-rose-100 bg-rose-50/30 p-4 space-y-3'>
                <div className='flex items-center justify-between'>
                  <span className='font-bold text-rose-900 flex items-center gap-1.5'>
                    <ShieldAlert className='w-4 h-4 text-rose-600' />
                    Tingkatan Denda Keterlambatan (Tiering Penalty):
                  </span>
                  <button
                    type='button'
                    onClick={addPenaltyRow}
                    className='inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800'
                  >
                    <Plus className='w-3 h-3' />
                    Tambah Tingkatan
                  </button>
                </div>

                <div className='space-y-2'>
                  {latePenalties.map((row, idx) => (
                    <div key={idx} className='flex items-center gap-2 bg-white p-2.5 rounded-xl border border-rose-200/80 flex-wrap sm:flex-nowrap'>
                      {/* Range Menit */}
                      <div className='flex items-center gap-1'>
                        <input
                          type='number'
                          value={row.min}
                          onChange={(e) => updatePenaltyRow(idx, 'min', e.target.value)}
                          className='w-14 rounded-lg border border-gray-300 p-1.5 font-mono text-xs text-center'
                        />
                        <span className='text-gray-400'>-</span>
                        <input
                          type='number'
                          value={row.max}
                          onChange={(e) => updatePenaltyRow(idx, 'max', e.target.value)}
                          className='w-14 rounded-lg border border-gray-300 p-1.5 font-mono text-xs text-center'
                        />
                        <span className='text-gray-500 text-[10px]'>mnt</span>
                      </div>

                      {/* Dropdown Tipe Denda */}
                      <select
                        value={row.deductionType || 'fixed'}
                        onChange={(e) => updatePenaltyRow(idx, 'deductionType', e.target.value)}
                        className='rounded-lg border border-gray-300 p-1.5 text-xs font-semibold bg-white'
                      >
                        <option value='fixed'>Nominal Tetap (Rp)</option>
                        <option value='half_day_salary'>Gaji Setengah Hari (0.5x)</option>
                      </select>

                      {/* Input Amount jika Fixed */}
                      {row.deductionType !== 'half_day_salary' ? (
                        <div className='flex items-center gap-1 w-28'>
                          <span className='text-gray-500 font-bold'>Rp</span>
                          <input
                            type='number'
                            value={row.amount}
                            onChange={(e) => updatePenaltyRow(idx, 'amount', e.target.value)}
                            className='w-full rounded-lg border border-gray-300 p-1.5 font-mono text-xs font-bold text-rose-700'
                          />
                        </div>
                      ) : (
                        <span className='text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded-md border border-rose-200'>
                          Potong 0.5 Gaji Pokok
                        </span>
                      )}

                      <input
                        type='text'
                        value={row.label || ''}
                        onChange={(e) => updatePenaltyRow(idx, 'label', e.target.value)}
                        placeholder='Label tampilan'
                        className='flex-1 rounded-lg border border-gray-300 p-1.5 text-xs min-w-[120px]'
                      />

                      <button
                        type='button'
                        onClick={() => removePenaltyRow(idx)}
                        className='text-gray-400 hover:text-rose-600 p-1'
                      >
                        <X className='w-4 h-4' />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reward Kehadiran */}
              <div className='rounded-2xl border border-emerald-100 bg-emerald-50/30 p-4 space-y-3'>
                <span className='font-bold text-emerald-900 flex items-center gap-1.5'>
                  <Award className='w-4 h-4 text-emerald-600' />
                  Reward & Insentif Kehadiran Penuh:
                </span>
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <div>
                    <label className='font-semibold text-gray-700'>Nominal Reward (Rp):</label>
                    <input
                      type='number'
                      value={rewardAmount}
                      onChange={(e) => setRewardAmount(e.target.value)}
                      className='mt-1 w-full rounded-xl border border-gray-300 p-2 font-mono text-sm font-bold text-emerald-700'
                    />
                  </div>
                  <div>
                    <label className='font-semibold text-gray-700'>Catatan / Kriteria Penerimaan:</label>
                    <textarea
                      rows={2}
                      value={rewardCriteria}
                      onChange={(e) => setRewardCriteria(e.target.value)}
                      placeholder='Reward Kehadiran didapatkan jika...'
                      className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs leading-relaxed'
                    />
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className='flex items-center justify-end gap-2 border-t border-gray-100 pt-3'>
                <button
                  type='button'
                  onClick={() => setShowModal(false)}
                  className='rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50'
                >
                  Batal
                </button>
                <button
                  type='submit'
                  disabled={saving}
                  className='rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50'
                >
                  {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Dialog: Tambah / Edit Titik Lokasi & Distributor Geofencing ── */}
      {showTargetModal && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto'>
          <div className='w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto my-8'>
            <div className='flex items-center justify-between border-b border-gray-100 pb-4'>
              <div>
                <h3 className='text-lg font-bold text-gray-900'>
                  {targetForm.id ? 'Edit Titik Lokasi & Distributor' : 'Tambah Titik Lokasi & Distributor'}
                </h3>
                <p className='text-xs text-gray-500'>
                  Konfigurasi koordinat GPS dan radius geofencing presensi (Head Office & Area Sales).
                </p>
              </div>
              <button
                onClick={() => setShowTargetModal(false)}
                className='rounded-xl p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            <form onSubmit={handleSaveTarget} className='mt-4 space-y-4 text-xs'>
              {/* Tipe Lokasi */}
              <div>
                <label className='font-semibold text-gray-700'>Tipe Target Lokasi:</label>
                <div className='mt-1 flex items-center gap-4'>
                  <label className='flex items-center gap-2 cursor-pointer text-xs'>
                    <input
                      type='radio'
                      name='targetType'
                      value='sales_distributor'
                      checked={targetForm.type === 'sales_distributor'}
                      onChange={(e) => setTargetForm({ ...targetForm, type: e.target.value })}
                      className='text-teal-600 focus:ring-teal-500'
                    />
                    <span>Distributor Area Sales</span>
                  </label>
                  <label className='flex items-center gap-2 cursor-pointer text-xs'>
                    <input
                      type='radio'
                      name='targetType'
                      value='head_office'
                      checked={targetForm.type === 'head_office'}
                      onChange={(e) => setTargetForm({ ...targetForm, type: e.target.value, name: 'Head Office (HO)' })}
                      className='text-teal-600 focus:ring-teal-500'
                    />
                    <span>Kantor Pusat Head Office (HO)</span>
                  </label>
                </div>
              </div>

              {/* Nama Lokasi / Titik */}
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                <div>
                  <label className='font-semibold text-gray-700'>
                    {targetForm.type === 'head_office' ? 'Nama Kantor Pusat (HO):' : 'Nama Titik Lokasi / Label:'}
                  </label>
                  <input
                    type='text'
                    value={targetForm.name}
                    onChange={(e) => setTargetForm({ ...targetForm, name: e.target.value })}
                    placeholder={
                      targetForm.type === 'head_office'
                        ? 'Contoh: Head Office (HO)'
                        : 'Contoh: PT Rezeki Kita (Banjarmasin)'
                    }
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs'
                  />
                </div>
                {targetForm.type === 'sales_distributor' ? (
                  <div>
                    <label className='font-semibold text-gray-700'>Nama Distributor Resmi:</label>
                    <input
                      type='text'
                      value={targetForm.distributorName}
                      onChange={(e) => {
                        const val = e.target.value
                        setTargetForm((prev) => ({
                          ...prev,
                          distributorName: val,
                          name: !prev.id && (!prev.name || prev.name === prev.distributorName) ? val : prev.name,
                        }))
                      }}
                      placeholder='Contoh: PT Rezeki Kita'
                      className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs'
                    />
                  </div>
                ) : (
                  <div>
                    <label className='font-semibold text-gray-700'>Kode Lokasi HO:</label>
                    <input
                      type='text'
                      value={targetForm.code || 'HO-MAIN'}
                      onChange={(e) => setTargetForm({ ...targetForm, code: e.target.value })}
                      placeholder='HO-MAIN'
                      className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs font-mono bg-gray-50'
                    />
                  </div>
                )}
              </div>

              {/* Karyawan yang Ditugaskan (jika tipe sales) */}
              {targetForm.type === 'sales_distributor' && (
                <div>
                  <label className='font-semibold text-gray-700'>Karyawan Sales yang Ditugaskan:</label>
                  <select
                    value={targetForm.employeeId}
                    onChange={(e) => {
                      const empId = e.target.value
                      const selectedEmp = availableEmployees.find((emp) => String(emp.id) === String(empId))
                      setTargetForm({
                        ...targetForm,
                        employeeId: empId,
                        employeeName: selectedEmp ? selectedEmp.name : '',
                      })
                    }}
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs bg-white'
                  >
                    <option value=''>-- Pilih Karyawan Sales --</option>
                    {availableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} (ID: {emp.id}) — {emp.dept || 'Sales'} ({emp.location || 'Others'})
                      </option>
                    ))}
                  </select>
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Karyawan dapat memiliki lebih dari 1 titik distributor (seperti Fety Susiani & Putry Rinjani).
                  </p>
                </div>
              )}

              {/* Kota & Provinsi */}
              <div className='grid grid-cols-2 gap-3'>
                <div>
                  <label className='font-semibold text-gray-700'>Kota / Kabupaten:</label>
                  <input
                    type='text'
                    value={targetForm.city}
                    onChange={(e) => setTargetForm({ ...targetForm, city: e.target.value })}
                    placeholder={targetForm.type === 'head_office' ? 'Contoh: Jakarta Utara' : 'Contoh: Banjarmasin / Gambut'}
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs'
                  />
                </div>
                <div>
                  <label className='font-semibold text-gray-700'>Provinsi:</label>
                  <input
                    type='text'
                    value={targetForm.province}
                    onChange={(e) => setTargetForm({ ...targetForm, province: e.target.value })}
                    placeholder={targetForm.type === 'head_office' ? 'Contoh: DKI Jakarta' : 'Contoh: Kalimantan Selatan'}
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs'
                  />
                </div>
              </div>

              {/* Alamat Lengkap */}
              <div>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <label className='font-semibold text-gray-700'>
                    {targetForm.type === 'head_office' ? 'Alamat Kantor Pusat HO:' : 'Alamat Kantor Distributor:'}
                  </label>
                  <div className='flex items-center gap-3'>
                    <button
                      type='button'
                      onClick={handleUseCurrentGPS}
                      disabled={geocodingLoading}
                      className='text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer'
                    >
                      <Navigation className='w-3 h-3' />
                      Ambil GPS Saat Ini
                    </button>
                    <button
                      type='button'
                      onClick={() => handleGeocode(targetForm.address || `${targetForm.distributorName || targetForm.name} ${targetForm.city}`)}
                      disabled={geocodingLoading}
                      className='text-[11px] font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer'
                    >
                      {geocodingLoading ? <Loader2 className='w-3 h-3 animate-spin' /> : <Compass className='w-3 h-3' />}
                      Cari Koordinat dari Alamat
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={targetForm.address}
                  onChange={(e) => setTargetForm({ ...targetForm, address: e.target.value })}
                  placeholder='Masukkan alamat lengkap kantor...'
                  required
                  className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs'
                />
              </div>

              {/* Koordinat GPS & Radius */}
              <div className='grid grid-cols-3 gap-3 bg-gray-50 p-3 rounded-2xl border border-gray-200'>
                <div>
                  <label className='font-semibold text-gray-700'>Latitude:</label>
                  <input
                    type='number'
                    step='any'
                    value={targetForm.latitude}
                    onChange={(e) => setTargetForm({ ...targetForm, latitude: e.target.value })}
                    placeholder='Contoh: -3.4047'
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs font-mono bg-white'
                  />
                </div>
                <div>
                  <label className='font-semibold text-gray-700'>Longitude:</label>
                  <input
                    type='number'
                    step='any'
                    value={targetForm.longitude}
                    onChange={(e) => setTargetForm({ ...targetForm, longitude: e.target.value })}
                    placeholder='Contoh: 114.6706'
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs font-mono bg-white'
                  />
                </div>
                <div>
                  <label className='font-semibold text-gray-700'>Radius (Meter):</label>
                  <input
                    type='number'
                    value={targetForm.radiusMeters}
                    onChange={(e) => setTargetForm({ ...targetForm, radiusMeters: Number(e.target.value) })}
                    placeholder='300'
                    required
                    className='mt-1 w-full rounded-xl border border-gray-300 p-2 text-xs font-mono bg-white'
                  />
                </div>
              </div>

              {/* Preview Map Link */}
              {targetForm.latitude && targetForm.longitude && (
                <div className='flex items-center justify-between text-xs text-teal-700 bg-teal-50 px-3 py-2 rounded-xl border border-teal-200'>
                  <span className='flex items-center gap-1.5'>
                    <MapPin className='w-3.5 h-3.5' />
                    Titik siap: {targetForm.latitude}, {targetForm.longitude} (Radius {targetForm.radiusMeters}m)
                  </span>
                  <a
                    href={`https://www.google.com/maps?q=${targetForm.latitude},${targetForm.longitude}`}
                    target='_blank'
                    rel='noreferrer'
                    className='font-bold flex items-center gap-1 underline hover:text-teal-900'
                  >
                    Buka Google Maps <ExternalLink className='w-3 h-3' />
                  </a>
                </div>
              )}

              {/* Checkbox Aktif & Notes */}
              <div className='flex items-center gap-2'>
                <input
                  type='checkbox'
                  id='targetActive'
                  checked={targetForm.active}
                  onChange={(e) => setTargetForm({ ...targetForm, active: e.target.checked })}
                  className='rounded border-gray-300 text-teal-600 focus:ring-teal-500'
                />
                <label htmlFor='targetActive' className='text-xs font-semibold text-gray-700 cursor-pointer'>
                  Aktifkan titik geofencing ini untuk absensi karyawan
                </label>
              </div>

              {/* Submit Buttons */}
              <div className='flex items-center justify-end gap-2 border-t border-gray-100 pt-3'>
                <button
                  type='button'
                  onClick={() => setShowTargetModal(false)}
                  className='rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50'
                >
                  Batal
                </button>
                <button
                  type='submit'
                  disabled={savingTarget}
                  className='rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50'
                >
                  {savingTarget ? 'Menyimpan...' : 'Simpan Titik Lokasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── Modal Bulk Upload Titik Lokasi Distributor ────────────────── */}
      {showImportModal && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs'>
          <div className='w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150'>
            {/* Header */}
            <div className='flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gray-50/50'>
              <div className='flex items-center gap-2.5'>
                <div className='p-2 bg-emerald-100 text-emerald-700 rounded-xl'>
                  <FileSpreadsheet className='w-5 h-5' />
                </div>
                <div>
                  <h3 className='font-bold text-gray-900 text-sm'>
                    Upload Massal CSV / Excel Titik Lokasi Distributor Area Sales
                  </h3>
                  <p className='text-xs text-gray-500'>
                    Unggah file CSV (.csv) atau Excel (.xlsx, .xls) untuk menambah dan memperbarui banyak titik sekaligus.
                  </p>
                </div>
              </div>
              <button
                type='button'
                onClick={() => setShowImportModal(false)}
                className='text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 cursor-pointer'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            {/* Content Body */}
            <div className='p-6 overflow-y-auto space-y-5 text-xs flex-1'>
              {/* Template Download & Instructions banner */}
              <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-blue-900'>
                <div className='flex items-start gap-2.5'>
                  <FileSpreadsheet className='w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0' />
                  <div>
                    <span className='font-bold'>Gunakan Format Spreadsheet Resmi (CSV / Excel)</span>
                    <p className='text-[11px] text-blue-700 mt-0.5'>
                      Pastikan kolom nama karyawan sales, nama distributor, serta koordinat Latitude dan Longitude terisi dengan benar.
                    </p>
                  </div>
                </div>
                <div className='flex items-center flex-wrap gap-2 flex-shrink-0'>
                  <button
                    type='button'
                    onClick={handleDownloadCsvTemplate}
                    className='inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 text-white rounded-lg font-semibold hover:bg-blue-800 transition shadow-2xs cursor-pointer'
                  >
                    <Download className='w-3.5 h-3.5' />
                    Template CSV
                  </button>
                  <button
                    type='button'
                    onClick={handleDownloadTemplate}
                    className='inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-300 text-blue-700 rounded-lg font-semibold hover:bg-blue-100 transition shadow-2xs cursor-pointer'
                  >
                    <Download className='w-3.5 h-3.5' />
                    Template Excel
                  </button>
                  <button
                    type='button'
                    onClick={handleExportCsv}
                    className='inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 rounded-lg font-medium transition shadow-2xs cursor-pointer'
                  >
                    <Download className='w-3.5 h-3.5' />
                    Export CSV
                  </button>
                  <button
                    type='button'
                    onClick={handleExportExcel}
                    className='inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 rounded-lg font-medium transition shadow-2xs cursor-pointer'
                  >
                    <Download className='w-3.5 h-3.5' />
                    Export Excel
                  </button>
                </div>
              </div>

              {/* File Upload Drop Area */}
              <div>
                <label className='block font-bold text-gray-700 mb-1.5'>
                  Pilih File CSV (.csv) atau Excel (.xlsx, .xls)
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className='border-2 border-dashed border-gray-300 hover:border-emerald-500 rounded-2xl p-6 text-center cursor-pointer transition bg-gray-50/50 hover:bg-emerald-50/20'
                >
                  <input
                    ref={fileInputRef}
                    type='file'
                    accept='.csv, .xlsx, .xls'
                    className='hidden'
                    onChange={handleFileSelect}
                  />
                  <Upload className='w-8 h-8 text-gray-400 mx-auto mb-2' />
                  {importFile ? (
                    <div>
                      <p className='font-bold text-gray-800 text-sm'>{importFile.name}</p>
                      <p className='text-[11px] text-gray-500 mt-0.5'>
                        {(importFile.size / 1024).toFixed(1)} KB · Klik untuk mengganti file
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className='font-semibold text-gray-700'>
                        Klik untuk memilih file CSV (.csv) atau Excel (.xlsx / .xls)
                      </p>
                      <p className='text-[11px] text-gray-400 mt-1'>
                        Atau seret dan lepas file CSV / Excel Anda ke area ini
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Import Mode Options */}
              <div className='bg-gray-50 p-3.5 rounded-xl border border-gray-200'>
                <label className='block font-bold text-gray-800 mb-2'>
                  Strategi Penyimpanan Data:
                </label>
                <div className='grid grid-cols-1 md:grid-cols-3 gap-2.5'>
                  <label
                    className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      importMode === 'upsert'
                        ? 'bg-white border-emerald-500 shadow-2xs text-emerald-950 ring-1 ring-emerald-500'
                        : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
                    }`}
                  >
                    <input
                      type='radio'
                      name='importMode'
                      value='upsert'
                      checked={importMode === 'upsert'}
                      onChange={(e) => setImportMode(e.target.value)}
                      className='mt-0.5 text-emerald-600 focus:ring-emerald-500'
                    />
                    <div>
                      <div className='font-bold text-xs'>Perbarui & Tambah (Upsert)</div>
                      <div className='text-[11px] text-gray-500 leading-tight mt-0.5'>
                        Update titik jika sudah ada, buat baru jika belum terdaftar (Rekomendasi).
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      importMode === 'insert_only'
                        ? 'bg-white border-emerald-500 shadow-2xs text-emerald-950 ring-1 ring-emerald-500'
                        : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
                    }`}
                  >
                    <input
                      type='radio'
                      name='importMode'
                      value='insert_only'
                      checked={importMode === 'insert_only'}
                      onChange={(e) => setImportMode(e.target.value)}
                      className='mt-0.5 text-emerald-600 focus:ring-emerald-500'
                    />
                    <div>
                      <div className='font-bold text-xs'>Hanya Tambah Baru</div>
                      <div className='text-[11px] text-gray-500 leading-tight mt-0.5'>
                        Hanya memasukkan data baru dan melewati titik yang kodenya sudah ada.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      importMode === 'replace_all'
                        ? 'bg-white border-rose-500 shadow-2xs text-rose-950 ring-1 ring-rose-500'
                        : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
                    }`}
                  >
                    <input
                      type='radio'
                      name='importMode'
                      value='replace_all'
                      checked={importMode === 'replace_all'}
                      onChange={(e) => setImportMode(e.target.value)}
                      className='mt-0.5 text-rose-600 focus:ring-rose-500'
                    />
                    <div>
                      <div className='font-bold text-xs text-rose-700'>Ganti Seluruh Data</div>
                      <div className='text-[11px] text-gray-500 leading-tight mt-0.5'>
                        Hapus semua 22 titik sales lama dan gantikan penuh dengan isi file.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Error messages if any */}
              {importErrors.length > 0 && (
                <div className='p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 space-y-1'>
                  <div className='flex items-center gap-1.5 font-bold'>
                    <AlertCircle className='w-4 h-4 text-rose-600' />
                    Ditemukan {importErrors.length} Peringatan / Kesalahan Format:
                  </div>
                  <ul className='list-disc list-inside text-[11px] max-h-28 overflow-y-auto space-y-0.5 text-rose-700'>
                    {importErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Preview Table */}
              {parsedRows.length > 0 && (
                <div>
                  <div className='flex items-center justify-between mb-2'>
                    <div className='font-bold text-gray-800 text-xs flex items-center gap-2'>
                      Pratinjau Data ({parsedRows.length} Baris Terbaca)
                      <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800'>
                        {parsedRows.filter((r) => r._isValid).length} Valid
                      </span>
                      {parsedRows.filter((r) => !r._isValid).length > 0 && (
                        <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800'>
                          {parsedRows.filter((r) => !r._isValid).length} Error
                        </span>
                      )}
                    </div>
                    <span className='text-[11px] text-gray-400'>
                      Menampilkan maksimal 50 baris pertama
                    </span>
                  </div>

                  <div className='border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto'>
                    <table className='w-full text-left text-xs'>
                      <thead className='bg-gray-100 sticky top-0 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200'>
                        <tr>
                          <th className='py-2 px-3 w-10 text-center'>No</th>
                          <th className='py-2 px-3'>Status</th>
                          <th className='py-2 px-3'>Karyawan Sales</th>
                          <th className='py-2 px-3'>Distributor & Kota</th>
                          <th className='py-2 px-3'>Koordinat</th>
                          <th className='py-2 px-3 text-center'>Radius</th>
                        </tr>
                      </thead>
                      <tbody className='divide-y divide-gray-100'>
                        {parsedRows.slice(0, 50).map((row, idx) => (
                          <tr
                            key={idx}
                            className={row._isValid ? 'hover:bg-gray-50' : 'bg-rose-50/50'}
                          >
                            <td className='py-1.5 px-3 text-center text-gray-400 text-[11px]'>
                              {row._rowNum}
                            </td>
                            <td className='py-1.5 px-3'>
                              {!row._isValid ? (
                                <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700'>
                                  Format Salah
                                </span>
                              ) : row._actionType === 'update' ? (
                                <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700'>
                                  Perbarui (Update)
                                </span>
                              ) : (
                                <span className='px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700'>
                                  Baru (Insert)
                                </span>
                              )}
                            </td>
                            <td className='py-1.5 px-3 font-semibold text-gray-900'>
                              {row.employeeName || <span className='text-gray-400 italic'>-</span>}
                            </td>
                            <td className='py-1.5 px-3'>
                              <div className='font-medium text-gray-800'>{row.distributorName}</div>
                              {row.city && (
                                <div className='text-[10px] text-gray-400'>{row.city}</div>
                              )}
                            </td>
                            <td className='py-1.5 px-3 font-mono text-[11px] text-gray-600'>
                              {row._isValid ? `${row.latitude}, ${row.longitude}` : (
                                <span className='text-rose-600 font-sans text-[11px]'>{row._errorMsg}</span>
                              )}
                            </td>
                            <td className='py-1.5 px-3 text-center text-gray-600'>
                              {row.radiusMeters}m
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className='border-t border-gray-100 px-6 py-3.5 bg-gray-50/50 flex items-center justify-between'>
              <button
                type='button'
                onClick={() => setShowImportModal(false)}
                className='px-4 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-100 transition cursor-pointer'
              >
                Batal
              </button>

              <button
                type='button'
                disabled={isImporting || parsedRows.filter((r) => r._isValid).length === 0}
                onClick={handleExecuteBulkImport}
                className='inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer'
              >
                {isImporting ? (
                  <>
                    <Loader2 className='w-4 h-4 animate-spin' />
                    Menyimpan ke Database...
                  </>
                ) : (
                  <>
                    <Upload className='w-4 h-4' />
                    Simpan & Terapkan ({parsedRows.filter((r) => r._isValid).length} Titik)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Dialog: Tambah / Edit Perangkat Fingerspot ── */}
      {showDeviceModal && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto'>
          <div className='w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto my-8'>
            <div className='flex items-center justify-between border-b border-gray-100 pb-4'>
              <div>
                <h3 className='text-lg font-bold text-gray-900 flex items-center gap-2'>
                  <Fingerprint className='w-5 h-5 text-teal-600' />
                  {editingDevice ? 'Edit Perangkat Fingerspot' : 'Tambah Perangkat Fingerspot'}
                </h3>
                <p className='text-xs text-gray-500 mt-0.5'>
                  Konfigurasi kredensial Cloud ID dan API Bearer token mesin presensi Fingerspot.
                </p>
              </div>
              <button
                onClick={() => setShowDeviceModal(false)}
                className='rounded-xl p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition cursor-pointer'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            <form onSubmit={handleSaveDevice} className='mt-5 space-y-4 text-xs'>
              {/* Device Name & Location */}
              <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                <div>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Nama Perangkat / Label Mesin: <span className='text-rose-500'>*</span>
                  </label>
                  <input
                    type='text'
                    value={deviceForm.deviceName}
                    onChange={(e) => setDeviceForm({ ...deviceForm, deviceName: e.target.value })}
                    placeholder='Contoh: Mesin Gudang Lt.1'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs bg-white'
                    required
                  />
                </div>

                <div>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Lokasi Kerja Terkait:
                  </label>
                  <input
                    type='text'
                    value={deviceForm.locationLabel}
                    onChange={(e) => setDeviceForm({ ...deviceForm, locationLabel: e.target.value })}
                    placeholder='Contoh: Gudang, Head Office, Cabang'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs bg-white'
                  />
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Digunakan untuk mencocokkan jam kerja lokasi dan label log presensi.
                  </p>
                </div>
              </div>

              {/* Cloud ID & Serial Number */}
              <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                <div>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Cloud ID (Fingerspot.iO): <span className='text-rose-500'>*</span>
                  </label>
                  <input
                    type='text'
                    value={deviceForm.cloudId}
                    onChange={(e) => setDeviceForm({ ...deviceForm, cloudId: e.target.value })}
                    placeholder='Contoh: C263889803072930'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs font-mono bg-white'
                    required
                  />
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Cloud ID mesin dari dashboard Fingerspot.iO.
                  </p>
                </div>

                <div>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Serial Number (SN) Opsional:
                  </label>
                  <input
                    type='text'
                    value={deviceForm.deviceSn}
                    onChange={(e) => setDeviceForm({ ...deviceForm, deviceSn: e.target.value })}
                    placeholder='Contoh: FSPOT-GUDANG-01'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs font-mono bg-white'
                  />
                  <p className='text-[10px] text-gray-400 mt-1'>
                    Nomor seri pada stiker belakang mesin fisik (opsional).
                  </p>
                </div>
              </div>

              {/* Bearer Token */}
              <div>
                <label className='block font-bold text-gray-700 mb-1'>
                  API Bearer Token: <span className='text-rose-500'>*</span>
                </label>
                <div className='relative'>
                  <input
                    type={showDeviceToken ? 'text' : 'password'}
                    value={deviceForm.apiToken}
                    onChange={(e) => setDeviceForm({ ...deviceForm, apiToken: e.target.value })}
                    placeholder='Contoh: VI0IOGL703ZGROFY'
                    className='w-full rounded-xl border border-gray-300 p-2.5 pr-10 text-xs font-mono bg-white'
                    required
                  />
                  <button
                    type='button'
                    onClick={() => setShowDeviceToken(!showDeviceToken)}
                    className='absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer'
                  >
                    {showDeviceToken ? <EyeOff className='w-4 h-4' /> : <Eye className='w-4 h-4' />}
                  </button>
                </div>
                <p className='text-[10px] text-gray-400 mt-1'>
                  Kunci otentikasi Bearer Token API dari portal Fingerspot.
                </p>
              </div>

              {/* API URL & Sort Order */}
              <div className='grid grid-cols-1 md:grid-cols-3 gap-4'>
                <div className='md:col-span-2'>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Base API URL:
                  </label>
                  <input
                    type='text'
                    value={deviceForm.apiUrl}
                    onChange={(e) => setDeviceForm({ ...deviceForm, apiUrl: e.target.value })}
                    placeholder='https://developer.fingerspot.io/api'
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs font-mono bg-white'
                  />
                </div>

                <div>
                  <label className='block font-bold text-gray-700 mb-1'>
                    Urutan Tampil:
                  </label>
                  <input
                    type='number'
                    min='1'
                    max='99'
                    value={deviceForm.sortOrder}
                    onChange={(e) => setDeviceForm({ ...deviceForm, sortOrder: Number(e.target.value) })}
                    className='w-full rounded-xl border border-gray-300 p-2.5 text-xs bg-white'
                  />
                </div>
              </div>

              {/* Toggle isActive */}
              <div className='flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200'>
                <div>
                  <div className='font-bold text-gray-800'>Status Aktif Sinkronisasi</div>
                  <div className='text-[11px] text-gray-500'>
                    Perangkat aktif akan otomatis ditarik log presensinya oleh crontab / sync manual.
                  </div>
                </div>
                <label className='relative inline-flex items-center cursor-pointer'>
                  <input
                    type='checkbox'
                    checked={deviceForm.isActive}
                    onChange={(e) => setDeviceForm({ ...deviceForm, isActive: e.target.checked })}
                    className='sr-only peer'
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                </label>
              </div>

              {/* Modal Test Result Banner */}
              {modalTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                    modalTestResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className='flex items-center gap-2'>
                    {modalTestResult.success ? (
                      <CheckCircle2 className='w-4 h-4 text-emerald-600 flex-shrink-0' />
                    ) : (
                      <AlertTriangle className='w-4 h-4 text-rose-600 flex-shrink-0' />
                    )}
                    <span>{modalTestResult.message || modalTestResult.error}</span>
                  </div>
                  <button
                    type='button'
                    onClick={() => setModalTestResult(null)}
                    className='underline font-bold ml-2 cursor-pointer'
                  >
                    Tutup
                  </button>
                </div>
              )}

              {/* Modal Actions */}
              <div className='flex items-center justify-between pt-3 border-t border-gray-100'>
                <button
                  type='button'
                  onClick={handleTestModalDevice}
                  disabled={modalTesting || !deviceForm.cloudId || !deviceForm.apiToken}
                  className='inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 text-xs font-semibold transition cursor-pointer disabled:opacity-50'
                >
                  {modalTesting ? (
                    <>
                      <Loader2 className='w-3.5 h-3.5 animate-spin text-teal-600' />
                      Menguji...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className='w-3.5 h-3.5 text-teal-600' />
                      Uji Koneksi
                    </>
                  )}
                </button>

                <div className='flex items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => setShowDeviceModal(false)}
                    className='px-4 py-2 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 font-semibold transition cursor-pointer'
                  >
                    Batal
                  </button>
                  <button
                    type='submit'
                    disabled={savingDevice}
                    className='inline-flex items-center gap-1.5 px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl transition shadow-2xs cursor-pointer disabled:opacity-50'
                  >
                    {savingDevice ? (
                      <>
                        <Loader2 className='w-3.5 h-3.5 animate-spin' />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Check className='w-4 h-4' />
                        {editingDevice ? 'Simpan Perubahan' : 'Tambahkan Perangkat'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default function WorkLocationSettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Memuat pengaturan lokasi kerja & geofencing...</div>}>
      <WorkLocationSettingsContent />
    </Suspense>
  )
}
