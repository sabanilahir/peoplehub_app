import { prisma } from '@/lib/prisma'
import { sendNotificationEmail } from '@/lib/emailService'
import { DEFAULT_TEMPLATES } from '@/store/notificationSettingsStore'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false
  const clean = email.trim()
  if (!clean || clean === '0') return false
  const lower = clean.toLowerCase()
  if (lower.endsWith('@testing.com') || lower.endsWith('@example.com')) return false
  return EMAIL_RE.test(clean)
}

/**
 * Mencari alamat email penerima yang valid dari tabel User dan Employee.
 */
export async function resolveWorkflowRecipients({
  recipientType = 'approver',
  requesterUserId = null,
  requesterEmployeeId = null,
  approverUserId = null,
  approverEmployeeId = null,
  fallbackRoles = ['hr', 'hr_manager', 'superadmin'],
} = {}) {
  const found = new Set()

  const addIfValid = (val) => {
    if (isValidEmail(val)) found.add(val.trim())
  }

  try {
    if (recipientType === 'requester') {
      if (requesterUserId) {
        const u = await prisma.user.findUnique({
          where: { id: Number(requesterUserId) },
          select: { email: true, employeeId: true },
        })
        addIfValid(u?.email)
        if (!found.size && u?.employeeId) {
          const e = await prisma.employee.findUnique({
            where: { id: u.employeeId },
            select: { email: true },
          })
          addIfValid(e?.email)
        }
      }
      if (!found.size && requesterEmployeeId) {
        const e = await prisma.employee.findUnique({
          where: { id: Number(requesterEmployeeId) },
          select: { email: true },
        })
        addIfValid(e?.email)
        if (!found.size) {
          const u = await prisma.user.findFirst({
            where: { employeeId: Number(requesterEmployeeId) },
            select: { email: true },
          })
          addIfValid(u?.email)
        }
      }
    } else {
      // recipientType === 'approver'
      if (approverUserId) {
        const u = await prisma.user.findUnique({
          where: { id: Number(approverUserId) },
          select: { email: true, employeeId: true },
        })
        addIfValid(u?.email)
        if (!found.size && u?.employeeId) {
          const e = await prisma.employee.findUnique({
            where: { id: u.employeeId },
            select: { email: true },
          })
          addIfValid(e?.email)
        }
      }
      if (!found.size && approverEmployeeId) {
        const e = await prisma.employee.findUnique({
          where: { id: Number(approverEmployeeId) },
          select: { email: true },
        })
        addIfValid(e?.email)
        if (!found.size) {
          const u = await prisma.user.findFirst({
            where: { employeeId: Number(approverEmployeeId) },
            select: { email: true },
          })
          addIfValid(u?.email)
        }
      }
      // Cari atasan langsung dari requesterEmployeeId jika approver belum ditentukan
      if (!found.size && (requesterEmployeeId || requesterUserId)) {
        let empId = requesterEmployeeId ? Number(requesterEmployeeId) : null
        if (!empId && requesterUserId) {
          const reqU = await prisma.user.findUnique({
            where: { id: Number(requesterUserId) },
            select: { employeeId: true },
          })
          empId = reqU?.employeeId || null
        }
        if (empId) {
          const reqEmp = await prisma.employee.findUnique({
            where: { id: empId },
            select: { approver1Id: true, managerId: true },
          })
          const mgrEmpId = reqEmp?.approver1Id || reqEmp?.managerId
          if (mgrEmpId) {
            const mgrEmp = await prisma.employee.findUnique({
              where: { id: mgrEmpId },
              select: { email: true },
            })
            addIfValid(mgrEmp?.email)
            if (!found.size) {
              const mgrU = await prisma.user.findFirst({
                where: { employeeId: mgrEmpId },
                select: { email: true },
              })
              addIfValid(mgrU?.email)
            }
          }
        }
      }
      // Fallback ke role approver (HR / Manager / Finance / Superadmin)
      if (!found.size && Array.isArray(fallbackRoles) && fallbackRoles.length > 0) {
        const roleUsers = await prisma.user.findMany({
          where: { role: { in: fallbackRoles } },
          select: { email: true },
          take: 5,
        })
        roleUsers.forEach((u) => addIfValid(u.email))
      }
    }
  } catch (err) {
    console.warn('[WorkflowEmail] Error resolving recipient email:', err.message)
  }

  return Array.from(found)
}

/**
 * Mengirim notifikasi email untuk event workflow secara non-blocking
 * ke alamat email user/approver asli dari database (atau override jika `to` diberikan).
 */
export async function notifyWorkflowEvent({
  eventKey,
  to = null,
  recipientType = 'approver',
  requesterUserId = null,
  requesterEmployeeId = null,
  approverUserId = null,
  approverEmployeeId = null,
  fallbackRoles = ['hr', 'hr_manager', 'superadmin'],
  variables = {},
  ctaUrl,
  ctaText,
  accentColor,
}) {
  try {
    let targetEmails = []
    if (to) {
      const list = Array.isArray(to) ? to : [to]
      targetEmails = list.filter(isValidEmail)
    }
    if (targetEmails.length === 0) {
      targetEmails = await resolveWorkflowRecipients({
        recipientType,
        requesterUserId,
        requesterEmployeeId,
        approverUserId,
        approverEmployeeId,
        fallbackRoles,
      })
    }

    if (targetEmails.length === 0) {
      console.log(`[WorkflowEmail] Skip ${eventKey}: tidak ada email penerima valid di DB.`)
      return { success: true, skipped: true, reason: 'no_valid_recipient_email' }
    }

    let template = DEFAULT_TEMPLATES[eventKey] || {}
    try {
      const record = await prisma.appState.findUnique({
        where: { key: 'hcm-notification-settings-v1' },
      })
      if (record?.value) {
        const parsed = typeof record.value === 'string' ? JSON.parse(record.value) : record.value
        if (parsed?.state?.templates?.[eventKey]) {
          template = { ...template, ...parsed.state.templates[eventKey] }
        }
      }
    } catch {
      // Gunakan template default
    }

    if (template.active === false) return { success: true, skipped: true }

    return await sendNotificationEmail({
      to: targetEmails.join(', '),
      subject: template.subject || `[PeopleHub Workflow] ${eventKey}`,
      body: template.body || '',
      ctaText: ctaText !== undefined ? ctaText : (template.ctaText || ''),
      ctaUrl: ctaUrl !== undefined ? ctaUrl : (template.ctaUrl || '/workflow/tasks'),
      accentColor: accentColor || template.accentColor || '#2563eb',
      eventKey,
      variables,
      recipientName: variables.approver_name || variables.employee_name || '',
    })
  } catch (err) {
    console.error(`[WorkflowEmail] Gagal mengirim email (${eventKey}):`, err)
    return { success: false, error: err.message }
  }
}
