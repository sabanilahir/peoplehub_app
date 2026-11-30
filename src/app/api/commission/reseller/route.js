import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

function computeReportAndOrders({
  orders = [],
  monthlyTarget = 565000000,
  commissionRatePct = 0.2,
  incomingTransfer = 0,
}) {
  const target = Number(monthlyTarget) || 0
  const ratePct = Number(commissionRatePct) || 0
  const incoming = Number(incomingTransfer) || 0

  let cumulativeOrder = 0
  let totalCartons = 0
  let subtotalOrderAmount = 0
  let totalCommissionPaidRaw = 0
  let totalCommissionUnpaidRaw = 0
  let totalCommissionFeePaid = 0

  const computedOrders = (Array.isArray(orders) ? orders : []).map((o, idx) => {
    const unitPrice = Number(o.unitPrice) || 0
    const cartonQty = Number(o.cartonQty) || 0
    const totalOrderAmount =
      o.totalOrderAmount !== undefined && o.totalOrderAmount !== '' && Number(o.totalOrderAmount) > 0
        ? Number(o.totalOrderAmount)
        : Math.round(unitPrice * cartonQty * 24)

    const paymentStatus = o.paymentStatus === 'Unpaid' ? 'Unpaid' : 'Paid'
    cumulativeOrder += totalOrderAmount
    totalCartons += cartonQty
    subtotalOrderAmount += totalOrderAmount

    const achievementPct = target > 0 ? Number(((totalOrderAmount / target) * 100).toFixed(4)) : 0
    const remainingTarget = target - cumulativeOrder

    const rawCommission = totalOrderAmount * (ratePct / 100)
    const commissionPaid = paymentStatus === 'Paid' ? Number(rawCommission.toFixed(2)) : 0
    const commissionUnpaid = paymentStatus === 'Unpaid' ? Number(rawCommission.toFixed(2)) : 0
    const commissionFeeRounded = paymentStatus === 'Paid' ? Math.round(rawCommission) : 0

    totalCommissionPaidRaw += commissionPaid
    totalCommissionUnpaidRaw += commissionUnpaid
    totalCommissionFeePaid += commissionFeeRounded

    return {
      rowNumber: idx + 1,
      orderDate: String(o.orderDate || '').trim(),
      resellerName: String(o.resellerName || '').trim(),
      salesOrderNo: String(o.salesOrderNo || '').trim(),
      unitPrice,
      cartonQty,
      totalOrderAmount,
      paymentStatus,
      achievementPct,
      remainingTarget,
      commissionPaid,
      commissionUnpaid,
      commissionFeeRounded,
      financeChecklist: Boolean(o.financeChecklist),
      remarks: String(o.remarks || ''),
    }
  })

  const totalGmv = subtotalOrderAmount + incoming
  const achievementPct = target > 0 ? Number(((totalGmv / target) * 100).toFixed(2)) : 0
  const remainingTarget = totalGmv - target // negative = sisa target, positive = over target
  const incomingComm = incoming * (ratePct / 100)
  const finalPayoutAmount = Math.round(totalCommissionFeePaid + incomingComm)

  return {
    computedOrders,
    summary: {
      totalCartons: Number(totalCartons.toFixed(2)),
      subtotalOrderAmount,
      achievementPct,
      remainingTarget,
      totalCommissionPaid: Math.round(totalCommissionPaidRaw + incomingComm),
      totalCommissionUnpaid: Math.round(totalCommissionUnpaidRaw),
      finalPayoutAmount,
    },
  }
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const salesName = searchParams.get('salesName')

    const where = {}
    if (status && status !== 'ALL') where.status = status
    if (salesName) where.salesName = { contains: salesName, mode: 'insensitive' }

    const reports = await prisma.resellerCommissionReport.findMany({
      where,
      include: {
        orders: { orderBy: { rowNumber: 'asc' } },
      },
      orderBy: { id: 'desc' },
    })

    return NextResponse.json({ success: true, data: reports })
  } catch (err) {
    console.error('[API ResellerCommission GET]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const {
      docNumber,
      periodLabel = '',
      printDate = new Date().toISOString().slice(0, 10),
      salesEmployeeId = null,
      salesName,
      department = 'Sales Dept.',
      companyName = 'PT. RANS KOSMETIKA INDONESIA',
      monthlyTarget = 565000000,
      commissionRatePct = 0.2,
      incomingTransfer = 0,
      bankName = 'Bank Central Asia (BCA)',
      bankAccountNo = '',
      bankAccountName = '',
      notes = '',
      orders = [],
    } = body

    if (!salesName || !String(salesName).trim()) {
      return NextResponse.json({ success: false, error: 'Nama Sales wajib diisi' }, { status: 400 })
    }

    const count = await prisma.resellerCommissionReport.count()
    const year = new Date().getFullYear()
    const finalDocNo =
      docNumber && String(docNumber).trim()
        ? String(docNumber).trim()
        : `${String(count + 1).padStart(3, '0')}/FPKS/${year}`

    const { computedOrders, summary } = computeReportAndOrders({
      orders,
      monthlyTarget,
      commissionRatePct,
      incomingTransfer,
    })

    const created = await prisma.resellerCommissionReport.create({
      data: {
        docNumber: finalDocNo,
        periodLabel,
        printDate,
        salesEmployeeId: salesEmployeeId ? Number(salesEmployeeId) : null,
        salesName: String(salesName).trim(),
        department,
        companyName,
        monthlyTarget: Number(monthlyTarget) || 0,
        commissionRatePct: Number(commissionRatePct) || 0,
        incomingTransfer: Number(incomingTransfer) || 0,
        ...summary,
        bankName,
        bankAccountNo,
        bankAccountName: bankAccountName || String(salesName).trim(),
        status: 'Draft',
        notes,
        orders: {
          create: computedOrders,
        },
      },
      include: { orders: { orderBy: { rowNumber: 'asc' } } },
    })

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (err) {
    console.error('[API ResellerCommission POST]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const { id, action, actorName = 'User', ...patch } = body

    const existing = await prisma.resellerCommissionReport.findUnique({
      where: { id: Number(id) },
      include: { orders: { orderBy: { rowNumber: 'asc' } } },
    })
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Laporan tidak ditemukan' }, { status: 404 })
    }

    const nowIso = new Date().toISOString().slice(0, 10)

    if (action === 'propose') {
      const updated = await prisma.resellerCommissionReport.update({
        where: { id: existing.id },
        data: { status: 'Proposed', proposedBy: actorName, proposedAt: nowIso },
        include: { orders: { orderBy: { rowNumber: 'asc' } } },
      })
      return NextResponse.json({ success: true, data: updated })
    }
    if (action === 'approve') {
      const updated = await prisma.resellerCommissionReport.update({
        where: { id: existing.id },
        data: { status: 'Approved', approvedBy: actorName, approvedAt: nowIso },
        include: { orders: { orderBy: { rowNumber: 'asc' } } },
      })
      return NextResponse.json({ success: true, data: updated })
    }
    if (action === 'acknowledge') {
      const updated = await prisma.resellerCommissionReport.update({
        where: { id: existing.id },
        data: { status: 'Acknowledged', acknowledgedBy: actorName, acknowledgedAt: nowIso },
        include: { orders: { orderBy: { rowNumber: 'asc' } } },
      })
      return NextResponse.json({ success: true, data: updated })
    }
    if (action === 'reject') {
      const updated = await prisma.resellerCommissionReport.update({
        where: { id: existing.id },
        data: { status: 'Rejected' },
        include: { orders: { orderBy: { rowNumber: 'asc' } } },
      })
      return NextResponse.json({ success: true, data: updated })
    }

    // Update header + orders and recalculate
    const nextMonthlyTarget = patch.monthlyTarget !== undefined ? Number(patch.monthlyTarget) : existing.monthlyTarget
    const nextRatePct = patch.commissionRatePct !== undefined ? Number(patch.commissionRatePct) : existing.commissionRatePct
    const nextIncoming = patch.incomingTransfer !== undefined ? Number(patch.incomingTransfer) : existing.incomingTransfer
    const nextOrdersInput = Array.isArray(patch.orders) ? patch.orders : existing.orders

    const { computedOrders, summary } = computeReportAndOrders({
      orders: nextOrdersInput,
      monthlyTarget: nextMonthlyTarget,
      commissionRatePct: nextRatePct,
      incomingTransfer: nextIncoming,
    })

    const updated = await prisma.$transaction(async (tx) => {
      await tx.resellerCommissionOrder.deleteMany({ where: { reportId: existing.id } })
      return tx.resellerCommissionReport.update({
        where: { id: existing.id },
        data: {
          ...(patch.docNumber !== undefined ? { docNumber: patch.docNumber } : {}),
          ...(patch.periodLabel !== undefined ? { periodLabel: patch.periodLabel } : {}),
          ...(patch.printDate !== undefined ? { printDate: patch.printDate } : {}),
          ...(patch.salesName !== undefined ? { salesName: patch.salesName } : {}),
          ...(patch.department !== undefined ? { department: patch.department } : {}),
          ...(patch.companyName !== undefined ? { companyName: patch.companyName } : {}),
          ...(patch.bankName !== undefined ? { bankName: patch.bankName } : {}),
          ...(patch.bankAccountNo !== undefined ? { bankAccountNo: patch.bankAccountNo } : {}),
          ...(patch.bankAccountName !== undefined ? { bankAccountName: patch.bankAccountName } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          monthlyTarget: nextMonthlyTarget,
          commissionRatePct: nextRatePct,
          incomingTransfer: nextIncoming,
          ...summary,
          orders: { create: computedOrders },
        },
        include: { orders: { orderBy: { rowNumber: 'asc' } } },
      })
    })

    return NextResponse.json({ success: true, data: updated })
  } catch (err) {
    console.error('[API ResellerCommission PUT]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ success: false, error: 'id required' }, { status: 400 })
    await prisma.resellerCommissionReport.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}
