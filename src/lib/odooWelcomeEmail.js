import { prisma } from './prisma.js'
import { getEmailBranding, sendNotificationEmail } from './emailService.js'

const DEFAULT_WELCOME_TEMPLATE = {
  active: true,
  accentColor: '#059669',
  subject: 'Akun PeopleHub Anda Telah Aktif — {{company_name}}',
  body: `Halo {{employee_name}},\n\nSelamat bergabung di **{{company_name}}**! Akun portal HCM PeopleHub Anda untuk posisi **{{position}}** ({{department}}) telah dibuat.\n\nBerikut detail login Anda:\n- **Link Login:** {{login_url}}\n- **Username:** {{username}}\n- **Password Default:** {{default_password}}\n\nDemi keamanan, segera ubah password default Anda setelah berhasil masuk melalui menu **Preferences**.\n\nSalam,\nTim HR {{company_name}}`,
  ctaText: 'Login ke PeopleHub',
  ctaUrl: '{{login_url}}',
}

async function getWelcomeTemplate() {
  try {
    const record = await prisma.appState.findUnique({
      where: { key: 'hcm-notification-settings-v1' },
    })
    if (record?.value) {
      const parsed = typeof record.value === 'string' ? JSON.parse(record.value) : record.value
      const tpl = parsed?.state?.templates?.odoo_employee_welcome
      if (tpl) return { ...DEFAULT_WELCOME_TEMPLATE, ...tpl }
    }
  } catch {
    // Fallback ke default template
  }
  return DEFAULT_WELCOME_TEMPLATE
}

/**
 * Mengirimkan email kredensial akun baru (link login, username, password default)
 * ke karyawan baru yang baru ditarik dari Odoo.
 */
export async function sendOdooWelcomeEmail({
  employeeName,
  email,
  username,
  defaultPassword,
  department,
  position,
}) {
  const cleanEmail = String(email || '').trim()
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { status: 'skipped', reason: 'no_email' }
  }

  const template = await getWelcomeTemplate()
  if (template.active === false) {
    return { status: 'skipped', reason: 'template_disabled' }
  }

  const branding = await getEmailBranding()
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://san-peoplehub.my.id').replace(/\/$/, '')
  const loginUrl = `${baseUrl}/login?username=${encodeURIComponent(username)}`

  const variables = {
    employee_name: employeeName || username,
    company_name: branding.companyName || 'San PeopleHub',
    department: department || '-',
    position: position || '-',
    username,
    default_password: defaultPassword,
    login_url: loginUrl,
  }

  const res = await sendNotificationEmail({
    to: cleanEmail,
    subject: template.subject,
    body: template.body,
    ctaText: template.ctaText || 'Login ke PeopleHub',
    ctaUrl: template.ctaUrl || '{{login_url}}',
    accentColor: template.accentColor || '#059669',
    eventKey: 'odoo_employee_welcome',
    variables,
    recipientName: employeeName || username,
  })

  if (!res.success) {
    return { status: 'failed', error: res.error || 'send_failed' }
  }
  if (res.skipped) {
    return { status: 'skipped', reason: 'smtp_inactive' }
  }
  return { status: 'sent', messageId: res.messageId }
}
