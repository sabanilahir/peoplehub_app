import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { startBpmProcess, advanceBpmTask } from '@/lib/flowable/bpmRunner'
import { PETTY_CASH_BPMN_XML } from '@/lib/flowable/definitions/pettyCashRequestBpmn'
import {
  ensureDefaultFunds,
  topUpPettyCashFund,
  creditPettyCashFund,
} from '@/lib/workflow/pettyCashLedgerHelper'
import { notifyWorkflowEvent } from '@/lib/workflow/workflowEmailHelper'

export const dynamic = 'force-dynamic'

const STEP_META = [
  { level: 1, key: 'Task_DeptHead', label: 'Approval Dept Head (GA / Sales)' },
  { level: 2, key: 'Task_FinanceVerify', label: 'Verifikasi Finance' },
  { level: 3, key: 'Task_Disbursement', label: 'Pencairan Dana & Tambah Saldo' },
]

function buildInitialSteps() {
  return STEP_META.map((s, idx) => ({
    level: s.level,
    taskKey: s.key,
    label: s.label,
    status: idx === 0 ? 'Pending' : 'Waiting',
    actorName: '',
    note: '',
    actedAt: '',
  }))
}

export async function GET(req) {
  try {
    await ensureDefaultFunds()
    const { searchParams } = new URL(req.url)
    const department = searchParams.get('department')
    const status = searchParams.get('status')
    const userId = searchParams.get('userId')

    const where = {}
    if (department && department !== 'ALL') where.department = department
    if (status && status !== 'ALL') where.status = status
    if (userId) where.requesterId = Number(userId)

    const [funds, requests, ledgers] = await Promise.all([
      prisma.pettyCashFund.findMany({ orderBy: { department: 'asc' } }),
      prisma.pettyCashRequest.findMany({ where, orderBy: { id: 'desc' } }),
      prisma.pettyCashLedger.findMany({
        take: 40,
        orderBy: { id: 'desc' },
        include: { fund: { select: { department: true, departmentLabel: true } } },
      }),
    ])

    return NextResponse.json({ success: true, funds, requests, ledgers })
  } catch (err) {
    console.error('[API PettyCash GET]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()

    // Mode Top-Up Saldo Petty Cash
    if (body.mode === 'topup') {
      const result = await topUpPettyCashFund({
        department: body.department || 'GA',
        amount: Number(body.amount),
        description: body.description || 'Top-Up Saldo Petty Cash',
        actorName: body.actorName || 'Finance',
      })
      return NextResponse.json({ success: true, data: result }, { status: 201 })
    }

    const {
      requesterId = 1,
      requesterName = 'Pemohon',
      requesterNik = '',
      department = 'GA',
      companyName = '',
      category = 'Servis Mobil',
      title,
      description = '',
      amount,
      neededDate = '',
      vehiclePlate = '',
      attachmentName = '',
    } = body

    if (!title || !amount || Number(amount) <= 0) {
      return NextResponse.json(
        { success: false, error: 'Judul pengajuan dan nominal (> 0) wajib diisi' },
        { status: 400 }
      )
    }

    const year = new Date().getFullYear()
    const prefix = `PC-${year}-`
    const lastRow = await prisma.pettyCashRequest.findFirst({
      where: { requestNumber: { startsWith: prefix } },
      orderBy: { requestNumber: 'desc' },
      select: { requestNumber: true },
    })
    const nextSeq = lastRow ? (Number(lastRow.requestNumber.slice(prefix.length)) || 0) + 1 : 1
    const requestNumber = `${prefix}${String(nextSeq).padStart(4, '0')}`
    const steps = buildInitialSteps()

    const bpm = await startBpmProcess({
      key: 'petty-cash-process',
      name: 'Pengajuan & Approval Petty Cash (GA & Sales)',
      description: 'Workflow pengajuan operasional GA & Sales Dept terhubung ke saldo kas kecil',
      xml: PETTY_CASH_BPMN_XML,
      initiatorId: requesterId,
      variables: {
        requestNumber,
        requesterName,
        department,
        category,
        amount: Number(amount),
      },
      initialTaskKey: STEP_META[0].key,
      initialTaskName: STEP_META[0].label,
    })

    const created = await prisma.pettyCashRequest.create({
      data: {
        requestNumber,
        requesterId: Number(requesterId) || 1,
        requesterName,
        requesterNik,
        department,
        companyName,
        category,
        title,
        description,
        amount: Number(amount),
        neededDate: neededDate || new Date().toISOString().slice(0, 10),
        vehiclePlate,
        attachmentName,
        status: 'Pending',
        currentStep: 1,
        steps,
        processInstanceId: bpm.processInstanceId,
        flowableProcessInstanceId: bpm.flowableProcessInstanceId,
      },
    })

    notifyWorkflowEvent({
      eventKey: 'petty_cash_requested',
      recipientType: 'approver',
      requesterUserId: created.requesterId,
      fallbackRoles: ['manager', 'finance', 'superadmin'],
      variables: {
        approver_name: STEP_META[0].label,
        request_number: created.requestNumber,
        employee_name: created.requesterName,
        department: created.department,
        title: created.title,
        amount: `Rp ${Number(created.amount || 0).toLocaleString('id-ID')}`,
        current_step: STEP_META[0].label,
      },
    }).catch(() => {})

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (err) {
    console.error('[API PettyCash POST]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const { id, action, actorName = 'Approver', note = '' } = body

    const record = await prisma.pettyCashRequest.findUnique({ where: { id: Number(id) } })
    if (!record) {
      return NextResponse.json({ success: false, error: 'Pengajuan tidak ditemukan' }, { status: 404 })
    }

    if (record.status === 'Disbursed' || record.status === 'Rejected') {
      return NextResponse.json(
        { success: false, error: `Pengajuan sudah berstatus ${record.status}` },
        { status: 400 }
      )
    }

    const approved = action === 'approve' || action === 'disburse'
    const steps = Array.isArray(record.steps) ? [...record.steps] : buildInitialSteps()
    const currentIdx = Math.max(0, (record.currentStep || 1) - 1)
    const nowIso = new Date().toISOString().slice(0, 10)

    if (steps[currentIdx]) {
      steps[currentIdx] = {
        ...steps[currentIdx],
        status: approved ? 'Approved' : 'Rejected',
        actorName,
        note: note || (approved ? 'Disetujui' : 'Ditolak'),
        actedAt: nowIso,
      }
    }

    const isLastStep = currentIdx >= steps.length - 1
    let nextStatus = record.status
    let nextStepNum = record.currentStep
    let nextTaskMeta = null

    if (!approved) {
      nextStatus = 'Rejected'
    } else if (isLastStep || action === 'disburse') {
      // Mark all remaining steps approved if disbursed directly at final step
      for (let i = currentIdx + 1; i < steps.length; i++) {
        steps[i] = { ...steps[i], status: 'Approved', actorName, note: note || 'Dicairkan', actedAt: nowIso }
      }
      nextStatus = 'Disbursed'
      nextStepNum = steps.length
    } else {
      nextStepNum = currentIdx + 2
      nextTaskMeta = STEP_META[currentIdx + 1]
      if (steps[currentIdx + 1]) {
        steps[currentIdx + 1] = { ...steps[currentIdx + 1], status: 'Pending' }
      }
      nextStatus = currentIdx + 1 === steps.length - 1 ? 'Approved' : 'Pending'
    }

    await advanceBpmTask({
      processInstanceId: record.processInstanceId,
      flowableProcessInstanceId: record.flowableProcessInstanceId,
      approved,
      actorName,
      note,
      nextTaskKey: nextTaskMeta?.key || null,
      nextTaskName: nextTaskMeta?.label || null,
      finalStepLabel: approved ? 'Dana Cair (Saldo Bertambah)' : 'Ditolak',
    })

    // Jika cair (Disbursed), tambah saldo PettyCashFund + catat PettyCashLedger
    if (nextStatus === 'Disbursed') {
      await creditPettyCashFund({
        department: record.department,
        refType: 'PETTY_CASH',
        refNumber: record.requestNumber,
        description: `[${record.category}] ${record.title}${record.vehiclePlate ? ` (${record.vehiclePlate})` : ''}`,
        amount: record.amount,
        actorName,
      })
    }

    const updated = await prisma.pettyCashRequest.update({
      where: { id: record.id },
      data: {
        status: nextStatus,
        currentStep: nextStepNum,
        steps,
        ...(nextStatus === 'Disbursed' ? { disbursedAt: nowIso, disbursedBy: actorName } : {}),
      },
    })

    notifyWorkflowEvent({
      eventKey: 'petty_cash_status_update',
      recipientType: 'requester',
      requesterUserId: updated.requesterId,
      variables: {
        employee_name: updated.requesterName,
        request_number: updated.requestNumber,
        title: updated.title,
        department: updated.department,
        amount: `Rp ${Number(updated.amount || 0).toLocaleString('id-ID')}`,
        status: updated.status,
        actor_name: actorName,
        note: note || '-',
      },
      accentColor: updated.status === 'Rejected' ? '#dc2626' : '#059669',
    }).catch(() => {})

    return NextResponse.json({ success: true, data: updated })
  } catch (err) {
    console.error('[API PettyCash PUT]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ success: false, error: 'id required' }, { status: 400 })
    await prisma.pettyCashRequest.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}
