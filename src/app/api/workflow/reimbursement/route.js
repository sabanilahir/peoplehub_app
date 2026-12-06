import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { startBpmProcess, advanceBpmTask } from '@/lib/flowable/bpmRunner'
import { REIMBURSEMENT_BPMN_XML } from '@/lib/flowable/definitions/reimbursementRequestBpmn'
import { ensureDefaultFunds, deductPettyCashFund } from '@/lib/workflow/pettyCashLedgerHelper'
import { notifyWorkflowEvent } from '@/lib/workflow/workflowEmailHelper'

export const dynamic = 'force-dynamic'

const STEP_META = [
  { level: 1, key: 'Task_Manager', label: 'Approval Atasan Langsung' },
  { level: 2, key: 'Task_FinanceVerify', label: 'Verifikasi Nota & Finance' },
  { level: 3, key: 'Task_Disbursement', label: 'Pencairan & Pengurangan Pemakaian' },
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
    const status = searchParams.get('status')
    const fundingSource = searchParams.get('fundingSource')
    const userId = searchParams.get('userId')

    const where = {}
    if (status && status !== 'ALL') where.status = status
    if (fundingSource && fundingSource !== 'ALL') where.fundingSource = fundingSource
    if (userId) where.requesterId = Number(userId)

    const [funds, requests] = await Promise.all([
      prisma.pettyCashFund.findMany({ orderBy: { department: 'asc' } }),
      prisma.reimbursementRequest.findMany({ where, orderBy: { id: 'desc' } }),
    ])

    return NextResponse.json({ success: true, funds, requests })
  } catch (err) {
    console.error('[API Reimbursement GET]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const {
      requesterId = 1,
      requesterName = 'Pemohon',
      requesterNik = '',
      department = '',
      companyName = '',
      category = 'Operasional Lapangan',
      title,
      description = '',
      amount,
      expenseDate = '',
      attachmentName = '',
      fundingSource = 'POTONG_PETTY_CASH',
      pettyCashDepartment = 'GA',
    } = body

    if (!title || !amount || Number(amount) <= 0) {
      return NextResponse.json(
        { success: false, error: 'Judul klaim dan nominal (> 0) wajib diisi' },
        { status: 400 }
      )
    }

    const year = new Date().getFullYear()
    const prefix = `RMB-${year}-`
    const lastRow = await prisma.reimbursementRequest.findFirst({
      where: { requestNumber: { startsWith: prefix } },
      orderBy: { requestNumber: 'desc' },
      select: { requestNumber: true },
    })
    const nextSeq = lastRow ? (Number(lastRow.requestNumber.slice(prefix.length)) || 0) + 1 : 1
    const requestNumber = `${prefix}${String(nextSeq).padStart(4, '0')}`
    const steps = buildInitialSteps()

    const bpm = await startBpmProcess({
      key: 'reimbursement-process',
      name: 'Klaim & Approval Reimbursement (Potong Saldo Petty Cash)',
      description: 'Workflow klaim reimbursement yang memotong pemakaian saldo Petty Cash saat cair',
      xml: REIMBURSEMENT_BPMN_XML,
      initiatorId: requesterId,
      variables: {
        requestNumber,
        requesterName,
        department,
        category,
        amount: Number(amount),
        fundingSource,
        pettyCashDepartment,
      },
      initialTaskKey: STEP_META[0].key,
      initialTaskName: STEP_META[0].label,
    })

    const created = await prisma.reimbursementRequest.create({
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
        expenseDate: expenseDate || new Date().toISOString().slice(0, 10),
        attachmentName,
        fundingSource,
        pettyCashDepartment: fundingSource === 'POTONG_PETTY_CASH' ? pettyCashDepartment || 'GA' : '',
        status: 'Pending',
        currentStep: 1,
        steps,
        processInstanceId: bpm.processInstanceId,
        flowableProcessInstanceId: bpm.flowableProcessInstanceId,
      },
    })

    notifyWorkflowEvent({
      eventKey: 'reimbursement_requested',
      recipientType: 'approver',
      requesterUserId: created.requesterId,
      fallbackRoles: ['manager', 'finance', 'superadmin'],
      variables: {
        approver_name: STEP_META[0].label,
        request_number: created.requestNumber,
        employee_name: created.requesterName,
        category: created.category,
        title: created.title,
        amount: `Rp ${Number(created.amount || 0).toLocaleString('id-ID')}`,
        funding_source: created.fundingSource === 'POTONG_PETTY_CASH' ? `Potong Petty Cash (${created.pettyCashDepartment || 'GA'})` : 'Transfer Bank',
      },
    }).catch(() => {})

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (err) {
    console.error('[API Reimbursement POST]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const { id, action, actorName = 'Approver', note = '' } = body

    const record = await prisma.reimbursementRequest.findUnique({ where: { id: Number(id) } })
    if (!record) {
      return NextResponse.json({ success: false, error: 'Klaim tidak ditemukan' }, { status: 404 })
    }
    if (record.status === 'Disbursed' || record.status === 'Rejected') {
      return NextResponse.json(
        { success: false, error: `Klaim sudah berstatus ${record.status}` },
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
      finalStepLabel: approved ? 'Reimbursement Cair' : 'Ditolak',
    })

    // Jika cair & sumber dana POTONG_PETTY_CASH, kurangi pemakaian saldo PettyCashFund
    if (nextStatus === 'Disbursed' && record.fundingSource === 'POTONG_PETTY_CASH') {
      await deductPettyCashFund({
        department: record.pettyCashDepartment || 'GA',
        refType: 'REIMBURSEMENT',
        refNumber: record.requestNumber,
        description: `[Reimbursement - ${record.category}] ${record.title} (${record.requesterName})`,
        amount: record.amount,
        actorName,
      })
    }

    const updated = await prisma.reimbursementRequest.update({
      where: { id: record.id },
      data: {
        status: nextStatus,
        currentStep: nextStepNum,
        steps,
        ...(nextStatus === 'Disbursed' ? { disbursedAt: nowIso, disbursedBy: actorName } : {}),
      },
    })

    notifyWorkflowEvent({
      eventKey: 'reimbursement_status_update',
      recipientType: 'requester',
      requesterUserId: updated.requesterId,
      variables: {
        employee_name: updated.requesterName,
        request_number: updated.requestNumber,
        title: updated.title,
        amount: `Rp ${Number(updated.amount || 0).toLocaleString('id-ID')}`,
        status: updated.status,
        actor_name: actorName,
        note: note || '-',
      },
      accentColor: updated.status === 'Rejected' ? '#dc2626' : '#059669',
    }).catch(() => {})

    return NextResponse.json({ success: true, data: updated })
  } catch (err) {
    console.error('[API Reimbursement PUT]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ success: false, error: 'id required' }, { status: 400 })
    await prisma.reimbursementRequest.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}
