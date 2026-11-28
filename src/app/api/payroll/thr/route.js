import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

function daysBetween(joinStr, idulStr) {
  if (!joinStr || !idulStr) return 0
  const a = new Date(joinStr)
  const b = new Date(idulStr)
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0
  return Math.max(0, Math.round((b - a) / 86400000))
}

function calcEntry(entry, defaultIdulFitriDate) {
  const joinDate = String(entry.joinDate || '').trim()
  const idulFitriDate = String(entry.idulFitriDate || defaultIdulFitriDate || '').trim()
  const dailyBasis = daysBetween(joinDate, idulFitriDate)
  const calcType = dailyBasis >= 365 ? 'Full' : 'Prorate'
  const totalFullThr = Number(entry.totalFullThr) || 0
  const thrAmount = calcType === 'Full'
    ? totalFullThr
    : Math.round((totalFullThr * dailyBasis) / 365)

  return {
    employeeId: entry.employeeId ? Number(entry.employeeId) : null,
    name: String(entry.name || '').trim(),
    divisi: String(entry.divisi || '').trim(),
    joinDate,
    idulFitriDate,
    calcType,
    dailyBasis,
    totalFullThr,
    thrAmount,
    release: entry.release !== false,
    bankName: String(entry.bankName || '').trim(),
    bankAccNo: String(entry.bankAccNo || '').trim(),
    bankAccName: String(entry.bankAccName || entry.name || '').trim(),
  }
}

function summarize(entries) {
  const totalThrAmount = entries.reduce((s, e) => s + (Number(e.thrAmount) || 0), 0)
  const totalReleased = entries.reduce((s, e) => s + (e.release ? (Number(e.thrAmount) || 0) : 0), 0)
  return { totalThrAmount, totalReleased }
}

export async function GET() {
  try {
    const rows = await prisma.thrReport.findMany({
      orderBy: [{ year: 'desc' }, { id: 'desc' }],
    })
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/payroll/thr]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const year = Number(body.year) || new Date().getFullYear()
    const idulFitriDate = String(body.idulFitriDate || `${year}-03-20`)
    const title = String(body.title || `THR ${year}`).trim()

    let rawEntries = Array.isArray(body.entries) ? body.entries : []

    if (body.autoPopulate && rawEntries.length === 0) {
      const [emps, depts] = await Promise.all([
        prisma.employee.findMany({
          where: { status: 'Active' },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, dept: true, departmentId: true, joinDate: true, salary: true },
        }),
        prisma.department.findMany({ select: { id: true, name: true } }),
      ])
      const deptMap = new Map(depts.map(d => [d.id, d.name]))
      rawEntries = emps.map(e => ({
        employeeId: e.id,
        name: e.name,
        divisi: deptMap.get(e.departmentId) || e.dept || '-',
        joinDate: e.joinDate || '',
        idulFitriDate,
        totalFullThr: Number(e.salary) || 0,
        release: true,
        bankName: '',
        bankAccNo: '',
        bankAccName: e.name,
      }))
    }

    const entries = rawEntries.map(e => calcEntry(e, idulFitriDate))
    const { totalThrAmount, totalReleased } = summarize(entries)

    const created = await prisma.thrReport.create({
      data: {
        year,
        title,
        idulFitriDate,
        status: body.status || 'Draft',
        entries,
        totalThrAmount,
        totalReleased,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/payroll/thr]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const existing = await prisma.thrReport.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const idulFitriDate = String(body.idulFitriDate ?? existing.idulFitriDate)
    const rawEntries = Array.isArray(body.entries) ? body.entries : (Array.isArray(existing.entries) ? existing.entries : [])
    const entries = rawEntries.map(e => calcEntry({ ...e, idulFitriDate }, idulFitriDate))
    const { totalThrAmount, totalReleased } = summarize(entries)

    const updated = await prisma.thrReport.update({
      where: { id },
      data: {
        year: body.year !== undefined ? Number(body.year) : existing.year,
        title: body.title !== undefined ? String(body.title) : existing.title,
        idulFitriDate,
        status: body.status !== undefined ? String(body.status) : existing.status,
        entries,
        totalThrAmount,
        totalReleased,
      },
    })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/payroll/thr]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.thrReport.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/payroll/thr]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
