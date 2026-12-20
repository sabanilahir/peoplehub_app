// src/app/api/attendance/fingerspot/upload/route.js
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  previewFingerspotMerge,
  processFingerspotLogs,
  normalizeFingerspotRows,
  updateFingerspotSettings,
} from '@/lib/fingerspotSync'
import { parseFingerspotFia } from '@/lib/fingerspotFiaParser'

export const dynamic = 'force-dynamic'

/**
 * Menyimpan pemetaan PIN mesin Fingerspot ke Employee.fingerspotPin (mendukung multi-PIN dipisah koma).
 */
async function persistPinMappings(pinMappings = {}) {
  if (!pinMappings || typeof pinMappings !== 'object') return 0
  let updated = 0

  for (const [rawPin, rawEmpId] of Object.entries(pinMappings)) {
    const pin = String(rawPin || '').trim()
    const empId = Number(rawEmpId)
    if (!pin || !Number.isFinite(empId) || empId <= 0) continue

    const emp = await prisma.employee.findUnique({
      where: { id: empId },
      select: { id: true, fingerspotPin: true },
    })
    if (!emp) continue

    const existingPins = String(emp.fingerspotPin || '')
      .split(/[,;|]+/)
      .map((p) => p.trim())
      .filter(Boolean)

    if (!existingPins.includes(pin)) {
      const nextPins = [...existingPins, pin].join(',')
      await prisma.employee.update({
        where: { id: empId },
        data: { fingerspotPin: nextPins },
      })
      updated += 1
    }
  }

  return updated
}

/**
 * POST: Preview summary sebelum merge ATAU commit true-merge log scan Excel / CSV / .fia Fingerspot.
 * Body: {
 *   logs?: Array,
 *   rawFiaText?: String,
 *   fileName?: String,
 *   mode?: 'preview' | 'commit',
 *   selectedSns?: String[] | null,
 *   gudangOnly?: Boolean,
 *   pinMappings?: Record<string, number>,
 *   savePinMappings?: Boolean,
 * }
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}))
    const fileName = body.fileName || 'File Export'
    const mode = body.mode === 'preview' ? 'preview' : 'commit'
    const selectedSns = Array.isArray(body.selectedSns) ? body.selectedSns : null
    const gudangOnly = Boolean(body.gudangOnly)
    const pinMappings = body.pinMappings && typeof body.pinMappings === 'object' ? body.pinMappings : {}
    const savePinMappings = body.savePinMappings !== false

    let rawInput = body.logs || body.rows || body.data || []

    // Opsional decode file .fia langsung di server jika dikirim rawFiaText
    if ((!Array.isArray(rawInput) || rawInput.length === 0) && typeof body.rawFiaText === 'string') {
      const parsedFia = parseFingerspotFia(body.rawFiaText)
      if (!parsedFia.success) {
        return NextResponse.json(
          { success: false, error: parsedFia.error || 'Gagal membaca format file .fia' },
          { status: 400 }
        )
      }
      rawInput = parsedFia.logs
    }

    if (!Array.isArray(rawInput) || rawInput.length === 0) {
      return NextResponse.json(
        { success: false, error: 'File tidak memiliki baris data presensi yang valid.' },
        { status: 400 }
      )
    }

    // 1. Normalisasi baris data menjadi standard scan logs (jika belum dinormalisasi)
    let logsToProcess = rawInput
    const sample = rawInput[0]
    if (
      sample &&
      !sample.scan_date &&
      (sample.Tanggal || sample.tanggal || sample['Waktu Scan'] || sample['Waktu'] || sample.Jam)
    ) {
      logsToProcess = normalizeFingerspotRows(rawInput)
    }

    if (logsToProcess.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Format kolom tidak dikenali. Pastikan file memiliki kolom PIN / NIK dan Tanggal/Waktu scan.',
        },
        { status: 400 }
      )
    }

    const label = `Upload (${fileName.length > 25 ? fileName.slice(0, 22) + '...' : fileName})`

    // 2A. Mode Preview: Ambil daftar mesin gudang terdaftar + hitung Summary Sebelum Merge (tanpa menulis DB)
    if (mode === 'preview') {
      const preview = await previewFingerspotMerge(logsToProcess, {
        sourceLabel: label,
        selectedSns,
        gudangOnly,
        pinMappings,
      })

      return NextResponse.json({
        success: true,
        mode: 'preview',
        totalParsed: logsToProcess.length,
        ...preview,
      })
    }

    // 2B. Mode Commit: Simpan pemetaan PIN ke Employee (jika dipilih), lalu lakukan True Merge ke Attendance
    let savedMappingsCount = 0
    if (savePinMappings && Object.keys(pinMappings).length > 0) {
      savedMappingsCount = await persistPinMappings(pinMappings)
    }

    const processResult = await processFingerspotLogs(logsToProcess, {
      sourceLabel: label,
      selectedSns,
      gudangOnly,
      pinMappings,
    })

    // 3. Update status sinkronisasi Fingerspot di database
    await updateFingerspotSettings({
      lastSyncAt: new Date(),
      lastSyncStatus: 'SUCCESS',
      lastSyncMessage: `Upload Merge (${fileName}): ${processResult.savedCount} presensi diproses (${processResult.createdCount} baru, ${processResult.mergedUpdatedCount} merge)`,
      lastSyncCount: processResult.savedCount,
    })

    return NextResponse.json({
      success: true,
      mode: 'commit',
      totalParsed: logsToProcess.length,
      savedMappingsCount,
      ...processResult,
    })
  } catch (error) {
    console.error('Error in Fingerspot upload API:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Terjadi kesalahan sistem saat memproses upload' },
      { status: 500 }
    )
  }
}
