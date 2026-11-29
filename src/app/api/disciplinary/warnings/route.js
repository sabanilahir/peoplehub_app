import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

function addMonths(dateStr, months) {
  const d = new Date(dateStr || new Date().toISOString().split('T')[0])
  if (isNaN(d.getTime())) return ''
  d.setMonth(d.getMonth() + (Number(months) || 6))
  return d.toISOString().split('T')[0]
}

function todayStr() {
  return new Date().toISOString().split('T')[0]
}

// Compute effective escalated level if employee has active (unexpired) warning
function resolveEscalation(requestedLevel, activeWarnings) {
  if (requestedLevel === 'SPPT') return 'SPPT'
  const activeLevels = new Set((activeWarnings || []).map(w => w.level))
  if (activeLevels.has('SP2') && ['TEGURAN', 'SP1', 'SP2'].includes(requestedLevel)) return 'SP3'
  if (activeLevels.has('SP1') && ['TEGURAN', 'SP1'].includes(requestedLevel)) return 'SP2'
  if (activeLevels.has('TEGURAN') && requestedLevel === 'TEGURAN') return 'SP1'
  return requestedLevel
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const employeeId = searchParams.get('employeeId')
    const scanAttendance = searchParams.get('scanAttendance') === '1'

    const today = todayStr()
    // Auto-expire past-due active warnings
    await prisma.employeeWarning.updateMany({
      where: { status: { in: ['Active', 'Acknowledged'] }, validUntil: { lt: today } },
      data: { status: 'Expired' },
    })

    const where = employeeId ? { employeeId: Number(employeeId) } : {}
    const warnings = await prisma.employeeWarning.findMany({
      where,
      orderBy: [{ issuedDate: 'desc' }, { id: 'desc' }],
    })

    if (!scanAttendance) {
      return NextResponse.json({ warnings })
    }

    // Scan current month's attendance for automatic rule matches (e.g. Late >= 2x/month)
    const monthPrefix = today.slice(0, 7) // YYYY-MM
    const [attRows, emps, rules] = await Promise.all([
      prisma.attendance.findMany({ where: { date: { startsWith: monthPrefix } } }),
      prisma.employee.findMany({ where: { status: 'Active' }, select: { id: true, name: true, nik: true, dept: true } }),
      prisma.warningRule.findMany({ where: { active: true, autoRuleKey: { not: null } } }),
    ])

    const empMap = new Map(emps.map(e => [e.id, e]))
    const lateRule = rules.find(r => r.autoRuleKey === 'LATE_2X_MONTH')
    const lateByEmp = {}
    for (const a of attRows) {
      if (a.status === 'Late') {
        lateByEmp[a.empId] = (lateByEmp[a.empId] || 0) + 1
      }
    }

    const suggestions = []
    if (lateRule) {
      for (const [eidStr, cnt] of Object.entries(lateByEmp)) {
        const eid = Number(eidStr)
        if (cnt >= 2 && empMap.has(eid)) {
          const emp = empMap.get(eid)
          const activeForEmp = warnings.filter(w => w.employeeId === eid && ['Active', 'Acknowledged'].includes(w.status))
          const suggestedLevel = resolveEscalation(lateRule.level, activeForEmp)
          suggestions.push({
            employeeId: eid,
            employeeName: emp.name,
            nik: emp.nik,
            dept: emp.dept,
            reason: `Terlambat ${cnt}x pada bulan ${monthPrefix}`,
            rule: lateRule,
            suggestedLevel,
            hasActiveWarning: activeForEmp.length > 0,
          })
        }
      }
    }

    return NextResponse.json({ warnings, suggestions })
  } catch (err) {
    console.error('[GET /api/disciplinary/warnings]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const employeeId = Number(body.employeeId)
    if (!employeeId) return NextResponse.json({ error: 'employeeId is required' }, { status: 400 })

    const today = todayStr()
    const issuedDate = body.issuedDate || today

    const activeWarnings = await prisma.employeeWarning.findMany({
      where: { employeeId, status: { in: ['Active', 'Acknowledged'] }, validUntil: { gte: today } },
    })

    const requestedLevel = String(body.level || 'TEGURAN')
    const finalLevel = body.skipEscalation ? requestedLevel : resolveEscalation(requestedLevel, activeWarnings)

    // Determine validityMonths from rule or default (3 for TEGURAN, 6 for SP)
    let validityMonths = Number(body.validityMonths) || (finalLevel === 'TEGURAN' ? 3 : 6)
    if (finalLevel !== requestedLevel) {
      const targetRule = await prisma.warningRule.findFirst({ where: { level: finalLevel, active: true } })
      if (targetRule) validityMonths = targetRule.validityMonths
    }

    const validUntil = body.validUntil || addMonths(issuedDate, validityMonths)
    const year = issuedDate.slice(0, 4)
    const seq = (await prisma.employeeWarning.count()) + 1
    const letterNumber = `${finalLevel}/HR/${year}/${String(seq).padStart(3, '0')}`

    const created = await prisma.employeeWarning.create({
      data: {
        letterNumber,
        employeeId,
        ruleId: body.ruleId ? Number(body.ruleId) : null,
        ruleCode: String(body.ruleCode || ''),
        level: finalLevel,
        pasal: String(body.pasal || ''),
        violationTitle: String(body.violationTitle || ''),
        violationDetail: String(body.violationDetail || ''),
        issuedDate,
        validUntil,
        issuedById: body.issuedById ? Number(body.issuedById) : null,
        issuedByName: String(body.issuedByName || 'HR'),
        status: 'Active',
        notes: String(body.notes || ''),
      },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (err) {
    console.error('[POST /api/disciplinary/warnings]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const id = Number(body?.id)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const data = {}
    if (body.status !== undefined) {
      data.status = String(body.status)
      if (body.status === 'Acknowledged') data.acknowledgedAt = todayStr()
    }
    if (body.notes !== undefined) data.notes = String(body.notes)

    const updated = await prisma.employeeWarning.update({ where: { id }, data })
    return NextResponse.json(updated)
  } catch (err) {
    console.error('[PUT /api/disciplinary/warnings]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    await prisma.employeeWarning.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/disciplinary/warnings]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
