import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const rows = await prisma.offboardingNotify.findMany({ orderBy: { id: 'asc' } })
    const sends = {}
    for (const r of rows) {
      sends[`${r.employeeId}:${r.deptKey}`] = {
        status: r.status,
        scheduledDate: r.scheduledDate,
        sentAt: r.sentAt,
      }
    }
    return NextResponse.json({ sends })
  } catch (err) {
    console.error('[GET /api/offboarding/notify]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const employeeId = Number(body.employeeId)
    const depts = Array.isArray(body.depts) ? body.depts : [body.deptKey]
    const scheduledDate = body.scheduledDate || ''
    const sentAt = body.sentAt || new Date().toISOString().split('T')[0]

    if (!employeeId || depts.filter(Boolean).length === 0) {
      return NextResponse.json({ error: 'employeeId and deptKey/depts required' }, { status: 400 })
    }

    const results = []
    for (const deptKey of depts.filter(Boolean)) {
      const row = await prisma.offboardingNotify.upsert({
        where: { employeeId_deptKey: { employeeId, deptKey } },
        update: { status: 'Sent', scheduledDate, sentAt },
        create: { employeeId, deptKey, status: 'Sent', scheduledDate, sentAt },
      })
      results.push(row)
    }
    return NextResponse.json({ ok: true, results }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/offboarding/notify]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const employeeId = Number(searchParams.get('employeeId'))
    const deptKey = searchParams.get('deptKey')
    if (!employeeId || !deptKey) {
      return NextResponse.json({ error: 'employeeId and deptKey required' }, { status: 400 })
    }
    await prisma.offboardingNotify.deleteMany({ where: { employeeId, deptKey } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/offboarding/notify]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
