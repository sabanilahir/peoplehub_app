import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const rows = await prisma.exitInterview.findMany({ orderBy: { id: 'asc' } })
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/offboarding/exit-interview]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const created = await prisma.exitInterview.create({
      data: {
        employeeId: body.employeeId ? Number(body.employeeId) : null,
        employeeName: body.employeeName || '',
        position: body.position || '',
        dept: body.dept || '',
        hrName: body.hrName || '',
        date: body.date || '',
        time: body.time || '',
        mode: body.mode || 'Offline',
        room: body.room || '',
        link: body.link || '',
        formAccess: Boolean(body.formAccess),
        status: body.status || 'Scheduled',
        result: body.result ?? null,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/offboarding/exit-interview]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const { id: _id, createdAt: _c, updatedAt: _u, ...patch } = body
    if (patch.employeeId !== undefined) patch.employeeId = patch.employeeId ? Number(patch.employeeId) : null

    const updated = await prisma.exitInterview.update({ where: { id }, data: patch })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/offboarding/exit-interview]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.exitInterview.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/offboarding/exit-interview]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
