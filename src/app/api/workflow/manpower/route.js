import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { startBpmProcess, advanceBpmTask } from '@/lib/flowable/bpmRunner'
import { MANPOWER_REQUEST_BPMN_XML } from '@/lib/flowable/definitions/manpowerRequestBpmn'
import { notifyWorkflowEvent } from '@/lib/workflow/workflowEmailHelper'

export const dynamic = 'force-dynamic'

const STEP_META = [
  { level: 1, key: 'Task_DivHead', label: 'Approval Division / Dept Head' },
  { level: 2, key: 'Task_HRD', label: 'Review HRD / Talent Acquisition' },
  { level: 3, key: 'Task_Director', label: 'Final Approval Director' },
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
    const { searchParams } = new URL(req.url)
    const division = searchParams.get('division')
    const status = searchParams.get('status')
    const userId = searchParams.get('userId')

    const where = {}
    if (division && division !== 'ALL') where.division = division
    if (status && status !== 'ALL') where.status = status
    if (userId) where.requesterId = Number(userId)

    const requests = await prisma.manpowerRequest.findMany({
      where,
      orderBy: { id: 'desc' },
    })

    return NextResponse.json({ success: true, requests })
  } catch (err) {
    console.error('[API Manpower GET]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const body = await req.json()
    const {
      requesterId = 1,
      requesterName = 'Pemohon',
      division = '',
      department = '',
      companyName = '',
      positionTitle,
      headcount = 1,
      employmentType = 'PKWTT / Tetap',
      requestReason = 'Penambahan Baru (Expansion)',
      targetJoinDate = '',
      priority = 'Normal',
      minEducation = '',
      experienceYears = '',
      salaryRange = '',
      jobDescription = '',
      justification = '',
    } = body

    if (!positionTitle || Number(headcount) <= 0) {
      return NextResponse.json(
        { success: false, error: 'Nama posisi dan jumlah headcount (> 0) wajib diisi' },
        { status: 400 }
      )
    }

    const year = new Date().getFullYear()
    const prefix = `MPR-${year}-`
    const lastRow = await prisma.manpowerRequest.findFirst({
      where: { requestNumber: { startsWith: prefix } },
      orderBy: { requestNumber: 'desc' },
      select: { requestNumber: true },
    })
    const nextSeq = lastRow ? (Number(lastRow.requestNumber.slice(prefix.length)) || 0) + 1 : 1
    const requestNumber = `${prefix}${String(nextSeq).padStart(4, '0')}`
    const steps = buildInitialSteps()

    const bpm = await startBpmProcess({
      key: 'manpower-request-process',
      name: 'Permintaan SDM (Manpower Request)',
      description: 'Workflow pengajuan penambahan atau penggantian SDM seluruh divisi',
      xml: MANPOWER_REQUEST_BPMN_XML,
      initiatorId: requesterId,
      variables: {
        requestNumber,
        requesterName,
        division,
        department,
        positionTitle,
        headcount: Number(headcount),
      },
      initialTaskKey: STEP_META[0].key,
      initialTaskName: STEP_META[0].label,
    })

    const created = await prisma.manpowerRequest.create({
      data: {
        requestNumber,
        requesterId: Number(requesterId) || 1,
        requesterName,
        division,
        department,
        companyName,
        positionTitle,
        headcount: Number(headcount) || 1,
        employmentType,
        requestReason,
        targetJoinDate,
        priority,
        minEducation,
        experienceYears,
        salaryRange,
        jobDescription,
        justification,
        status: 'Pending',
        currentStep: 1,
        steps,
        processInstanceId: bpm.processInstanceId,
        flowableProcessInstanceId: bpm.flowableProcessInstanceId,
      },
    })

    notifyWorkflowEvent({
      eventKey: 'manpower_requested',
      recipientType: 'approver',
      requesterUserId: created.requesterId,
      fallbackRoles: ['hr', 'hr_manager', 'director', 'superadmin'],
      variables: {
        approver_name: STEP_META[0].label,
        request_number: created.requestNumber,
        employee_name: created.requesterName,
        department: created.department,
        position_title: created.positionTitle,
        headcount: String(created.headcount || 1),
        priority: created.priority || 'Normal',
      },
    }).catch(() => {})

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (err) {
    console.error('[API Manpower POST]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function PUT(req) {
  try {
    const body = await req.json()
    const { id, action, actorName = 'Approver', note = '' } = body

    const record = await prisma.manpowerRequest.findUnique({ where: { id: Number(id) } })
    if (!record) {
      return NextResponse.json({ success: false, error: 'Permintaan SDM tidak ditemukan' }, { status: 404 })
    }

    if (action === 'fulfill') {
      const updated = await prisma.manpowerRequest.update({
        where: { id: record.id },
        data: { status: 'Fulfilled' },
      })
      notifyWorkflowEvent({
      eventKey: 'manpower_status_update',
      recipientType: 'requester',
      requesterUserId: updated.requesterId,
      variables: {
        employee_name: updated.requesterName,
        request_number: updated.requestNumber,
        position_title: updated.positionTitle,
        headcount: String(updated.headcount || 1),
        status: updated.status,
        actor_name: actorName,
        note: note || '-',
      },
      accentColor: updated.status === 'Rejected' ? '#dc2626' : '#059669',
    }).catch(() => {})

    return NextResponse.json({ success: true, data: updated })
    }

    if (record.status === 'Approved' || record.status === 'Fulfilled' || record.status === 'Rejected') {
      return NextResponse.json(
        { success: false, error: `Permintaan sudah berstatus ${record.status}` },
        { status: 400 }
      )
    }

    const approved = action === 'approve'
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
    let nextStatus = 'Pending'
    let nextStepNum = record.currentStep
    let nextTaskMeta = null

    if (!approved) {
      nextStatus = 'Rejected'
    } else if (isLastStep) {
      nextStatus = 'Approved'
      nextStepNum = steps.length
    } else {
      nextStepNum = currentIdx + 2
      nextTaskMeta = STEP_META[currentIdx + 1]
      if (steps[currentIdx + 1]) {
        steps[currentIdx + 1] = { ...steps[currentIdx + 1], status: 'Pending' }
      }
    }

    await advanceBpmTask({
      processInstanceId: record.processInstanceId,
      flowableProcessInstanceId: record.flowableProcessInstanceId,
      approved,
      actorName,
      note,
      nextTaskKey: nextTaskMeta?.key || null,
      nextTaskName: nextTaskMeta?.label || null,
      finalStepLabel: approved ? 'Disetujui (Siap Rekrut)' : 'Ditolak',
    })

    const updated = await prisma.manpowerRequest.update({
      where: { id: record.id },
      data: {
        status: nextStatus,
        currentStep: nextStepNum,
        steps,
      },
    })

    notifyWorkflowEvent({
      eventKey: 'manpower_status_update',
      variables: {
        employee_name: updated.requesterName,
        request_number: updated.requestNumber,
        position_title: updated.positionTitle,
        headcount: String(updated.headcount || 1),
        status: updated.status,
        actor_name: actorName,
        note: note || '-',
      },
      accentColor: updated.status === 'Rejected' ? '#dc2626' : '#059669',
    }).catch(() => {})

    return NextResponse.json({ success: true, data: updated })
  } catch (err) {
    console.error('[API Manpower PUT]:', err)
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))
    if (!id) return NextResponse.json({ success: false, error: 'id required' }, { status: 400 })
    await prisma.manpowerRequest.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 })
  }
}
