import { prisma } from '@/lib/prisma'
import { sendNotificationEmail } from '@/lib/emailService'
import { DEFAULT_TEMPLATES } from '@/store/notificationSettingsStore'

/**
 * Mengirim notifikasi email untuk event workflow secara non-blocking
 * menggunakan template aktif di database (atau fallback DEFAULT_TEMPLATES).
 */
export async function notifyWorkflowEvent({
  eventKey,
  to = 'rihalbani10@gmail.com',
  variables = {},
  ctaUrl,
  ctaText,
  accentColor,
}) {
  try {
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
      to: to || 'rihalbani10@gmail.com',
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
