// src/lib/fingerspotSync.js
import { prisma } from './prisma.js'
import { calculateAttendancePenalty } from './attendanceCalculator.js'

/**
 * Mengambil atau membuat pengaturan default global Fingerspot
 */
export async function getFingerspotSettings() {
  let settings = await prisma.fingerspotSettings.findFirst()
  if (!settings) {
    settings = await prisma.fingerspotSettings.create({
      data: {
        apiUrl: 'https://developer.fingerspot.io/api',
        apiToken: 'VI0IOGL703ZGROFY',
        cloudId: 'C263889803072930',
        deviceSn: 'FSPOT-GUDANG-01',
        deviceName: 'Mesin Fingerspot Gudang',
        syncEnabled: true,
        simulationMode: false,
        autoSyncInterval: 30,
        cronSecret: 'san_fingerspot_cron_key_2026',
        lastSyncStatus: 'NO_DATA',
        lastSyncMessage: 'Belum pernah disinkronkan',
        lastSyncCount: 0,
      },
    })
  }
  return settings
}

/**
 * Memperbarui pengaturan global Fingerspot
 */
export async function updateFingerspotSettings(data) {
  const current = await getFingerspotSettings()
  const updated = await prisma.fingerspotSettings.update({
    where: { id: current.id },
    data: {
      ...data,
      updatedAt: new Date(),
    },
  })
  return updated
}

/**
 * Mengambil daftar seluruh perangkat Fingerspot
 * Jika belum ada data, otomatis inisialisasi device pertama dari kredensial default
 */
export async function getFingerspotDevices() {
  let devices = await prisma.fingerspotDevice.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })

  // Auto-seed device pertama jika tabel masih kosong
  if (devices.length === 0) {
    const defaultDevice = await prisma.fingerspotDevice.create({
      data: {
        deviceName: 'Mesin Fingerspot Gudang',
        deviceSn: 'FSPOT-GUDANG-01',
        cloudId: 'C263889803072930',
        apiToken: 'VI0IOGL703ZGROFY',
        apiUrl: 'https://developer.fingerspot.io/api',
        locationLabel: 'Gudang',
        isActive: true,
        sortOrder: 1,
        lastSyncStatus: 'STANDBY',
        lastSyncMsg: 'Perangkat siap digunakan',
      },
    })
    devices = [defaultDevice]
  }

  return devices
}

/**
 * Mengambil perangkat berdasarkan ID
 */
export async function getFingerspotDeviceById(id) {
  return prisma.fingerspotDevice.findUnique({
    where: { id },
  })
}

/**
 * Membuat perangkat Fingerspot baru
 */
export async function createFingerspotDevice(data) {
  return prisma.fingerspotDevice.create({
    data: {
      deviceName: data.deviceName?.trim() || 'Mesin Fingerspot',
      deviceSn: data.deviceSn?.trim() || '',
      cloudId: data.cloudId?.trim() || '',
      apiToken: data.apiToken?.trim() || '',
      apiUrl: data.apiUrl?.trim() || 'https://developer.fingerspot.io/api',
      locationLabel: data.locationLabel?.trim() || '',
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      sortOrder: Number(data.sortOrder) || 0,
      lastSyncStatus: 'STANDBY',
      lastSyncMsg: 'Baru ditambahkan',
    },
  })
}

/**
 * Memperbarui data perangkat Fingerspot
 */
export async function updateFingerspotDevice(id, data) {
  return prisma.fingerspotDevice.update({
    where: { id },
    data: {
      ...data,
      updatedAt: new Date(),
    },
  })
}

/**
 * Menghapus perangkat Fingerspot
 */
export async function deleteFingerspotDevice(id) {
  return prisma.fingerspotDevice.delete({
    where: { id },
  })
}

function parseIsoDateUtc(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(Date.UTC(y, m - 1, d))
}

function formatUtcDate(d) {
  return d.toISOString().split('T')[0]
}

