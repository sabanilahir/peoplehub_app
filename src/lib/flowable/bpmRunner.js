import { prisma } from '@/lib/prisma'
import { deployProcess, startProcess, getTasks, completeTask, deleteProcessInstance } from '@/lib/flowable/client'

/**
 * Memulai instance BPM Engine (mencoba Flowable REST Engine bila aktif +
 * selalu mencatat WorkflowDefinition, ProcessInstance, dan ProcessTask di PostgreSQL).
 */
export async function startBpmProcess({
  key,
  name,
  description = '',
  xml,
  initiatorId = 1,
  variables = {},
  initialTaskKey,
  initialTaskName,
}) {
  // 1. Pastikan WorkflowDefinition tersimpan di PostgreSQL
  const def = await prisma.workflowDefinition.upsert({
    where: { key },
    update: { name, description, xml, active: true },
    create: { key, name, description, xml, active: true },
  })

  // 2. Coba start di Flowable REST Engine (non-blocking fallback ke local PostgreSQL BPM)
  let flowableProcessInstanceId = null
  let flowableTaskId = null
  try {
    const flowableVars = Object.entries(variables).map(([k, v]) => ({
      name: k,
      value: v,
    }))
    let startRes = await startProcess(key, flowableVars)
    if (!startRes.success) {
      await deployProcess(xml, name, key)
      startRes = await startProcess(key, flowableVars)
    }
    if (startRes.success && startRes.data?.id) {
      flowableProcessInstanceId = String(startRes.data.id)
      const tasksRes = await getTasks({ processInstanceId: flowableProcessInstanceId })
      const firstTask = tasksRes?.data?.data?.[0]
      if (firstTask?.id) flowableTaskId = String(firstTask.id)
    }
  } catch {
    // Flowable REST server offline -> lanjutkan dengan local PostgreSQL BPM engine
  }

  // 3. Buat ProcessInstance + ProcessTask pertama di PostgreSQL
  const instance = await prisma.processInstance.create({
    data: {
      definitionId: def.id,
      flowableId: flowableProcessInstanceId,
      status: 'active',
      currentStep: initialTaskName,
      initiatorId: Number(initiatorId) || 1,
      variables,
      tasks: {
        create: {
          flowableTaskId,
          taskKey: initialTaskKey,
          taskName: initialTaskName,
          status: 'pending',
          variables,
        },
      },
    },
    include: { tasks: true },
  })

  return {
    definitionId: def.id,
    processInstanceId: instance.id,
    flowableProcessInstanceId,
    activeTaskId: instance.tasks?.[0]?.id || null,
  }
}

/**
 * Memajukan atau menyelesaikan task BPM Engine saat ini.
 */
export async function advanceBpmTask({
  processInstanceId,
  flowableProcessInstanceId,
  approved,
  actorName = 'Approver',
  note = '',
  nextTaskKey = null,
  nextTaskName = null,
  finalStepLabel = 'Selesai',
  variables = {},
}) {
  if (!processInstanceId) return null

  const pendingTask = await prisma.processTask.findFirst({
    where: { instanceId: Number(processInstanceId), status: 'pending' },
    orderBy: { id: 'desc' },
  })

  // Coba selesaikan task di Flowable REST jika terhubung
  if (flowableProcessInstanceId) {
    try {
      const tasksRes = await getTasks({ processInstanceId: flowableProcessInstanceId })
      const activeFlowableTask = tasksRes?.data?.data?.[0]
      if (activeFlowableTask?.id) {
        await completeTask(activeFlowableTask.id, [
          { name: 'approved', value: Boolean(approved) },
          { name: 'actorName', value: actorName },
          { name: 'note', value: note },
        ])
      }
    } catch {
      // Abaikan jika Flowable REST tidak aktif
    }
  }

  if (pendingTask) {
    await prisma.processTask.update({
      where: { id: pendingTask.id },
      data: {
        status: approved ? 'completed' : 'rejected',
        completedAt: new Date(),
        note: note || (approved ? `Disetujui oleh ${actorName}` : `Ditolak oleh ${actorName}`),
      },
    })
  }

  if (!approved) {
    if (flowableProcessInstanceId) {
      try {
        await deleteProcessInstance(flowableProcessInstanceId, note || 'Workflow rejected')
      } catch {}
    }

    await prisma.processInstance.update({
      where: { id: Number(processInstanceId) },
      data: {
        status: 'cancelled',
        currentStep: 'Ditolak',
        completedAt: new Date(),
      },
    })
    return { status: 'cancelled' }
  }

  if (nextTaskKey && nextTaskName) {
    let nextFlowableTaskId = null
    if (flowableProcessInstanceId) {
      try {
        const tasksRes = await getTasks({ processInstanceId: flowableProcessInstanceId })
        nextFlowableTaskId = tasksRes?.data?.data?.[0]?.id
          ? String(tasksRes.data.data[0].id)
          : null
      } catch {
        // ignore
      }
    }

    await prisma.processTask.create({
      data: {
        instanceId: Number(processInstanceId),
        flowableTaskId: nextFlowableTaskId,
        taskKey: nextTaskKey,
        taskName: nextTaskName,
        status: 'pending',
        variables,
      },
    })

    await prisma.processInstance.update({
      where: { id: Number(processInstanceId) },
      data: { currentStep: nextTaskName },
    })
    return { status: 'active', currentStep: nextTaskName }
  }

  if (flowableProcessInstanceId) {
    try {
      const rem = await getTasks({ processInstanceId: flowableProcessInstanceId })
      if (Array.isArray(rem?.data?.data) && rem.data.data.length > 0) {
        await deleteProcessInstance(flowableProcessInstanceId, finalStepLabel || 'Workflow completed')
      }
    } catch {}
  }

  await prisma.processInstance.update({
    where: { id: Number(processInstanceId) },
    data: {
      status: 'completed',
      currentStep: finalStepLabel,
      completedAt: new Date(),
    },
  })
  return { status: 'completed' }
}
