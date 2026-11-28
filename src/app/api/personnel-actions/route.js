import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const KNOWN_FIELDS = new Set([
  'paNumber', 'employeeId', 'action', 'reason', 'reasonCategory', 'terminationType',
  'noticeDate', 'lastWorkingDay', 'effectiveDate', 'rehireEligible', 'resignLetter',
  'status', 'note', 'rejectNote', 'approvedByName', 'approvedAt', 'appliedAt',
  'submittedById', 'submittedByName', 'createdAt',
])

function toRowPayload(body) {
  const row = {}
  const extra = {}
  for (const [k, v] of Object.entries(body || {})) {
    if (k === 'id' || k === 'updatedAt') continue
    if (KNOWN_FIELDS.has(k)) {
      if (k === 'employeeId' || k === 'submittedById') {
        row[k] = v === null || v === undefined || v === '' ? null : Number(v)
      } else {
        row[k] = v ?? ''
      }
    } else {
      extra[k] = v
    }
  }
  if (Object.keys(extra).length > 0) row.extra = extra
  return row
}

function formatRow(r) {
  const { extra, ...base } = r
  return extra && typeof extra === 'object' ? { ...extra, ...base } : base
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const action = searchParams.get('action')
    const employeeId = searchParams.get('employeeId')
    const where = {}
    if (action) where.action = action
    if (employeeId) where.employeeId = Number(employeeId)

    const rows = await prisma.personnelAction.findMany({
      where,
      orderBy: { id: 'asc' },
    })
    return NextResponse.json(rows.map(formatRow))
  } catch (err) {
    console.error('[GET /api/personnel-actions]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const payload = toRowPayload(body)
    if (!payload.paNumber) {
      const year = new Date().getFullYear()
      const count = await prisma.personnelAction.count()
      payload.paNumber = `PA-${year}-${String(count + 1).padStart(3, '0')}`
    }
    if (!payload.createdAt) {
      payload.createdAt = new Date().toISOString().split('T')[0]
    }
    const created = await prisma.personnelAction.create({ data: payload })
    return NextResponse.json(formatRow(created), { status: 201 })
  } catch (err) {
    console.error('[POST /api/personnel-actions]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const existing = await prisma.personnelAction.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const payload = toRowPayload(body)
    if (payload.extra && existing.extra && typeof existing.extra === 'object') {
      payload.extra = { ...existing.extra, ...payload.extra }
    }
    const updated = await prisma.personnelAction.update({ where: { id }, data: payload })
    return NextResponse.json(formatRow(updated))
  } catch (err) {
    console.error('[PUT /api/personnel-actions]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.personnelAction.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/personnel-actions]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
