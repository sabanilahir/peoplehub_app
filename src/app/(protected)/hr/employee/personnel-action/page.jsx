'use client'
import Icon from '@/components/ui/Icon'
import Link from 'next/link'
import { usePersonnelActionStore, PA_ACTION_COLOR, PA_STATUS_COLOR } from '@/store/personnelActionStore'
import { useEmployeeStore } from '@/store/employeeStore'
import { useT } from '@/store/languageStore'

const ALL_ACTIONS = (t) => [
  { key: 'Promote',                href: 'promote',                desc: t('Kenaikan posisi & grade karyawan', 'Position & grade promotion') },
  { key: 'Transfer',               href: 'transfer',               desc: t('Mutasi antar departemen (satu perusahaan)', 'Transfer within company') },
  { key: 'Demote',                 href: 'demote',                 desc: t('Penurunan posisi atau grade karyawan', 'Position or grade demotion') },
  { key: 'Transfer Across Company',href: 'transfer-across-company',desc: t('Mutasi lintas perusahaan dalam group', 'Transfer across group companies') },
  { key: 'Terminate',              href: 'terminate',              desc: t('Pemutusan hubungan kerja & pengunduran diri (Resign)', 'Employment termination & Resignation') },
  { key: 'Rehire',                 href: 'rehire',                 desc: t('Rekrutmen kembali mantan karyawan', 'Re-hire former employee') },
  { key: 'Change Employment Type', href: 'change-employment-type', desc: t('Ubah jenis kepegawaian (kontrak ↔ tetap)', 'Change employment type') },
  { key: 'Extend Contract',        href: 'extend-contract',        desc: t('Perpanjangan masa berlaku kontrak kerja (PKWT)', 'Extend employment contract period') },
]

const ACTIONS = (t) => [
  {
    key: 'Terminate',
    href: 'terminate',
    icon: 'userMinus',
    desc: t('Pemutusan hubungan kerja, pengunduran diri (Resign), dan inisiasi alur offboarding.', 'Employment termination, resignation, and offboarding initiation.'),
    accentBar: 'from-rose-500 to-red-600',
    cardBorder: 'border-rose-100 hover:border-rose-300',
    iconBox: 'bg-rose-50 text-rose-600 ring-1 ring-rose-100',
    ctaColor: 'text-rose-600 group-hover:text-rose-700',
  },
  {
    key: 'Extend Contract',
    href: 'extend-contract',
    icon: 'calendar',
    desc: t('Perpanjangan masa berlaku kontrak kerja (PKWT) dan pembaruan periode kerja.', 'Extend employment contract (PKWT) period and renewal tracking.'),
    accentBar: 'from-teal-500 to-emerald-600',
    cardBorder: 'border-teal-100 hover:border-teal-300',
    iconBox: 'bg-teal-50 text-teal-600 ring-1 ring-teal-100',
    ctaColor: 'text-teal-600 group-hover:text-teal-700',
  },
]

