// src/lib/fingerspotFiaParser.js

/**
 * Decoder base64 yang aman di browser (atob + TextDecoder) maupun Node.js (Buffer).
 */
function decodeBase64ToUtf8(b64Str) {
  const cleaned = String(b64Str || '').replace(/[\r\n\s]+/g, '')
  if (!cleaned) return ''

  if (typeof Buffer !== 'undefined') {
    return Buffer.from(cleaned, 'base64').toString('utf8')
  }

  // Browser fallback
  const binary = atob(cleaned)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

/**
 * Mengecek apakah string sudah berupa TSV attlog Fingerspot.
 */
function looksLikeAttlogTsv(text) {
  if (!text) return false
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  return firstLine.includes('\t') && /pin/i.test(firstLine) && /(scandate|scan\s*date|waktu)/i.test(firstLine)
}

/**
 * Mengurai teks/buffer file `.fia` Fingerspot menjadi plain TSV.
 * Mendukung 3 varian:
 * 1. Double-Base64 dengan rotasi siklik (standar ekspor Fingerspot `.fia`)
 * 2. Single-Base64 TSV
 * 3. Plain TSV
 */
export function decodeFiaToTsv(rawInput) {
  if (!rawInput) return ''

  let text = ''
  if (typeof rawInput === 'string') {
    text = rawInput
  } else if (rawInput instanceof ArrayBuffer) {
    text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(rawInput))
  } else if (typeof Buffer !== 'undefined' && Buffer.isBuffer(rawInput)) {
    text = rawInput.toString('utf8')
  } else {
    text = String(rawInput)
  }

  const trimmed = text.trim()
  if (!trimmed) return ''

  // Varian 3: Plain TSV
  if (looksLikeAttlogTsv(trimmed)) {
    return trimmed
  }

  // Lapis 1: Base64 decode
  let layer1 = ''
  try {
    layer1 = decodeBase64ToUtf8(trimmed)
  } catch {
    return ''
  }

  // Varian 2: Single-Base64 TSV
  if (looksLikeAttlogTsv(layer1)) {
    return layer1
  }

  // Varian 1: Double-Base64 dengan rotasi siklik (header TSV `PIN\t` dalam Base64 diawali `UElOC` atau `UElO`)
  const cleanedLayer1 = layer1.replace(/[\r\n\s]+/g, '')
  let headerIdx = cleanedLayer1.indexOf('UElOC')
  if (headerIdx === -1) {
    headerIdx = cleanedLayer1.indexOf('UElO')
  }

  if (headerIdx >= 0) {
    const rotated = headerIdx > 0
      ? cleanedLayer1.slice(headerIdx) + cleanedLayer1.slice(0, headerIdx)
      : cleanedLayer1
    try {
      const layer2 = decodeBase64ToUtf8(rotated)
      if (looksLikeAttlogTsv(layer2)) {
        return layer2
      }
    } catch {
      // fallback lanjut ke coba decode langsung
    }
  }

  // Fallback jika tanpa marker jelas
  try {
    const directLayer2 = decodeBase64ToUtf8(cleanedLayer1)
    if (looksLikeAttlogTsv(directLayer2)) {
      return directLayer2
    }
  } catch {
    // abaikan
  }

  return ''
}

/**
 * Mengelompokkan statistik scan log per Serial Number (SN) mesin.
 */
export function summarizeScanLogsBySn(logs = []) {
  const snMap = new Map()

  for (const row of logs) {
    const sn = String(row.sn || row.device_sn || 'TANPA-SN').trim() || 'TANPA-SN'
    const pin = String(row.pin || '').trim()
    const name = String(row.name || '').trim()
    const datePart = String(row.scan_date || '').slice(0, 10)

    if (!snMap.has(sn)) {
      snMap.set(sn, {
        sn,
        totalScans: 0,
        pinMap: new Map(),
        dateMin: null,
        dateMax: null,
      })
    }

    const entry = snMap.get(sn)
    entry.totalScans += 1
    if (pin && !entry.pinMap.has(pin)) {
      entry.pinMap.set(pin, name)
    }
    if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      if (!entry.dateMin || datePart < entry.dateMin) entry.dateMin = datePart
      if (!entry.dateMax || datePart > entry.dateMax) entry.dateMax = datePart
    }
  }

  return Array.from(snMap.values())
    .map((item) => ({
      sn: item.sn,
      totalScans: item.totalScans,
      uniquePinsCount: item.pinMap.size,
      pins: Array.from(item.pinMap.entries()).map(([pin, name]) => ({ pin, name })),
      dateMin: item.dateMin,
      dateMax: item.dateMax,
    }))
    .sort((a, b) => b.totalScans - a.totalScans)
}

