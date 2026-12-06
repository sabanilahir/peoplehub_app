import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { GET as runOdooEmployeeSync } from '@/app/api/odoo/employees/route'

export const dynamic = 'force-dynamic'

function verifyCronAuth(req) {
  const authHeader = req.headers.get('authorization') || ''
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim()

  const { searchParams } = new URL(req.url)
  const querySecret = searchParams.get('secret') || searchParams.get('key') || ''

  const allowedSecrets = [
    process.env.CRON_SECRET,
    'san_odoo_cron_key_2026',
  ].filter(Boolean)

  return allowedSecrets.includes(bearerToken) || allowedSecrets.includes(querySecret)
}

async function handleScheduledOdooSync(req) {
  try {
    if (!verifyCronAuth(req)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized cron access: Secret key tidak valid' },
        { status: 401 }
      )
    }

    const dbSettings = await prisma.odooSettings.findFirst({
      where: { url: { not: '' } },
      orderBy: { updatedAt: 'desc' },
    })

    if (!dbSettings) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: 'Konfigurasi Odoo belum diatur.',
      })
    }

    if (!dbSettings.syncEnabled) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: 'Sync Odoo dinonaktifkan di pengaturan.',
      })
    }

    const { searchParams } = new URL(req.url)
    const forceRun = searchParams.get('force') === 'true'
    const intervalMinutes = Number(dbSettings.autoSyncInterval || 0)

    if (!forceRun && intervalMinutes <= 0) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: 'Sync Odoo diset ke mode Manual (autoSyncInterval = 0).',
      })
    }

    if (!forceRun && dbSettings.lastSyncAt) {
      const elapsedMinutes = (Date.now() - new Date(dbSettings.lastSyncAt).getTime()) / 60000
      if (elapsedMinutes < intervalMinutes - 0.5) {
        return NextResponse.json({
          success: true,
          skipped: true,
          message: `Belum waktunya sync otomatis (interval ${intervalMinutes} menit, baru berjalan ${elapsedMinutes.toFixed(1)} menit sejak sync terakhir).`,
        })
      }
    }

    const sendEmailParam = searchParams.get('sendEmail')
    const sendEmail = sendEmailParam === null ? 'true' : sendEmailParam

    const internalReq = new Request(
      `http://localhost/api/odoo/employees?sendEmail=${encodeURIComponent(sendEmail)}`
    )
    const syncRes = await runOdooEmployeeSync(internalReq)
    const payload = await syncRes.json()

    return NextResponse.json(
      {
        ...payload,
        cronExecutedAt: new Date().toISOString(),
      },
      { status: syncRes.status || 200 }
    )
  } catch (error) {
    console.error('[Cron Odoo Sync] Error:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal menjalankan cron sync Odoo' },
      { status: 500 }
    )
  }
}

export async function GET(req) {
  return handleScheduledOdooSync(req)
}

export async function POST(req) {
  return handleScheduledOdooSync(req)
}