const OFFBOARDING_SHORTCUTS = (t) => [
  {
    href: '/hr/employee/personnel-action/offboarding-overview?tab=monitor',
    icon: 'userMinus',
    title: t('Offboarding Monitor & Exit Clearance', 'Offboarding Monitor & Exit Clearance'),
    badge: 'HR / GA',
    desc: t('Pantau progres clearance karyawan keluar, pengembalian aset, dan terbitkan Paklaring.', 'Monitor employee exit clearance, asset returns, and issue reference letters.'),
    cta: t('Pantau', 'Monitor'),
    iconBox: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100',
    badgeCls: 'bg-indigo-50 text-indigo-700',
    borderCls: 'border-gray-200/80 hover:border-indigo-300',
    ctaCls: 'text-indigo-600',
  },
  {
    href: '/hr/employee/personnel-action/offboarding-checklist',
    icon: 'clipboardList',
    title: t('Master Offboarding Checklist', 'Master Offboarding Checklist'),
    badge: 'Config',
    desc: t('Kelola daftar butir checklist serah terima departemen HR, IT, GA, dan Finance.', 'Manage checklist items for HR, IT, GA, and Finance departments.'),
    cta: t('Kelola', 'Manage'),
    iconBox: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
    badgeCls: 'bg-violet-50 text-violet-700',
    borderCls: 'border-gray-200/80 hover:border-violet-300',
    ctaCls: 'text-violet-600',
  },
  {
    href: '/hr/employee/personnel-action/offboarding-auto-assign',
    icon: 'zap',
    title: t('Template & Auto Assign', 'Template & Auto Assign'),
    badge: 'Rules',
    desc: t('Atur template checklist offboarding dan aturan distribusi otomatis saat resign disetujui.', 'Configure offboarding checklist templates and auto-assign rules on approval.'),
    cta: t('Atur', 'Setup'),
    iconBox: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100',
    badgeCls: 'bg-amber-50 text-amber-700',
    borderCls: 'border-gray-200/80 hover:border-amber-300',
    ctaCls: 'text-amber-600',
  },
  {
    href: '/hr/employee/personnel-action/offboarding-notify',
    icon: 'bell',
    title: t('Departments to Notify', 'Departments to Notify'),
    badge: 'GA / IT / FIN',
    desc: t('Kirim notifikasi offboarding ke GA, IT, Remuneration, dan Finance (H-7 LWD).', 'Send offboarding notifications to GA, IT, Remuneration, and Finance (LWD -7d).'),
    cta: t('Kirim', 'Notify'),
    iconBox: 'bg-sky-50 text-sky-600 ring-1 ring-sky-100',
    badgeCls: 'bg-sky-50 text-sky-700',
    borderCls: 'border-gray-200/80 hover:border-sky-300',
    ctaCls: 'text-sky-600',
  },
]