/**
 * Mengurai file `.fia` Fingerspot menjadi array log scan terstandarisasi + metadata SN.
 */
export function parseFingerspotFia(rawInput) {
  const tsvText = decodeFiaToTsv(rawInput)
  if (!tsvText) {
    return {
      success: false,
      error: 'Format file .fia tidak dikenali atau gagal didekode.',
      logs: [],
      snSummaries: [],
      dateMin: null,
      dateMax: null,
      totalRows: 0,
    }
  }

  const lines = tsvText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)

  if (lines.length < 2) {
    return {
      success: false,
      error: 'File .fia tidak memiliki baris scan presensi.',
      logs: [],
      snSummaries: [],
      dateMin: null,
      dateMax: null,
      totalRows: 0,
    }
  }

  const headers = lines[0].split('\t').map((h) => h.trim().toLowerCase())
  const idxOf = (candidates, fallbackIdx) => {
    for (const c of candidates) {
      const i = headers.indexOf(c)
      if (i !== -1) return i
    }
    return fallbackIdx
  }

  const pinIdx = idxOf(['pin', 'user id', 'userid', 'nik'], 0)
  const nameIdx = idxOf(['nama', 'name', 'nama karyawan'], 1)
  const ioIdx = idxOf(['io', 'in/out', 'status'], 2)
  const verifyIdx = idxOf(['verify', 'verifikasi'], 3)
  const snIdx = idxOf(['sn', 'device sn', 'serial number'], 4)
  const workCodeIdx = idxOf(['workcode', 'work code'], 5)
  const scanDateIdx = idxOf(['scandate', 'scan date', 'waktu scan', 'waktu'], 6)

  const logs = []
  let dateMin = null
  let dateMax = null

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t')
    if (cols.length < 2) continue

    const pin = String(cols[pinIdx] ?? '').trim()
    const name = String(cols[nameIdx] ?? '').trim()
    const io = String(cols[ioIdx] ?? '').trim()
    const verify = String(cols[verifyIdx] ?? '').trim()
    const sn = String(cols[snIdx] ?? '').trim()
    const workCode = String(cols[workCodeIdx] ?? '').trim()
    const rawScanDate = String(cols[scanDateIdx] ?? '').trim()

    if (!pin || !rawScanDate) continue

    // Normalisasi tanggal jika DD/MM/YYYY HH:MM[:SS] -> YYYY-MM-DD HH:MM[:SS]
    let scanDate = rawScanDate.replace('T', ' ')
    const slashMatch = scanDate.match(/^(\d{2})\/(\d{2})\/(\d{4})(.*)$/)
    if (slashMatch) {
      scanDate = `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}${slashMatch[4]}`
    }

    const datePart = scanDate.slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      if (!dateMin || datePart < dateMin) dateMin = datePart
      if (!dateMax || datePart > dateMax) dateMax = datePart
    }

    logs.push({
      pin,
      name,
      sn: sn || 'FSPOT-GUDANG-01',
      io,
      verify,
      workCode,
      scan_date: scanDate,
      sourceFormat: 'fia',
    })
  }

  return {
    success: logs.length > 0,
    logs,
    snSummaries: summarizeScanLogsBySn(logs),
    dateMin,
    dateMax,
    totalRows: logs.length,
    error: logs.length === 0 ? 'Tidak ada baris scan valid yang ditemukan di file .fia.' : null,
  }
}