function buildDateRangeList(startDate, endDate, { skipSundays = true, maxDays = 45 } = {}) {
  const todayStr = new Date().toISOString().split('T')[0]
  const sStr = startDate || todayStr
  const eStr = endDate || sStr
  if (sStr === eStr) return [sStr]

  const start = parseIsoDateUtc(sStr)
  const end = parseIsoDateUtc(eStr)
  if (!start || !end || start > end) return [sStr]

  const list = []
  const cur = new Date(start.getTime())
  while (cur <= end && list.length < maxDays) {
    if (!skipSundays || cur.getUTCDay() !== 0) {
      list.push(formatUtcDate(cur))
    }
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return list.length > 0 ? list : [sStr]
}

function chunkDateRange(startDate, endDate, chunkDays = 2) {
  const todayStr = new Date().toISOString().split('T')[0]
  const sStr = startDate || todayStr
  const eStr = endDate || sStr
  const start = parseIsoDateUtc(sStr)
  const end = parseIsoDateUtc(eStr)
  if (!start || !end || start > end) return [{ start: sStr, end: eStr }]

  const chunks = []
  const cur = new Date(start.getTime())
  while (cur <= end) {
    const chunkEnd = new Date(cur.getTime())
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + chunkDays - 1)
    if (chunkEnd > end) chunkEnd.setTime(end.getTime())
    chunks.push({ start: formatUtcDate(cur), end: formatUtcDate(chunkEnd) })
    cur.setTime(chunkEnd.getTime())
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return chunks
}

/**
 * Memanggil API Fingerspot.iO Cloud untuk mengambil log scan presensi dari 1 perangkat spesifik
 */
export async function fetchFingerspotAttLog({
  startDate,
  endDate,
  device = null,
  settings = null,
  forceMock = false,
}) {
  const cfg = settings || (await getFingerspotSettings())
  const isSimulation = Boolean(forceMock || cfg.simulationMode)

  const activeApiUrl = (device?.apiUrl || cfg.apiUrl || 'https://developer.fingerspot.io/api').replace(/\/+$/, '')
  const activeApiToken = (device?.apiToken || cfg.apiToken || '').trim()
  const activeCloudId = (device?.cloudId || cfg.cloudId || '').trim()
  const activeDeviceSn = (device?.deviceSn || cfg.deviceSn || '').trim()
  const activeDeviceName = (device?.deviceName || cfg.deviceName || 'Mesin Fingerspot').trim()
  const activeLocation = (device?.locationLabel || 'Gudang').trim()

  // 1. Jika belum ada kredensial dan simulasi tidak aktif -> Mode Standby (Siaga)
  if (!activeApiToken || !activeCloudId) {
    if (!isSimulation) {
      return {
        success: true,
        isStandby: true,
        deviceId: device?.id || null,
        deviceName: activeDeviceName,
        message: `Perangkat "${activeDeviceName}" dalam mode siaga: Cloud ID atau API Token belum diisi.`,
        data: [],
      }
    }
  }

  // 2. Jika mode simulasi aktif (atau dipaksa via parameter)
  if (isSimulation) {
    const targetDates = buildDateRangeList(startDate, endDate, { skipSundays: true, maxDays: 45 })
    const emps = await prisma.employee.findMany({
      where: {
        OR: [
          { location: { contains: activeLocation || 'gudang', mode: 'insensitive' } },
          { dept: { contains: 'fullfilment', mode: 'insensitive' } },
          { dept: { contains: 'supplychain', mode: 'insensitive' } },
        ],
      },
      select: { id: true, nik: true, name: true, location: true, dept: true },
      take: 20,
    })

    const now = new Date()
    const todayIso = now.toISOString().split('T')[0]
    const mockLogs = []

    targetDates.forEach((targetDate, dayIdx) => {
      const isPastOrEvening = targetDate < todayIso || now.getHours() >= 17
      emps.forEach((emp, idx) => {
        let inH = 8
        let inM = ((idx + dayIdx) * 3) % 25 // 08:00 s/d 08:24
        if ((idx + dayIdx) % 7 === 3) {
          inH = 8
          inM = 45 // Late >20 min
        } else if ((idx + dayIdx) % 5 === 0) {
          inH = 7
          inM = 55 // On time
        }
        const inTimeStr = `${String(inH).padStart(2, '0')}:${String(inM).padStart(2, '0')}:15`
        const outTimeStr = '17:05:30'

        // Log Check-In
        mockLogs.push({
          pin: String(emp.id),
          scan_date: `${targetDate} ${inTimeStr}`,
          status_scan: 1,
          verify: 1,
          sn: activeDeviceSn || 'FSPOT-01',
          deviceName: activeDeviceName,
          deviceId: device?.id || null,
          locationLabel: activeLocation,
        })

        // Log Check-Out (jika sore / tanggal lampau)
        if (isPastOrEvening) {
          mockLogs.push({
            pin: String(emp.id),
            scan_date: `${targetDate} ${outTimeStr}`,
            status_scan: 2,
            verify: 1,
            sn: activeDeviceSn || 'FSPOT-01',
            deviceName: activeDeviceName,
            deviceId: device?.id || null,
            locationLabel: activeLocation,
          })
        }
      })
    })

    const rangeLabel = targetDates.length > 1
      ? `${targetDates[0]} s/d ${targetDates[targetDates.length - 1]}`
      : targetDates[0]

    return {
      success: true,
      isMock: true,
      deviceId: device?.id || null,
      deviceName: activeDeviceName,
      message: `[Simulasi ${activeDeviceName}] ${mockLogs.length} scan log (${targetDates.length} hari kerja: ${rangeLabel}) untuk ${emps.length} karyawan`,
      data: mockLogs,
    }
  }

  // 3. Panggilan Riil ke Fingerspot.iO Cloud API (di-chunk per 5 hari agar aman untuk rentang panjang)
  try {
    const endpoint = `${activeApiUrl}/get_attlog`
    const chunks = chunkDateRange(startDate, endDate, 2)
    const rawData = []
    let lastApiMessage = ''

    for (const chunk of chunks) {
      const payload = {
        trans_id: `${Date.now()}`,
        cloud_id: activeCloudId,
        start_date: chunk.start,
        end_date: chunk.end,
      }
      if (activeDeviceSn) {
        payload.device_sn = activeDeviceSn
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activeApiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errText = await res.text()
        return {
          success: false,
          deviceId: device?.id || null,
          deviceName: activeDeviceName,
          error: `Gagal memanggil API Fingerspot ${activeDeviceName} (${chunk.start}..${chunk.end}, HTTP ${res.status}): ${errText}`,
          data: [],
        }
      }

      const result = await res.json()
      if (result && result.success === false) {
        const errCode = result.error_code ? `[${result.error_code}] ` : ''
        const errMsg = result.message || result.error || 'Permintaan ditolak oleh Fingerspot Cloud'
        return {
          success: false,
          deviceId: device?.id || null,
          deviceName: activeDeviceName,
          error: `Fingerspot Cloud ${activeDeviceName}: ${errCode}${errMsg}`,
          data: [],
        }
      }
      if (result.message) lastApiMessage = result.message
      const chunkRows = Array.isArray(result) ? result : result.data || []
      rawData.push(...chunkRows)
    }

    // Pasang metadata perangkat ke setiap log
    const enrichedLogs = rawData.map((item) => ({
      ...item,
      sn: item.sn || item.device_sn || activeDeviceSn,
      deviceName: activeDeviceName,
      deviceId: device?.id || null,
      locationLabel: activeLocation,
    }))

    return {
      success: true,
      isMock: false,
      deviceId: device?.id || null,
      deviceName: activeDeviceName,
      message: lastApiMessage || `Berhasil mengambil ${enrichedLogs.length} scan log dari ${activeDeviceName}`,
      data: enrichedLogs,
    }
  } catch (err) {
    console.error(`Error fetching Fingerspot attlog for ${activeDeviceName}:`, err)
    return {
      success: false,
      deviceId: device?.id || null,
      deviceName: activeDeviceName,
      error: `Kesalahan jaringan saat memanggil ${activeDeviceName}: ${err.message}`,
      data: [],
    }
  }
}

/**
 * Menjalankan penarikan log dari SEMUA perangkat aktif secara paralel/sekuensial
 * dan memperbarui status sinkronisasi masing-masing perangkat.
 */
export async function fetchAllDeviceAttLogs({ startDate, endDate, forceMock = false }) {
  const settings = await getFingerspotSettings()
  const devices = await getFingerspotDevices()
  const activeDevices = devices.filter((d) => d.isActive)

  if (activeDevices.length === 0) {
    return {
      success: true,
      isStandby: true,
      message: 'Tidak ada perangkat Fingerspot aktif untuk disinkronkan.',
      allLogs: [],
      deviceResults: [],
      totalFetched: 0,
    }
  }

  const allLogs = []
  const deviceResults = []

  for (const device of activeDevices) {
    const fetchRes = await fetchFingerspotAttLog({
      startDate,
      endDate,
      device,
      settings,
      forceMock,
    })

    const syncStatus = fetchRes.isStandby
      ? 'STANDBY'
      : fetchRes.success
      ? (fetchRes.data?.length > 0 ? 'SUCCESS' : 'NO_DATA')
      : 'ERROR'

    const syncCount = fetchRes.data?.length || 0
    const syncMsg = fetchRes.error || fetchRes.message || 'Selesai'

    // Update status di tabel FingerspotDevice
    try {
      await updateFingerspotDevice(device.id, {
        lastSyncAt: new Date(),
        lastSyncStatus: syncStatus,
        lastSyncCount: syncCount,
        lastSyncMsg: syncMsg,
      })
    } catch (dbErr) {
      console.error(`Failed to update device status for ${device.deviceName}:`, dbErr)
    }

    deviceResults.push({
      deviceId: device.id,
      deviceName: device.deviceName,
      cloudId: device.cloudId,
      status: syncStatus,
      count: syncCount,
      message: syncMsg,
      isMock: Boolean(fetchRes.isMock),
      error: fetchRes.error || null,
    })

    if (fetchRes.success && Array.isArray(fetchRes.data)) {
      allLogs.push(...fetchRes.data)
    }
  }

  return {
    success: true,
    isMock: Boolean(forceMock || settings.simulationMode),
    allLogs,
    deviceResults,
    totalFetched: allLogs.length,
    message: `Selesai menarik data dari ${activeDevices.length} perangkat. Total ${allLogs.length} scan log terkumpul.`,
  }
}

/**
 * Mengekstrak bagian tanggal (YYYY-MM-DD) & jam (HH:MM) terstandardisasi dari timestamp scan.
 */
function extractDateTimeParts(rawDateStr) {
  const raw = String(rawDateStr || '').trim()
  if (!raw) return null

  let datePart = ''
  let timePart = ''

  if (raw.includes('T')) {
    const parts = raw.split('T')
    datePart = parts[0]
    timePart = (parts[1] || '').slice(0, 5)
  } else if (raw.includes(' ')) {
    const parts = raw.split(/\s+/)
    datePart = parts[0]
    timePart = (parts[1] || '').slice(0, 5)
  } else {
    datePart = raw.slice(0, 10)
  }

  if (datePart.includes('/')) {
    const segs = datePart.split('/')
    if (segs[0]?.length <= 2 && segs[2]?.length === 4) {
      datePart = `${segs[2]}-${segs[1].padStart(2, '0')}-${segs[0].padStart(2, '0')}`
    }
  }

  // Normalisasi format HH:MM (mis. '7:29' -> '07:29')
  if (/^\d{1,2}:\d{2}/.test(timePart)) {
    const [hh, mm] = timePart.split(':')
    timePart = `${hh.padStart(2, '0')}:${mm.slice(0, 2)}`
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !/^\d{2}:\d{2}$/.test(timePart)) {
    return null
  }
  return { datePart, timePart }
}

/**
 * Membangun peta lookup karyawan 5-tier (termasuk multi-PIN dipisah koma pada fingerspotPin).
 */
function buildEmployeeLookup(employees = []) {
  const empByFingerspotPin = new Map()
  const empById = new Map()
  const empByNik = new Map()
  const empByName = new Map()

  for (const emp of employees) {
    if (emp.fingerspotPin && String(emp.fingerspotPin).trim()) {
      const pins = String(emp.fingerspotPin)
        .split(/[,;|]+/)
        .map((p) => p.trim())
        .filter(Boolean)
      for (const p of pins) {
        if (!empByFingerspotPin.has(p)) empByFingerspotPin.set(p, emp)
        if (!empByFingerspotPin.has(p.toLowerCase())) empByFingerspotPin.set(p.toLowerCase(), emp)
      }
    }
    empById.set(String(emp.id), emp)
    if (emp.nik) empByNik.set(String(emp.nik).trim().toLowerCase(), emp)
    if (emp.name) empByName.set(String(emp.name).trim().toLowerCase(), emp)
  }

  return { empByFingerspotPin, empById, empByNik, empByName }
}

/**
 * Menghasilkan kandidat saran karyawan untuk PIN dari file yang belum cocok otomatis.
 */
function suggestEmployeesForUnmatched(pin, fileName, employees = []) {
  const pinStr = String(pin || '').trim()
  const nameLower = String(fileName || '').trim().toLowerCase()
  const nameTokens = nameLower.split(/\s+/).filter((t) => t.length >= 2)
  const scored = []

  for (const emp of employees) {
    let score = 0
    const empNik = String(emp.nik || '').trim()
    const empNameLower = String(emp.name || '').trim().toLowerCase()

    // Deteksi typo 1 digit nol pada NIK panjang di mesin (mis. 2309010013 vs 23090100013)
    if (pinStr.length >= 8 && empNik.length >= 8) {
      if (empNik === pinStr) score += 100
      else if (empNik.slice(0, 6) === pinStr.slice(0, 6) && empNik.slice(-4) === pinStr.slice(-4)) score += 85
      else if (empNik.includes(pinStr) || pinStr.includes(empNik)) score += 70
    }

    if (nameLower && empNameLower) {
      if (empNameLower === nameLower) score += 90
      else if (empNameLower.includes(nameLower)) score += 45
      else if (nameTokens.length > 0) {
        const matchedTokens = nameTokens.filter((t) => empNameLower.includes(t))
        if (matchedTokens.length === nameTokens.length) score += 40
        else if (matchedTokens.length > 0) score += matchedTokens.length * 18
      }
    }

    if (score >= 30) {
      scored.push({
        id: emp.id,
        name: emp.name,
        nik: emp.nik,
        dept: emp.dept,
        location: emp.location,
        score,
      })
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 3)
}

/**
 * Menganalisis sumber SN scan terhadap daftar perangkat Fingerspot yang sudah didaftarkan (khususnya mesin Gudang).
 */
export function analyzeFingerspotSources(rawLogs = [], registeredDevices = []) {
  const deviceByKey = new Map()
  for (const dev of registeredDevices) {
    const cloudKey = String(dev.cloudId || '').trim().toUpperCase()
    const snKey = String(dev.deviceSn || '').trim().toUpperCase()
    if (cloudKey) deviceByKey.set(cloudKey, dev)
    if (snKey) deviceByKey.set(snKey, dev)
  }

  const snBuckets = new Map()

  for (const item of rawLogs) {
    const rawSn = String(item.sn || item.device_sn || 'TANPA-SN').trim() || 'TANPA-SN'
    const snKey = rawSn.toUpperCase()
    const matchedDevice = deviceByKey.get(snKey) || null
    const dt = extractDateTimeParts(item.scan_date || item.scanDate || item.waktu || item.timestamp)
    const pin = String(item.pin || item.PIN || item.scan_id || item.nik || '').trim()

    if (!snBuckets.has(snKey)) {
      snBuckets.set(snKey, {
        sn: rawSn,
        snKey,
        isRegistered: Boolean(matchedDevice),
        isActiveDevice: matchedDevice ? Boolean(matchedDevice.isActive) : false,
        isGudang: matchedDevice
          ? /gudang/i.test(`${matchedDevice.locationLabel || ''} ${matchedDevice.deviceName || ''}`)
          : false,
        deviceId: matchedDevice?.id || null,
        deviceName: matchedDevice?.deviceName || item.deviceName || `Mesin Tidak Terdaftar (${rawSn})`,
        deviceSn: matchedDevice?.deviceSn || rawSn,
        cloudId: matchedDevice?.cloudId || rawSn,
        locationLabel: matchedDevice?.locationLabel || item.locationLabel || item.location || 'Belum Terdaftar',
        totalScans: 0,
        uniquePins: new Set(),
        dateMin: null,
        dateMax: null,
      })
    }

    const bucket = snBuckets.get(snKey)
    bucket.totalScans += 1
    if (pin) bucket.uniquePins.add(pin)
    if (dt?.datePart) {
      if (!bucket.dateMin || dt.datePart < bucket.dateMin) bucket.dateMin = dt.datePart
      if (!bucket.dateMax || dt.datePart > bucket.dateMax) bucket.dateMax = dt.datePart
    }
  }

  // Sertakan mesin terdaftar yang belum punya baris scan di file sebagai referensi visual HR
  for (const dev of registeredDevices) {
    const cloudKey = String(dev.cloudId || '').trim().toUpperCase()
    const snKey = String(dev.deviceSn || '').trim().toUpperCase()
    if ((cloudKey && snBuckets.has(cloudKey)) || (snKey && snBuckets.has(snKey))) {
      continue
    }
    const primarySn = dev.cloudId || dev.deviceSn || dev.id
    const primaryKey = String(primarySn).trim().toUpperCase()
    snBuckets.set(primaryKey, {
      sn: primarySn,
      snKey: primaryKey,
      isRegistered: true,
      isActiveDevice: Boolean(dev.isActive),
      isGudang: /gudang/i.test(`${dev.locationLabel || ''} ${dev.deviceName || ''}`),
      deviceId: dev.id,
      deviceName: dev.deviceName,
      deviceSn: dev.deviceSn,
      cloudId: dev.cloudId,
      locationLabel: dev.locationLabel || 'Gudang',
      totalScans: 0,
      uniquePins: new Set(),
      dateMin: null,
      dateMax: null,
    })
  }

  return Array.from(snBuckets.values())
    .map((b) => ({
      sn: b.sn,
      isRegistered: b.isRegistered,
      isActiveDevice: b.isActiveDevice,
      isGudang: b.isGudang,
      deviceId: b.deviceId,
      deviceName: b.deviceName,
      deviceSn: b.deviceSn,
      cloudId: b.cloudId,
      locationLabel: b.locationLabel,
      totalScans: b.totalScans,
      uniquePinsCount: b.uniquePins.size,
      dateMin: b.dateMin,
      dateMax: b.dateMax,
    }))
    .sort((a, b) => {
      if (a.isRegistered !== b.isRegistered) return a.isRegistered ? -1 : 1
      return b.totalScans - a.totalScans
    })
}

/**
 * Membangun rencana penggabungan (True Merge Plan) tanpa langsung menulis ke database.
 * Digunakan bersama oleh Preview Summary (dry-run) dan Commit Merge agar logikanya selalu konsisten 100%.
 */
export async function buildFingerspotMergePlan(
  rawLogs = [],
  {
    sourceLabel = 'Mesin Fingerspot',
    selectedSns = null,
    gudangOnly = false,
    pinMappings = {},
  } = {}
) {
  const [employees, registeredDevices] = await Promise.all([
    prisma.employee.findMany({
      select: {
        id: true,
        nik: true,
        name: true,
        fingerspotPin: true,
        location: true,
        dept: true,
        workLocationCode: true,
      },
    }),
    getFingerspotDevices(),
  ])

  const registeredDevicesPayload = registeredDevices.map((d) => ({
    id: d.id,
    deviceName: d.deviceName,
    deviceSn: d.deviceSn,
    cloudId: d.cloudId,
    locationLabel: d.locationLabel,
    isActive: d.isActive,
    isGudang: /gudang/i.test(`${d.locationLabel || ''} ${d.deviceName || ''}`),
  }))

  const deviceSummary = analyzeFingerspotSources(rawLogs, registeredDevices)

  if (!Array.isArray(rawLogs) || rawLogs.length === 0) {
    return {
      success: true,
      registeredDevices: registeredDevicesPayload,
      deviceSummary,
      stats: {
        totalScans: 0,
        filteredScans: 0,
        dailyGroups: 0,
        matchedEmployees: 0,
        createCount: 0,
        mergeUpdateCount: 0,
        unchangedCount: 0,
        skippedUnmatchedCount: 0,
      },
      employeeSummary: [],
      dailyPreview: [],
      unmatchedPins: [],
      mergeOperations: [],
      errors: [],
    }
  }

  // Bangun lookup mesin terdaftar untuk enrich nama & lokasi device
  const deviceByKey = new Map()
  const registeredGudangKeys = new Set()
  for (const dev of registeredDevices) {
    const cloudKey = String(dev.cloudId || '').trim().toUpperCase()
    const snKey = String(dev.deviceSn || '').trim().toUpperCase()
    if (cloudKey) deviceByKey.set(cloudKey, dev)
    if (snKey) deviceByKey.set(snKey, dev)
    const isGudang = dev.isActive && /gudang/i.test(`${dev.locationLabel || ''} ${dev.deviceName || ''}`)
    if (isGudang) {
      if (cloudKey) registeredGudangKeys.add(cloudKey)
      if (snKey) registeredGudangKeys.add(snKey)
    }
  }

  let allowedSnSet = null
  if (Array.isArray(selectedSns)) {
    allowedSnSet = new Set(selectedSns.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))
  } else if (gudangOnly && registeredGudangKeys.size > 0) {
    allowedSnSet = registeredGudangKeys
  }

  const lookup = buildEmployeeLookup(employees)
  const normalizedPinMappings = new Map()
  if (pinMappings && typeof pinMappings === 'object') {
    for (const [k, v] of Object.entries(pinMappings)) {
      const empIdNum = Number(v)
      if (k && Number.isFinite(empIdNum) && empIdNum > 0) {
        const emp = lookup.empById.get(String(empIdNum))
        if (emp) normalizedPinMappings.set(String(k).trim(), emp)
      }
    }
  }

  const matchedEmpDateGroups = new Map() // `${emp.id}___${datePart}`
  const unmatchedMap = new Map() // `${pin}___${sn}`
  let filteredScans = 0
  let dateMin = null
  let dateMax = null

  for (const item of rawLogs) {
    const rawSn = String(item.sn || item.device_sn || '').trim()
    const snKey = (rawSn || 'TANPA-SN').toUpperCase()

    if (allowedSnSet && !allowedSnSet.has(snKey)) {
      continue
    }

    const rawPin = String(item.pin || item.PIN || item.scan_id || item.nik || '').trim()
    const itemName = String(item.name || item.nama || '').trim()
    const dt = extractDateTimeParts(item.scan_date || item.scanDate || item.waktu || item.timestamp)
    if (!rawPin || !dt) continue

    filteredScans += 1
    const { datePart, timePart } = dt
    if (!dateMin || datePart < dateMin) dateMin = datePart
    if (!dateMax || datePart > dateMax) dateMax = datePart

    // Pencocokan 5-Tier
    let matchedEmp = null
    let matchMethod = null
    if (normalizedPinMappings.has(rawPin)) {
      matchedEmp = normalizedPinMappings.get(rawPin)
      matchMethod = 'manual_mapping'
    } else if (lookup.empByFingerspotPin.has(rawPin) || lookup.empByFingerspotPin.has(rawPin.toLowerCase())) {
      matchedEmp = lookup.empByFingerspotPin.get(rawPin) || lookup.empByFingerspotPin.get(rawPin.toLowerCase())
      matchMethod = 'fingerspotPin'
    } else if (lookup.empById.has(rawPin)) {
      matchedEmp = lookup.empById.get(rawPin)
      matchMethod = 'employeeId'
    } else if (lookup.empByNik.has(rawPin.toLowerCase())) {
      matchedEmp = lookup.empByNik.get(rawPin.toLowerCase())
      matchMethod = 'nik'
    } else if (itemName && lookup.empByName.has(itemName.toLowerCase())) {
      matchedEmp = lookup.empByName.get(itemName.toLowerCase())
      matchMethod = 'name'
    } else if (lookup.empByName.has(rawPin.toLowerCase())) {
      matchedEmp = lookup.empByName.get(rawPin.toLowerCase())
      matchMethod = 'name'
    }

    const matchedDevice = deviceByKey.get(snKey) || null
    const resolvedDeviceName =
      matchedDevice?.deviceName ||
      item.deviceName ||
      (rawSn ? `Fingerspot (${rawSn})` : 'Fingerspot')
    const resolvedLocation =
      matchedDevice?.locationLabel ||
      item.locationLabel ||
      item.location ||
      ''

    if (!matchedEmp) {
      const umKey = `${rawPin}___${snKey}`
      if (!unmatchedMap.has(umKey)) {
        unmatchedMap.set(umKey, {
          pin: rawPin,
          name: itemName,
          sn: rawSn || 'TANPA-SN',
          deviceName: resolvedDeviceName,
          scanCount: 0,
          dates: new Set(),
          suggestedEmployees: suggestEmployeesForUnmatched(rawPin, itemName, employees),
        })
      }
      const um = unmatchedMap.get(umKey)
      um.scanCount += 1
      um.dates.add(datePart)
      if (!um.name && itemName) um.name = itemName
      continue
    }

    const groupKey = `${matchedEmp.id}___${datePart}`
    if (!matchedEmpDateGroups.has(groupKey)) {
      matchedEmpDateGroups.set(groupKey, {
        employee: matchedEmp,
        date: datePart,
        pinsSeen: new Set(),
        matchMethod,
        scans: [],
      })
    }

    const grp = matchedEmpDateGroups.get(groupKey)
    grp.pinsSeen.add(rawPin)
    grp.scans.push({
      time: timePart,
      pin: rawPin,
      deviceName: resolvedDeviceName,
      deviceSn: rawSn,
      locationLabel: resolvedLocation,
    })
  }

  // Batch fetch existing Attendance records untuk True Merge
  const uniqueEmpIds = Array.from(new Set(Array.from(matchedEmpDateGroups.values()).map((g) => g.employee.id)))
  const uniqueDates = Array.from(new Set(Array.from(matchedEmpDateGroups.values()).map((g) => g.date)))

  const existingRows =
    uniqueEmpIds.length > 0 && uniqueDates.length > 0
      ? await prisma.attendance.findMany({
          where: {
            empId: { in: uniqueEmpIds },
            date: { in: uniqueDates },
          },
        })
      : []

  const existingByKey = new Map()
  for (const row of existingRows) {
    existingByKey.set(`${row.empId}___${row.date}`, row)
  }

  let createCount = 0
  let mergeUpdateCount = 0
  let unchangedCount = 0
  const mergeOperations = []
  const dailyPreview = []
  const employeeSummaryMap = new Map()
  const errors = []

  const sortedGroups = Array.from(matchedEmpDateGroups.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return a.employee.name.localeCompare(b.employee.name)
  })

  for (const group of sortedGroups) {
    const { employee, date, scans, pinsSeen, matchMethod } = group
    scans.sort((a, b) => a.time.localeCompare(b.time))

    const batchEarliest = scans[0]
    const batchLatest =
      scans.length > 1 && scans[scans.length - 1].time !== batchEarliest.time
        ? scans[scans.length - 1]
        : null

    const existing = existingByKey.get(`${employee.id}___${date}`) || null

    // Kumpulkan semua waktu valid (existing DB + batch baru) untuk True Merge min/max
    const existingIn = existing?.checkIn && /^\d{2}:\d{2}/.test(existing.checkIn) ? existing.checkIn.slice(0, 5) : null
    const existingOut = existing?.checkOut && /^\d{2}:\d{2}/.test(existing.checkOut) ? existing.checkOut.slice(0, 5) : null

    const allTimes = [...scans.map((s) => s.time)]
    if (existingIn) allTimes.push(existingIn)
    if (existingOut) allTimes.push(existingOut)
    allTimes.sort((a, b) => a.localeCompare(b))

    const mergedCheckIn = allTimes[0]
    const candidateLast = allTimes[allTimes.length - 1]
    const mergedCheckOut = candidateLast && candidateLast !== mergedCheckIn ? candidateLast : null

    // Pertahankan lokasi sumber pemenang waktu masuk & pulang
    const batchInLoc = `${batchEarliest.deviceName}${batchEarliest.locationLabel ? ` (${batchEarliest.locationLabel})` : ''}`
    const batchOutTarget = batchLatest || batchEarliest
    const batchOutLoc = `${batchOutTarget.deviceName}${batchOutTarget.locationLabel ? ` (${batchOutTarget.locationLabel})` : ''}`

    const existingWonIn = Boolean(existingIn && existingIn <= batchEarliest.time)
    const existingWonOut = Boolean(
      mergedCheckOut && existingOut && existingOut >= (batchLatest?.time || batchEarliest.time)
    )

    const inLocLabel = existingWonIn ? existing.checkInLocation || batchInLoc : batchInLoc
    const outLocLabel = mergedCheckOut
      ? existingWonOut
        ? existing.checkOutLocation || batchOutLoc
        : batchOutLoc
      : null

    const penaltyCalc = await calculateAttendancePenalty({
      clockInTime: mergedCheckIn,
      date,
      locationCode: employee.workLocationCode || 'gudang',
      locationName: employee.location || 'Gudang',
      deptName: employee.dept || 'Fullfilment',
    })

    const finalStatus = penaltyCalc.status || 'Present'
    const finalLateMin = penaltyCalc.lateMinutes || 0
    const finalPenalty = penaltyCalc.penaltyAmount || 0

    let actionType = 'CREATE'
    if (existing) {
      if (existingIn === mergedCheckIn && (existingOut || null) === (mergedCheckOut || null)) {
        actionType = 'UNCHANGED'
      } else if (existingIn === mergedCheckIn && !existingOut && mergedCheckOut) {
        actionType = 'MERGE_ADD_OUT'
      } else {
        actionType = 'MERGE_UPDATE'
      }
    }

    if (actionType === 'CREATE') createCount += 1
    else if (actionType === 'UNCHANGED') unchangedCount += 1
    else mergeUpdateCount += 1

    const deviceList = Array.from(new Set(scans.map((s) => s.deviceName)))
    let finalNote = penaltyCalc.penaltyLabel
      ? `${penaltyCalc.penaltyLabel} | ${sourceLabel}`
      : `Merge ${sourceLabel}`
    finalNote += ` [Masuk: ${existingWonIn ? existing.checkInLocation || 'DB' : batchEarliest.deviceName} (${mergedCheckIn})]`
    if (mergedCheckOut) {
      finalNote += ` [Pulang: ${existingWonOut ? existing.checkOutLocation || 'DB' : batchOutTarget.deviceName} (${mergedCheckOut})]`
    }

    mergeOperations.push({
      actionType,
      empId: employee.id,
      empName: employee.name,
      date,
      checkIn: mergedCheckIn,
      checkOut: mergedCheckOut,
      status: finalStatus,
      lateMinutes: finalLateMin,
      penaltyAmount: finalPenalty,
      checkInLocation: inLocLabel,
      checkOutLocation: outLocLabel,
      note: finalNote,
    })

    dailyPreview.push({
      empId: employee.id,
      empName: employee.name,
      empNik: employee.nik,
      dept: employee.dept,
      date,
      pins: Array.from(pinsSeen),
      matchMethod,
      devices: deviceList,
      scansCount: scans.length,
      existingCheckIn: existingIn,
      existingCheckOut: existingOut,
      fileEarliest: batchEarliest.time,
      fileLatest: batchLatest ? batchLatest.time : null,
      mergedCheckIn,
      mergedCheckOut,
      status: finalStatus,
      lateMinutes: finalLateMin,
      actionType,
    })

    if (!employeeSummaryMap.has(employee.id)) {
      employeeSummaryMap.set(employee.id, {
        empId: employee.id,
        empName: employee.name,
        empNik: employee.nik,
        dept: employee.dept,
        location: employee.location,
        pins: new Set(),
        matchMethod,
        devices: new Set(),
        totalScans: 0,
        totalDays: 0,
        createDays: 0,
        mergeDays: 0,
        unchangedDays: 0,
        lateDays: 0,
        dateMin: date,
        dateMax: date,
      })
    }
    const empSum = employeeSummaryMap.get(employee.id)
    pinsSeen.forEach((p) => empSum.pins.add(p))
    deviceList.forEach((d) => empSum.devices.add(d))
    empSum.totalScans += scans.length
    empSum.totalDays += 1
    if (actionType === 'CREATE') empSum.createDays += 1
    else if (actionType === 'UNCHANGED') empSum.unchangedDays += 1
    else empSum.mergeDays += 1
    if (finalStatus === 'Late') empSum.lateDays += 1
    if (date < empSum.dateMin) empSum.dateMin = date
    if (date > empSum.dateMax) empSum.dateMax = date
  }

  const unmatchedPins = Array.from(unmatchedMap.values())
    .map((u) => {
      errors.push(`PIN/ID "${u.pin}" (${u.name || '-'}) pada mesin ${u.deviceName} belum cocok di master Karyawan (${u.scanCount} scan)`)
      return {
        pin: u.pin,
        name: u.name,
        sn: u.sn,
        deviceName: u.deviceName,
        scanCount: u.scanCount,
        daysCount: u.dates.size,
        suggestedEmployees: u.suggestedEmployees,
      }
    })
    .sort((a, b) => b.scanCount - a.scanCount)

  const skippedUnmatchedCount = unmatchedPins.reduce((acc, u) => acc + u.daysCount, 0)

  const employeeSummary = Array.from(employeeSummaryMap.values())
    .map((e) => ({
      ...e,
      pins: Array.from(e.pins),
      devices: Array.from(e.devices),
    }))
    .sort((a, b) => a.empName.localeCompare(b.empName))

  return {
    success: true,
    registeredDevices: registeredDevicesPayload,
    deviceSummary,
    dateRange: { min: dateMin, max: dateMax },
    stats: {
      totalScans: rawLogs.length,
      filteredScans,
      dailyGroups: matchedEmpDateGroups.size,
      matchedEmployees: employeeSummary.length,
      createCount,
      mergeUpdateCount,
      unchangedCount,
      skippedUnmatchedCount,
      unmatchedPinsCount: unmatchedPins.length,
    },
    employeeSummary,
    dailyPreview,
    unmatchedPins,
    mergeOperations,
    errors,
  }
}