const initialsOf = (name) =>
  (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?'

export default function PersonnelActionIndex() {
  const t = useT()
  const { pas } = usePersonnelActionStore()
  const { employees } = useEmployeeStore()

  const relevantPas = pas.filter((p) => ['Terminate', 'Extend Contract'].includes(p.action))
  const total = relevantPas.length
  const draft = relevantPas.filter((p) => p.status === 'Draft').length
  const pending = relevantPas.filter((p) => p.status === 'Submitted').length
  const applied = relevantPas.filter((p) => p.status === 'Applied').length

  const recentPas = [...relevantPas]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 10)

  return (
    <div className='min-h-screen bg-slate-50/70 w-full px-6 py-6 space-y-6'>
      {/* Hero Banner */}
      <div className='relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-7 text-white shadow-lg'>
        <div className='absolute -right-12 -top-12 w-56 h-56 rounded-full bg-indigo-500/15 blur-2xl pointer-events-none' />
        <div className='absolute right-24 -bottom-16 w-48 h-48 rounded-full bg-teal-400/10 blur-2xl pointer-events-none' />

        <div className='relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5'>
          <div>
            <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-white/10 text-indigo-200 border border-white/15 mb-2.5'>
              Employee Movement &amp; Lifecycle Hub
            </span>
            <h1 className='text-2xl sm:text-3xl font-bold tracking-tight'>Personnel Action</h1>
            <p className='text-sm text-slate-300 mt-1 max-w-2xl'>
              {t(
                'Kelola terminasi, pengunduran diri, perpanjangan kontrak PKWT, serta pemantauan exit clearance dan pengembalian aset dalam satu pusat kendali.',
                'Manage terminations, resignations, contract extensions (PKWT), exit clearance, and asset returns in one unified hub.'
              )}
            </p>
          </div>

          <div className='flex flex-wrap items-center gap-2.5 shrink-0'>
            <Link
              href='/hr/employee/personnel-action/terminate'
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-sm transition'
            >
              <Icon e='userMinus' size={15} />
              <span>{t('Proses Terminate', 'Process Terminate')}</span>
            </Link>
            <Link
              href='/hr/employee/personnel-action/extend-contract'
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold backdrop-blur-sm transition'
            >
              <Icon e='calendar' size={15} />
              <span>{t('Perpanjang Kontrak', 'Extend Contract')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Stat Row */}
      <div className='grid grid-cols-2 lg:grid-cols-4 gap-4'>
        {[
          { label: t('Total PA', 'Total PA'), val: total, tint: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100', bar: 'bg-indigo-500', icon: 'clipboardList' },
          { label: t('Draft', 'Drafts'), val: draft, tint: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200', bar: 'bg-slate-400', icon: 'fileText' },
          { label: t('Menunggu Persetujuan', 'Pending Approval'), val: pending, tint: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100', bar: 'bg-amber-500', icon: 'clock' },
          { label: t('Selesai (Applied)', 'Applied'), val: applied, tint: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100', bar: 'bg-emerald-500', icon: 'checkCircle' },
        ].map((s) => (
          <div
            key={s.label}
            className='relative overflow-hidden bg-white rounded-2xl shadow-sm border border-gray-200/70 px-5 py-4 flex items-center justify-between hover:shadow-md transition-shadow'
          >
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${s.bar}`} />
            <div className='pl-1.5'>
              <p className='text-xs font-medium text-gray-500'>{s.label}</p>
              <p className='text-2xl sm:text-3xl font-bold text-gray-900 mt-1'>{s.val}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${s.tint}`}>
              <Icon e={s.icon} size={20} />
            </div>
          </div>
        ))}
      </div>

      {/* Primary Action Cards */}
      <div>
        <div className='flex items-center justify-between mb-3'>
          <h2 className='text-sm font-bold text-gray-800 uppercase tracking-wider'>
            {t('Aksi Kepegawaian Utama', 'Primary Personnel Actions')}
          </h2>
        </div>
        <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
          {ACTIONS(t).map((a) => {
            const count = pas.filter((p) => p.action === a.key).length
            const draftCount = pas.filter((p) => p.action === a.key && p.status === 'Draft').length
            const submittedCount = pas.filter((p) => p.action === a.key && p.status === 'Submitted').length
            return (
              <Link
                key={a.key}
                href={`/hr/employee/personnel-action/${a.href}`}
                className={`relative overflow-hidden bg-white rounded-2xl border ${a.cardBorder} shadow-sm hover:shadow-md transition-all p-6 flex flex-col gap-4 group`}
              >
                <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${a.accentBar}`} />
                <div className='flex items-start justify-between'>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform ${a.iconBox}`}>
                    <Icon e={a.icon} size={22} />
                  </div>
                  <div className='flex items-center gap-1.5'>
                    {draftCount > 0 && (
                      <span className='text-xs font-semibold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full'>
                        {draftCount} draft
                      </span>
                    )}
                    {submittedCount > 0 && (
                      <span className='text-xs font-semibold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full'>
                        {submittedCount} pending
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full inline-block mb-2 ${PA_ACTION_COLOR[a.key]}`}>
                    {a.key}
                  </span>
                  <p className='text-xs text-gray-500 leading-relaxed'>{a.desc}</p>
                </div>
                <div className='flex items-center justify-between mt-auto pt-3 border-t border-gray-100'>
                  <p className='text-2xl font-bold text-gray-900'>
                    {count} <span className='text-xs font-medium text-gray-400 uppercase'>PA</span>
                  </p>
                  <span className={`text-xs font-semibold flex items-center gap-1 transition-colors ${a.ctaColor}`}>
                    {t('Kelola', 'Manage')} →
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>

      {/* Offboarding & Clearance Hub */}
      <div>
        <div className='flex items-center justify-between mb-3'>
          <h2 className='text-sm font-bold text-gray-800 uppercase tracking-wider'>
            {t('Portal Offboarding & Clearance', 'Offboarding & Clearance Portal')}
          </h2>
        </div>
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          {OFFBOARDING_SHORTCUTS(t).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-4 bg-white rounded-2xl border ${item.borderCls} shadow-sm hover:shadow-md transition-all p-5 group`}
            >
              <span className={`p-3 rounded-xl group-hover:scale-105 transition-transform flex items-center justify-center shrink-0 ${item.iconBox}`}>
                <Icon e={item.icon} size={22} />
              </span>
              <div className='flex-1 min-w-0'>
                <div className='flex items-center gap-2 flex-wrap'>
                  <p className='font-bold text-gray-900 text-sm'>{item.title}</p>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.badgeCls}`}>
                    {item.badge}
                  </span>
                </div>
                <p className='text-xs text-gray-500 mt-1 line-clamp-2'>{item.desc}</p>
              </div>
              <span className={`text-xs font-semibold whitespace-nowrap ${item.ctaCls}`}>
                {item.cta} →
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <div className='bg-white rounded-2xl border border-gray-200/70 shadow-sm overflow-hidden'>
        <div className='px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white'>
          <div>
            <p className='font-bold text-gray-900 text-base'>{t('Aktivitas Terbaru', 'Recent Activity')}</p>
            <p className='text-xs text-gray-400 mt-0.5'>
              {t('Riwayat 10 pengajuan Terminate & Extend Contract terakhir', 'Last 10 Terminate & Extend Contract records')}
            </p>
          </div>
          <span className='text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600'>
            {recentPas.length} {t('rekaman', 'records')}
          </span>
        </div>
        <div className='overflow-x-auto'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='bg-slate-50/80 border-b border-gray-100'>
                {['PA Number', t('Karyawan', 'Employee'), 'Action', 'Effective Date', 'Status', t('Dibuat', 'Created')].map((h) => (
                  <th key={h} className='text-left px-5 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wider'>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className='divide-y divide-gray-100'>
              {recentPas.length === 0 ? (
                <tr>
                  <td colSpan={6} className='text-center py-12 text-gray-400 text-sm'>
                    {t('Belum ada data Terminate atau Extend Contract', 'No Terminate or Extend Contract actions yet')}
                  </td>
                </tr>
              ) : (
                recentPas.map((pa) => {
                  const e = employees.find((x) => String(x.id) === String(pa.employeeId))
                  const act = ALL_ACTIONS(t).find((x) => x.key === pa.action)
                  return (
                    <tr key={pa.id} className='hover:bg-slate-50/70 transition-colors'>
                      <td className='px-5 py-3.5'>
                        <Link
                          href={`/hr/employee/personnel-action/${act?.href || ''}`}
                          className='font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg hover:bg-indigo-100 transition-colors'
                        >
                          {pa.paNumber}
                        </Link>
                      </td>
                      <td className='px-5 py-3.5'>
                        <div className='flex items-center gap-2.5'>
                          <div className='w-7 h-7 rounded-full bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0'>
                            {initialsOf(e?.name)}
                          </div>
                          <div>
                            <p className='font-semibold text-gray-800 text-sm leading-tight'>{e?.name || '—'}</p>
                            {e?.nik && <p className='text-[11px] text-gray-400 font-mono'>{e.nik}</p>}
                          </div>
                        </div>
                      </td>
                      <td className='px-5 py-3.5'>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${PA_ACTION_COLOR[pa.action] || 'bg-gray-100 text-gray-600'}`}>
                          {pa.action}
                        </span>
                      </td>
                      <td className='px-5 py-3.5 text-xs font-medium text-gray-600'>{pa.effectiveDate || '—'}</td>
                      <td className='px-5 py-3.5'>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${PA_STATUS_COLOR[pa.status] || ''}`}>
                          {pa.status}
                        </span>
                      </td>
                      <td className='px-5 py-3.5 text-xs text-gray-400'>{pa.createdAt}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
