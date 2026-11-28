import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const employeeId = searchParams.get('employeeId')
    const where = employeeId ? { employeeId: Number(employeeId) } : {}
    const rows = await prisma.offboardingChecklistItem.findMany({
      where,
      orderBy: { id: 'asc' },
    })
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/offboarding/checklist]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()

    // Bulk apply template activities for an employee
    if (body?.mode === 'applyTemplate') {
      const employeeId = Number(body.employeeId)
      const replace = body.replace !== false
      const items = Array.isArray(body.items) ? body.items : []
      if (!employeeId) return NextResponse.json({ error: 'employeeId is required' }, { status: 400 })

      const created = await prisma.$transaction(async (tx) => {
        if (replace) {
          await tx.offboardingChecklistItem.deleteMany({ where: { employeeId } })
        }
        const rows = []
        for (const it of items) {
          const r = await tx.offboardingChecklistItem.create({
            data: {
              employeeId,
              category: it.category || 'HR',
              title: it.title || '',
              description: it.description || '',
              picName: it.picName || '',
              deadline: it.deadline || '',
              remark: it.remark || '',
              status: it.status || 'Not Started',
              evidence: it.evidence || '',
              completedAt: it.completedAt || '',
              templateId: it.templateId ? Number(it.templateId) : null,
              templateName: it.templateName || '',
            },
          })
          rows.push(r)
        }
        return rows
      })
      return NextResponse.json(created, { status: 201 })
    }

    const created = await prisma.offboardingChecklistItem.create({
      data: {
        employeeId: Number(body.employeeId),
        category: body.category || 'HR',
        title: body.title || '',
        description: body.description || '',
        picName: body.picName || '',
        deadline: body.deadline || '',
        remark: body.remark || '',
        status: body.status || 'Not Started',
        evidence: body.evidence || '',
        completedAt: body.completedAt || '',
        templateId: body.templateId ? Number(body.templateId) : null,
        templateName: body.templateName || '',
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/offboarding/checklist]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const { id: _id, createdAt: _c, updatedAt: _u, ...patch } = body
    if (patch.employeeId !== undefined) patch.employeeId = Number(patch.employeeId)
    if (patch.templateId !== undefined) patch.templateId = patch.templateId ? Number(patch.templateId) : null

    const updated = await prisma.offboardingChecklistItem.update({
      where: { id },
      data: patch,
    })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/offboarding/checklist]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.offboardingChecklistItem.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/offboarding/checklist]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