/**
 * Menghasilkan summary data & pratinjau merge sebelum benar-benar menulis ke DB Attendance.
 */
export async function previewFingerspotMerge(rawLogs = [], options = {}) {
  const plan = await buildFingerspotMergePlan(rawLogs, options)
  const { mergeOperations, ...summary } = plan
  return {
    ...summary,
    message: `Summary siap: ${plan.stats.dailyGroups} entri harian dari ${plan.stats.matchedEmployees} karyawan (${plan.stats.createCount} baru, ${plan.stats.mergeUpdateCount} merge dengan DB, ${plan.stats.unchangedCount} sama).`,
  }
}

/**
 * Memproses dan melakukan True Merge log scan menjadi presensi harian karyawan di DB Attendance.
 */
export async function processFingerspotLogs(
  rawLogs = [],
  {
    sourceLabel = 'Mesin Fingerspot (API)',
    selectedSns = null,
    gudangOnly = false,
    pinMappings = {},
  } = {}
) {
  if (!Array.isArray(rawLogs) || rawLogs.length === 0) {
    return {
      success: true,
      totalFetched: 0,
      processed: 0,
      savedCount: 0,
      createdCount: 0,
      mergedUpdatedCount: 0,
      unchangedCount: 0,
      matchedCount: 0,
      skippedCount: 0,
      errors: [],
      message: 'Tidak ada log scan untuk diproses',
    }
  }

  const plan = await buildFingerspotMergePlan(rawLogs, {
    sourceLabel,
    selectedSns,
    gudangOnly,
    pinMappings,
  })

  let createdSaved = 0
  let mergedSaved = 0
  const errors = [...plan.errors]

  for (const op of plan.mergeOperations) {
    if (op.actionType === 'UNCHANGED') continue

    try {
      await prisma.attendance.upsert({
        where: {
          empId_date: {
            empId: op.empId,
            date: op.date,
          },
        },
        create: {
          empId: op.empId,
          date: op.date,
          checkIn: op.checkIn,
          checkOut: op.checkOut,
          status: op.status,
          lateMinutes: op.lateMinutes,
          penaltyAmount: op.penaltyAmount,
          checkInLocation: op.checkInLocation,
          checkOutLocation: op.checkOutLocation,
          isWithinRadius: true,
          note: op.note,
        },
        update: {
          checkIn: op.checkIn || undefined,
          checkOut: op.checkOut || undefined,
          status: op.status,
          lateMinutes: op.lateMinutes,
          penaltyAmount: op.penaltyAmount,
          checkInLocation: op.checkInLocation,
          checkOutLocation: op.checkOutLocation || undefined,
          note: op.note,
        },
      })
      if (op.actionType === 'CREATE') createdSaved += 1
      else mergedSaved += 1
    } catch (err) {
      console.error(`Failed to upsert attendance for emp ${op.empId} on ${op.date}:`, err)
      errors.push(`Gagal menyimpan presensi ${op.empName} (${op.date}): ${err.message}`)
    }
  }

  const savedCount = createdSaved + mergedSaved

  return {
    success: true,
    totalFetched: rawLogs.length,
    filteredScans: plan.stats.filteredScans,
    groupedRecords: plan.stats.dailyGroups,
    matchedCount: plan.stats.dailyGroups,
    savedCount,
    createdCount: createdSaved,
    mergedUpdatedCount: mergedSaved,
    unchangedCount: plan.stats.unchangedCount,
    skippedCount: plan.stats.skippedUnmatchedCount,
    unmatchedPins: plan.unmatchedPins,
    deviceSummary: plan.deviceSummary,
    stats: plan.stats,
    errors,
    message: `Berhasil merge ${savedCount} presensi (${createdSaved} baru, ${mergedSaved} diperbarui/digabung, ${plan.stats.unchangedCount} sudah sama) dari ${plan.stats.filteredScans} scan log.`,
  }
}

export { normalizeFingerspotRows } from './fingerspotExcelParser.js'
