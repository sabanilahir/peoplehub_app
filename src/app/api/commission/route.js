import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const DEFAULT_TIERS = {
  affiliate: [
    { minAmount: 620000000, bonus: 100000 },
    { minAmount: 780000000, bonus: 500000 },
    { minAmount: 1000000000, bonus: 1000000 },
  ],
  reseller: [
    { minAmount: 500000000, bonus: 500000 },
  ],
  spv_slavina: [
    { minAmount: 500000000, bonus: 500000 },
  ],
}

function computeDerived(teamAchievement, tiers, members) {
  const gmv = Number(teamAchievement) || 0
  const sortedTiers = [...(Array.isArray(tiers) ? tiers : [])]
    .map(t => ({ minAmount: Number(t.minAmount) || 0, bonus: Number(t.bonus) || 0 }))
    .sort((a, b) => a.minAmount - b.minAmount)

  let achievedTierBonus = 0
  for (const t of sortedTiers) {
    if (gmv >= t.minAmount) achievedTierBonus = t.bonus
  }

  const normalizedMembers = (Array.isArray(members) ? members : []).map(m => ({
    employeeId: m.employeeId ? Number(m.employeeId) : null,
    name: String(m.name || '').trim(),
    amount: m.amount !== undefined && m.amount !== '' ? Number(m.amount) : achievedTierBonus,
    note: String(m.note || ''),
  }))

  const totalCommission = normalizedMembers.reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  return { sortedTiers, achievedTierBonus, normalizedMembers, totalCommission }
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const type = searchParams.get('type')
    const where = type ? { type } : {}
    const rows = await prisma.commissionReport.findMany({
      where,
      orderBy: { id: 'desc' },
    })
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/commission]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const type = body.type || 'affiliate'
    const tiersInput = Array.isArray(body.tiers) && body.tiers.length > 0 ? body.tiers : (DEFAULT_TIERS[type] || DEFAULT_TIERS.affiliate)
    const { sortedTiers, achievedTierBonus, normalizedMembers, totalCommission } = computeDerived(
      body.teamAchievement,
      tiersInput,
      body.members
    )

    const created = await prisma.commissionReport.create({
      data: {
        type,
        period: String(body.period || '').trim(),
        title: String(body.title || '').trim(),
        sheetUrl: String(body.sheetUrl || ''),
        evidenceImage: String(body.evidenceImage || ''),
        teamAchievement: Number(body.teamAchievement) || 0,
        tiers: sortedTiers,
        achievedTierBonus,
        members: normalizedMembers,
        totalCommission,
        extra: body.extra ?? null,
        status: body.status || 'Draft',
        submittedByName: String(body.submittedByName || ''),
        submittedAt: String(body.submittedAt || ''),
        acknowledgedByName: String(body.acknowledgedByName || ''),
        acknowledgedAt: String(body.acknowledgedAt || ''),
        approvedByName: String(body.approvedByName || ''),
        approvedAt: String(body.approvedAt || ''),
        rejectNote: String(body.rejectNote || ''),
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/commission]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const existing = await prisma.commissionReport.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const nextGmv = body.teamAchievement !== undefined ? body.teamAchievement : existing.teamAchievement
    const nextTiers = body.tiers !== undefined ? body.tiers : existing.tiers
    const nextMembers = body.members !== undefined ? body.members : existing.members
    const { sortedTiers, achievedTierBonus, normalizedMembers, totalCommission } = computeDerived(
      nextGmv,
      nextTiers,
      nextMembers
    )

    const data = {
      teamAchievement: Number(nextGmv) || 0,
      tiers: sortedTiers,
      achievedTierBonus,
      members: normalizedMembers,
      totalCommission,
    }

    const strFields = [
      'period', 'title', 'sheetUrl', 'evidenceImage', 'status',
      'submittedByName', 'submittedAt', 'acknowledgedByName', 'acknowledgedAt',
      'approvedByName', 'approvedAt', 'rejectNote',
    ]
    for (const f of strFields) {
      if (body[f] !== undefined) data[f] = String(body[f] ?? '')
    }
    if (body.extra !== undefined) data.extra = body.extra

    const updated = await prisma.commissionReport.update({ where: { id }, data })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/commission]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.commissionReport.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/commission]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
