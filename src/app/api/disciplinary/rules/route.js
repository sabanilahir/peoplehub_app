import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { DEFAULT_WARNING_RULES } from '@/lib/warningRulesSeed'

export const dynamic = 'force-dynamic'

async function ensureSeeded() {
  const count = await prisma.warningRule.count()
  if (count === 0) {
    for (const r of DEFAULT_WARNING_RULES) {
      await prisma.warningRule.upsert({
        where: { code: r.code },
        update: {},
        create: {
          code: r.code,
          level: r.level,
          pasal: r.pasal,
          title: r.title,
          description: r.description,
          validityMonths: r.validityMonths,
          autoRuleKey: r.autoRuleKey || null,
          active: true,
        },
      })
    }
  }
}

export async function GET(req) {
  try {
    await ensureSeeded()
    const { searchParams } = new URL(req.url)
    const level = searchParams.get('level')
    const activeOnly = searchParams.get('active') === '1'
    const where = {}
    if (level && level !== 'ALL') where.level = level
    if (activeOnly) where.active = true
    const rows = await prisma.warningRule.findMany({
      where,
      orderBy: [{ level: 'asc' }, { code: 'asc' }],
    })
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/disciplinary/rules]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    if (body?.mode === 'bulkValidity') {
      const level = String(body.level || '')
      const months = Math.max(1, Number(body.validityMonths) || 6)
      await prisma.warningRule.updateMany({
        where: { level },
        data: { validityMonths: months },
      })
      return NextResponse.json({ ok: true })
    }

    const code = String(body.code || `CUSTOM-${Date.now()}`).trim()
    const created = await prisma.warningRule.create({
      data: {
        code,
        level: String(body.level || 'SP1'),
        pasal: String(body.pasal || 'Pasal 40'),
        title: String(body.title || '').trim(),
        description: String(body.description || '').trim(),
        validityMonths: Math.max(1, Number(body.validityMonths) || 6),
        autoRuleKey: body.autoRuleKey || null,
        active: body.active !== false,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/disciplinary/rules]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const data = {}
    if (body.code !== undefined) data.code = String(body.code)
    if (body.level !== undefined) data.level = String(body.level)
    if (body.pasal !== undefined) data.pasal = String(body.pasal)
    if (body.title !== undefined) data.title = String(body.title)
    if (body.description !== undefined) data.description = String(body.description)
    if (body.validityMonths !== undefined) data.validityMonths = Math.max(1, Number(body.validityMonths) || 6)
    if (body.autoRuleKey !== undefined) data.autoRuleKey = body.autoRuleKey || null
    if (body.active !== undefined) data.active = Boolean(body.active)

    const updated = await prisma.warningRule.update({ where: { id }, data })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/disciplinary/rules]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.warningRule.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/disciplinary/rules]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
