// Runs `prisma migrate deploy`, `prisma db push --skip-generate`, and an
// idempotent menu/role bootstrap during `npm run build` when DATABASE_URL is
// configured — so Vercel/server deploys stay in sync without manual scripts.
// Never fails the build if DATABASE_URL is absent or unreachable.
import { execSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'

if (!process.env.DATABASE_URL) {
  console.log('[db] No DATABASE_URL set — skipping migrations (app uses local seed data).')
  process.exit(0)
}

try {
  console.log('[db] Applying migrations (prisma migrate deploy)…')
  execSync('npx prisma migrate deploy', { stdio: 'inherit' })
  console.log('[db] Migrations applied.')
} catch (e) {
  console.warn('[db] migrate deploy skipped/failed — continuing:', e?.message || e)
}

try {
  console.log('[db] Syncing schema (prisma db push --skip-generate)…')
  execSync('npx prisma db push --skip-generate', { stdio: 'inherit' })
  console.log('[db] Schema synced.')
} catch (e) {
  console.warn('[db] db push failed — continuing:', e?.message || e)
}

async function bootstrapOffboardingMenusAndRoles() {
  const p = new PrismaClient()
  try {
    // Ensure MenuItem autoincrement sequence is in sync with existing max(id)
    await p.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"MenuItem"', 'id'), COALESCE((SELECT MAX(id) FROM "MenuItem"), 1))`).catch(() => {})

    await p.permission.upsert({
      where: { key: 'mss_offboarding' },
      update: { name: 'Offboarding Tim (Ajukan Resign & Checklist)', group: 'mss' },
      create: { key: 'mss_offboarding', name: 'Offboarding Tim (Ajukan Resign & Checklist)', group: 'mss' },
    })

    await p.permission.upsert({
      where: { key: 'hr_commission' },
      update: { name: 'Komisi & Insentif (Affiliate, Reseller, SPV)', group: 'hr' },
      create: { key: 'hr_commission', name: 'Komisi & Insentif (Affiliate, Reseller, SPV)', group: 'hr' },
    })

    await p.permission.upsert({
      where: { key: 'hr_disciplinary' },
      update: { name: 'Disiplin & Surat Peringatan (SP)', group: 'hr' },
      create: { key: 'hr_disciplinary', name: 'Disiplin & Surat Peringatan (SP)', group: 'hr' },
    })

    await p.permission.upsert({
      where: { key: 'ess_warnings' },
      update: { name: 'Teguran & Surat Peringatan Saya', group: 'ess' },
      create: { key: 'ess_warnings', name: 'Teguran & Surat Peringatan Saya', group: 'ess' },
    })

    await p.menuItem.updateMany({
      where: { key: 'mss' },
      data: { roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']) },
    })
    const mssParent = await p.menuItem.findFirst({ where: { key: 'mss' } })
    if (mssParent) {
      await p.menuItem.upsert({
        where: { key: 'mss-offboarding' },
        update: {
          label: 'Ajukan Resign', icon: 'userMinus', href: '/mss/offboarding',
          parentId: mssParent.id,
          roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 6, active: true,
        },
        create: {
          key: 'mss-offboarding', label: 'Ajukan Resign', icon: 'userMinus', href: '/mss/offboarding',
          parentId: mssParent.id,
          roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 6, active: true,
        },
      })
      await p.menuItem.upsert({
        where: { key: 'mss-offboarding-checklist' },
        update: {
          label: 'Offboarding Checklist', icon: 'listChecks', href: '/mss/offboarding-checklist',
          parentId: mssParent.id,
          roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 7, active: true,
        },
        create: {
          key: 'mss-offboarding-checklist', label: 'Offboarding Checklist', icon: 'listChecks', href: '/mss/offboarding-checklist',
          parentId: mssParent.id,
          roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 7, active: true,
        },
      })
    }

    const hrOffParent = await p.menuItem.findFirst({ where: { key: 'hr-offboarding' } })
    if (hrOffParent) {
      const hrRoles = JSON.stringify(['hr', 'hr_officer', 'hr_manager', 'superadmin'])
      const hrChildren = [
        { key: 'hr-offboarding-overview', label: 'Monitor & Persetujuan', icon: 'gauge', href: '/hr/employee/personnel-action/offboarding-overview', order: 1 },
        { key: 'hr-offboarding-checklist', label: 'Offboarding Checklist', icon: 'checkCircle', href: '/hr/employee/personnel-action/offboarding-checklist', order: 2 },
        { key: 'hr-offboarding-auto-assign', label: 'Template & Auto Assign', icon: 'zap', href: '/hr/employee/personnel-action/offboarding-auto-assign', order: 3 },
        { key: 'hr-offboarding-notify', label: 'Departments to Notify', icon: 'bell', href: '/hr/employee/personnel-action/offboarding-notify', order: 4 },
      ]
      for (const ch of hrChildren) {
        await p.menuItem.upsert({
          where: { key: ch.key },
          update: {
            label: ch.label, icon: ch.icon, href: ch.href,
            parentId: hrOffParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
            order: ch.order, active: true,
          },
          create: {
            key: ch.key, label: ch.label, icon: ch.icon, href: ch.href,
            parentId: hrOffParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
            order: ch.order, active: true,
          },
        })
      }
    }

    const hrParent = await p.menuItem.findFirst({ where: { key: 'hr' } })
    if (hrParent) {
      const hrRoles = JSON.stringify(['hr', 'hr_officer', 'hr_manager', 'superadmin'])
      // Replace /hr/performance menu with /hr/disciplinary
      await p.menuItem.updateMany({
        where: { key: 'hr-performance' },
        data: { active: false },
      })
      const discParent = await p.menuItem.upsert({
        where: { key: 'hr-disciplinary' },
        update: {
          label: 'Disiplin & Surat Peringatan', icon: 'alertCircle', href: '/hr/disciplinary/warnings',
          parentId: hrParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 10, active: true,
        },
        create: {
          key: 'hr-disciplinary', label: 'Disiplin & Surat Peringatan', icon: 'alertCircle', href: '/hr/disciplinary/warnings',
          parentId: hrParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 10, active: true,
        },
      })
      await p.menuItem.upsert({
        where: { key: 'hr-disciplinary-warnings' },
        update: {
          label: 'Penerbitan & Monitoring SP', icon: 'fileText', href: '/hr/disciplinary/warnings',
          parentId: discParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 1, active: true,
        },
        create: {
          key: 'hr-disciplinary-warnings', label: 'Penerbitan & Monitoring SP', icon: 'fileText', href: '/hr/disciplinary/warnings',
          parentId: discParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 1, active: true,
        },
      })
      await p.menuItem.upsert({
        where: { key: 'hr-disciplinary-rules' },
        update: {
          label: 'Setting Aturan SP (Pasal 39 & 40)', icon: 'settings', href: '/hr/disciplinary/rules',
          parentId: discParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 2, active: true,
        },
        create: {
          key: 'hr-disciplinary-rules', label: 'Setting Aturan SP (Pasal 39 & 40)', icon: 'settings', href: '/hr/disciplinary/rules',
          parentId: discParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 2, active: true,
        },
      })

      const commParent = await p.menuItem.upsert({
        where: { key: 'hr-commission' },
        update: {
          label: 'Komisi', icon: 'coins', href: '/hr/commission/affiliate',
          parentId: hrParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 20, active: true,
        },
        create: {
          key: 'hr-commission', label: 'Komisi', icon: 'coins', href: '/hr/commission/affiliate',
          parentId: hrParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 20, active: true,
        },
      })
      await p.menuItem.upsert({
        where: { key: 'hr-commission-affiliate' },
        update: {
          label: 'Komisi Affiliate', icon: 'coins', href: '/hr/commission/affiliate',
          parentId: commParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 1, active: true,
        },
        create: {
          key: 'hr-commission-affiliate', label: 'Komisi Affiliate', icon: 'coins', href: '/hr/commission/affiliate',
          parentId: commParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 1, active: true,
        },
      })
      await p.menuItem.upsert({
        where: { key: 'hr-commission-reseller' },
        update: {
          label: 'Komisi Reseller', icon: 'coins', href: '/hr/commission/reseller',
          parentId: commParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 2, active: true,
        },
        create: {
          key: 'hr-commission-reseller', label: 'Komisi Reseller', icon: 'coins', href: '/hr/commission/reseller',
          parentId: commParent.id, roles: hrRoles, departments: JSON.stringify(['*']),
          order: 2, active: true,
        },
      })
    }

    const essParent = await p.menuItem.findFirst({ where: { key: 'ess' } })
    if (essParent) {
      await p.menuItem.upsert({
        where: { key: 'ess-warnings' },
        update: {
          label: 'Teguran & SP Saya', icon: 'alertCircle', href: '/ess/warnings',
          parentId: essParent.id, roles: JSON.stringify(['*']), departments: JSON.stringify(['*']),
          order: 12, active: true,
        },
        create: {
          key: 'ess-warnings', label: 'Teguran & SP Saya', icon: 'alertCircle', href: '/ess/warnings',
          parentId: essParent.id, roles: JSON.stringify(['*']), departments: JSON.stringify(['*']),
          order: 12, active: true,
        },
      })
    }

    if (mssParent) {
      await p.menuItem.upsert({
        where: { key: 'mss-warnings' },
        update: {
          label: 'Teguran & SP Tim', icon: 'alertCircle', href: '/mss/warnings',
          parentId: mssParent.id, roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 8, active: true,
        },
        create: {
          key: 'mss-warnings', label: 'Teguran & SP Tim', icon: 'alertCircle', href: '/mss/warnings',
          parentId: mssParent.id, roles: JSON.stringify(['manager', 'supervisor', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']), order: 8, active: true,
        },
      })
    }

    const payrollParent = await p.menuItem.findFirst({ where: { key: 'hr-payroll' } })
    if (payrollParent) {
      await p.menuItem.upsert({
        where: { key: 'hr-payroll-thr' },
        update: {
          label: 'Penghitungan THR', icon: 'coins', href: '/hr/payroll/thr',
          parentId: payrollParent.id,
          roles: JSON.stringify(['hr', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']),
          order: 3, active: true,
        },
        create: {
          key: 'hr-payroll-thr', label: 'Penghitungan THR', icon: 'coins', href: '/hr/payroll/thr',
          parentId: payrollParent.id,
          roles: JSON.stringify(['hr', 'hr_manager', 'superadmin']),
          departments: JSON.stringify(['*']),
          order: 3, active: true,
        },
      })
    }

    const wfParent = await p.menuItem.findFirst({ where: { key: 'user-workflow' } })
    if (wfParent) {
      await p.menuItem.update({
        where: { id: wfParent.id },
        data: { icon: 'kanban' },
      })
      const wfItems = [
        { key: 'user-workflow-petty-cash', label: 'Petty Cash', icon: 'coins', href: '/workflow/petty-cash', order: 5 },
        { key: 'user-workflow-reimbursement', label: 'Reimbursement', icon: 'fileText', href: '/workflow/reimbursement', order: 6 },
        { key: 'user-workflow-manpower', label: 'Permintaan SDM', icon: 'users', href: '/workflow/manpower', order: 7 },
      ]
      for (const wfi of wfItems) {
        await p.menuItem.upsert({
          where: { key: wfi.key },
          update: {
            label: wfi.label, icon: wfi.icon, href: wfi.href,
            parentId: wfParent.id, roles: JSON.stringify(['*']), departments: JSON.stringify(['*']),
            order: wfi.order, active: true,
          },
          create: {
            key: wfi.key, label: wfi.label, icon: wfi.icon, href: wfi.href,
            parentId: wfParent.id, roles: JSON.stringify(['*']), departments: JSON.stringify(['*']),
            order: wfi.order, active: true,
          },
        })
      }
    }

    const essKeys = ['ess_profile','ess_clock','ess_calendar','ess_attendance','ess_leave_apply','ess_leave_balance','ess_payslip','ess_overtime','ess_onboarding','ess_offboarding','ess_livestream','ess_performance','ess_pip','ess_warnings']
    const mssKeys = ['mss_attendance','mss_leave','mss_performance','mss_talent','mss_approve_overtime','mss_offboarding']
    const workflowKeys = ['workflow_tasks','workflow_my_requests','workflow_history']
    const mgrPerms = ['dashboard_view', ...essKeys, ...mssKeys, ...workflowKeys]

    for (const roleName of ['staff', 'senior_staff', 'employee']) {
      const r = await p.role.findUnique({ where: { name: roleName } })
      if (r) {
        const existing = Array.isArray(r.permissions) ? r.permissions : []
        const merged = Array.from(new Set([...existing, 'ess_warnings']))
        if (merged.length !== existing.length) {
          await p.role.update({ where: { name: roleName }, data: { permissions: merged } })
        }
      }
    }

    for (const roleName of ['manager', 'supervisor']) {
      const r = await p.role.findUnique({ where: { name: roleName } })
      if (r) {
        const existing = Array.isArray(r.permissions) ? r.permissions : []
        const merged = Array.from(new Set([...existing, ...mgrPerms]))
        if (merged.length !== existing.length) {
          await p.role.update({ where: { name: roleName }, data: { permissions: merged } })
        }
      }
    }

    for (const roleName of ['hr', 'hr_officer', 'hr_manager']) {
      const r = await p.role.findUnique({ where: { name: roleName } })
      if (r) {
        const existing = Array.isArray(r.permissions) ? r.permissions : []
        const extra = roleName === 'hr_manager'
          ? ['hr_offboarding', 'hr_commission', 'hr_disciplinary', 'ess_warnings', ...mssKeys]
          : ['hr_offboarding', 'hr_commission', 'hr_disciplinary', 'ess_warnings', 'mss_offboarding']
        const merged = Array.from(new Set([...existing, ...extra]))
        if (merged.length !== existing.length) {
          await p.role.update({ where: { name: roleName }, data: { permissions: merged } })
        }
      }
    }
    console.log('[db] Offboarding menus & role permissions synced.')
  } catch (e) {
    console.warn('[db] Bootstrap warning:', e?.message || e)
  } finally {
    await p.$disconnect()
  }
}

await bootstrapOffboardingMenusAndRoles()
process.exit(0)
