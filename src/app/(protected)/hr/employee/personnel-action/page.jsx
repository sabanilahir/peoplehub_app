'use client'
import Icon from '@/components/ui/Icon'
import Link from 'next/link'
import { usePersonnelActionStore, PA_ACTION_COLOR, PA_STATUS_COLOR } from '@/store/personnelActionStore'
import { useEmployeeStore } from '@/store/employeeStore'
import { useT } from '@/store/languageStore'

const ALL_ACTIONS = (t) => [
  { key: 'Promote',                href: 'promote',                desc: t('Kenaikan posisi & grade karyawan', 'Position & grade promotion'),             color: 'border-red-200 hover:border-red-400' },
  { key: 'Transfer',               href: 'transfer',               desc: t('Mutasi antar departemen (satu perusahaan)', 'Transfer within company'),        color: 'border-blue-200 hover:border-blue-400' },
  { key: 'Demote',                 href: 'demote',                 desc: t('Penurunan posisi atau grade karyawan', 'Position or grade demotion'),          color: 'border-orange-200 hover:border-orange-400' },
  { key: 'Transfer Across Company',href: 'transfer-across-company',desc: t('Mutasi lintas perusahaan dalam group', 'Transfer across group companies'),     color: 'border-indigo-200 hover:border-indigo-400' },
  { key: 'Terminate',              href: 'terminate',              desc: t('Pemutusan hubungan kerja & pengunduran diri (Resign)', 'Employment termination & Resignation'), color: 'border-red-200 hover:border-red-400' },
  { key: 'Rehire',                 href: 'rehire',                 desc: t('Rekrutmen kembali mantan karyawan', 'Re-hire former employee'),                color: 'border-green-200 hover:border-green-400' },
  { key: 'Change Employment Type', href: 'change-employment-type', desc: t('Ubah jenis kepegawaian (kontrak ↔ tetap)', 'Change employment type'),          color: 'border-cyan-200 hover:border-cyan-400' },
  { key: 'Extend Contract',        href: 'extend-contract',        desc: t('Perpanjangan masa berlaku kontrak kerja (PKWT)', 'Extend employment contract period'), color: 'border-teal-200 hover:border-teal-400' },
]

// Ditampilkan di dashboard Personnel Action: Hanya Terminate dan Extend Contract sesuai kebutuhan operasional
const ACTIONS = (t) => [
  { key: 'Terminate',              href: 'terminate',              desc: t('Pemutusan hubungan kerja & pengunduran diri (Resign)', 'Employment termination & Resignation'), color: 'border-red-200 hover:border-red-400' },
  { key: 'Extend Contract',        href: 'extend-contract',        desc: t('Perpanjangan masa berlaku kontrak kerja (PKWT)', 'Extend employment contract period'), color: 'border-teal-200 hover:border-teal-400' },
]

export default function PersonnelActionIndex() {
  const t = useT()
  const { pas }      = usePersonnelActionStore()
  const { employees } = useEmployeeStore()

  // Hanya perhitungkan dan tampilkan aksi Terminate dan Extend Contract
  const relevantPas = pas.filter(p => ['Terminate', 'Extend Contract'].includes(p.action))
  const total   = relevantPas.length
  const draft   = relevantPas.filter(p => p.status === 'Draft').length
  const pending = relevantPas.filter(p => p.status === 'Submitted').length
  const applied = relevantPas.filter(p => p.status === 'Applied').length

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='max-w-6xl mx-auto px-6 py-8 space-y-6'>
        {/* Header */}
        <div>
          <h1 className='text-2xl font-bold text-gray-900'>Personnel Action</h1>
          <p className='text-gray-500 mt-1'>
            Employee Movement — {t('pilih jenis aksi yang ingin diproses (Terminate / Extend Contract)', 'select action type to process (Terminate / Extend Contract)')}
          </p>
        </div>

        {/* Stat Row */}
        <div className='grid grid-cols-2 sm:grid-cols-4 gap-4'>
          {[
            { label: t('Total PA', 'Total PA'), val: total, tint: 'bg-gray-100 text-gray-600', icon: 'clipboardList' },
            { label: t('Draft', 'Drafts'), val: draft, tint: 'bg-gray-100 text-gray-500', icon: 'fileText' },
            { label: t('Menunggu Persetujuan', 'Pending Approval'), val: pending, tint: 'bg-amber-50 text-amber-600', icon: 'clock' },
            { label: t('Selesai (Applied)', 'Applied'), val: applied, tint: 'bg-green-50 text-green-600', icon: 'checkCircle' },
          ].map(s => (
            <div key={s.label} className='bg-white rounded-2xl shadow-sm border border-gray-100 px-6 py-5 flex items-center justify-between'>
              <div>
                <p className='text-sm text-gray-500'>{s.label}</p>
                <p className='text-3xl font-bold text-gray-900 mt-1'>{s.val}</p>
              </div>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${s.tint}`}>
                <Icon e={s.icon} size={20} />
              </div>
            </div>
          ))}
        </div>

        {/* Action cards: Terminate & Extend Contract */}
        <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
          {ACTIONS(t).map(a => {
            const count = pas.filter(p => p.action === a.key).length
            const draftCount = pas.filter(p => p.action === a.key && p.status === 'Draft').length
            const submittedCount = pas.filter(p => p.action === a.key && p.status === 'Submitted').length
            return (
              <Link key={a.key} href={`/hr/employee/personnel-action/${a.href}`}
                className='bg-white rounded-2xl border border-gray-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all p-6 flex flex-col gap-4 group'>
                <div className='flex items-start justify-between'>
                  <div className='w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform'>
                    <Icon e={a.key === 'Terminate' ? 'userMinus' : 'calendar'} size={22} />
                  </div>
                  <div className='flex items-center gap-1.5'>
                    {draftCount > 0 && <span className='text-xs font-semibold bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded-full'>{draftCount} draft</span>}
                    {submittedCount > 0 && <span className='text-xs font-semibold bg-amber-100 text-amber-700 px-2.5 py-0.5 rounded-full'>{submittedCount} pending</span>}
                  </div>
                </div>
                <div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full inline-block mb-2 ${PA_ACTION_COLOR[a.key]}`}>{a.key}</span>
                  <p className='text-xs text-gray-500 leading-relaxed'>{a.desc}</p>
                </div>
                <div className='flex items-center justify-between mt-auto pt-3 border-t border-gray-100'>
                  <p className='text-2xl font-bold text-gray-900'>{count} <span className='text-sm font-normal text-gray-400'>PA</span></p>
                  <span className='text-xs font-semibold text-gray-500 group-hover:text-emerald-600 flex items-center gap-1 transition-colors'>
                    {t('Kelola', 'Manage')} →
                  </span>
                </div>
              </Link>
            )
          })}
        </div>

        {/* Offboarding quick shortcuts */}
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          <Link href='/hr/employee/personnel-action/offboarding-overview?tab=monitor'
            className='flex items-center gap-4 bg-white rounded-2xl border border-gray-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all p-5 group'>
            <span className='p-3 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-105 transition-transform flex items-center justify-center'>
              <Icon e='userMinus' size={22} />
            </span>
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-2'>
                <p className='font-bold text-gray-900 text-sm'>{t('Offboarding Monitor & Exit Clearance', 'Offboarding Monitor & Exit Clearance')}</p>
                <span className='text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded'>HR / GA</span>
              </div>
              <p className='text-xs text-gray-500 mt-1 line-clamp-2'>{t('Pantau progres clearance karyawan keluar, pengembalian aset, dan terbitkan Paklaring / Surat Pengalaman Kerja.', 'Monitor employee exit clearance, asset returns, and issue experience certificates.')}</p>
            </div>
            <span className='text-emerald-600 text-xs font-semibold whitespace-nowrap'>{t('Pantau', 'Monitor')} →</span>
          </Link>

          <Link href='/hr/employee/personnel-action/offboarding-checklist'
            className='flex items-center gap-4 bg-white rounded-2xl border border-gray-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all p-5 group'>
            <span className='p-3 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-105 transition-transform flex items-center justify-center'>
              <Icon e='clipboardList' size={22} />
            </span>
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-2'>
                <p className='font-bold text-gray-900 text-sm'>{t('Master Offboarding Checklist', 'Master Offboarding Checklist')}</p>
                <span className='text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded'>Config</span>
              </div>
              <p className='text-xs text-gray-500 mt-1 line-clamp-2'>{t('Kelola daftar butir checklist serah terima departemen HR, IT, GA, dan Finance.', 'Manage checklist items for HR, IT, GA, and Finance departments.')}</p>
            </div>
            <span className='text-emerald-600 text-xs font-semibold whitespace-nowrap'>{t('Kelola', 'Manage')} →</span>
          </Link>

          <Link href='/hr/employee/personnel-action/offboarding-auto-assign'
            className='flex items-center gap-4 bg-white rounded-2xl border border-gray-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all p-5 group'>
            <span className='p-3 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-105 transition-transform flex items-center justify-center'>
              <Icon e='zap' size={22} />
            </span>
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-2'>
                <p className='font-bold text-gray-900 text-sm'>{t('Template & Auto Assign', 'Template & Auto Assign')}</p>
                <span className='text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded'>Rules</span>
              </div>
              <p className='text-xs text-gray-500 mt-1 line-clamp-2'>{t('Atur template checklist offboarding dan aturan distribusi otomatis saat resign disetujui.', 'Configure offboarding checklist templates and auto-assign rules on approval.')}</p>
            </div>
            <span className='text-emerald-600 text-xs font-semibold whitespace-nowrap'>{t('Atur', 'Setup')} →</span>
          </Link>

          <Link href='/hr/employee/personnel-action/offboarding-notify'
            className='flex items-center gap-4 bg-white rounded-2xl border border-gray-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all p-5 group'>
            <span className='p-3 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-105 transition-transform flex items-center justify-center'>
              <Icon e='bell' size={22} />
            </span>
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-2'>
                <p className='font-bold text-gray-900 text-sm'>{t('Departments to Notify', 'Departments to Notify')}</p>
                <span className='text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded'>GA / IT / FIN</span>
              </div>
              <p className='text-xs text-gray-500 mt-1 line-clamp-2'>{t('Kirim notifikasi offboarding ke GA, IT, Remuneration, dan Finance (H-7 LWD).', 'Send offboarding notifications to GA, IT, Remuneration, and Finance (LWD -7d).')}</p>
            </div>
            <span className='text-emerald-600 text-xs font-semibold whitespace-nowrap'>{t('Kirim', 'Notify')} →</span>
          </Link>
        </div>

        {/* Recent activity */}
        <div className='bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden'>
          <div className='px-5 py-4 border-b border-gray-50 flex items-center justify-between'>
            <p className='font-bold text-gray-900'>{t('Aktivitas Terbaru', 'Recent Activity')}</p>
            <p className='text-xs text-gray-400'>{t('10 PA terakhir', 'Last 10 PA')}</p>
          </div>
          <div className='overflow-x-auto'>
            <table className='w-full text-sm'>
              <thead>
                <tr className='bg-gray-50 border-b border-gray-100'>
                  {['PA Number', t('Karyawan','Employee'), 'Action', 'Effective Date', 'Status', t('Dibuat','Created')].map(h => (
                    <th key={h} className='text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide'>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className='divide-y divide-gray-50'>
                {relevantPas.length === 0 ? (
                  <tr><td colSpan={6} className='text-center py-10 text-gray-400 text-sm'>{t('Belum ada data Terminate atau Extend Contract', 'No Terminate or Extend Contract actions yet')}</td></tr>
                ) : [...relevantPas].sort((a,b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 10).map(pa => {
                  const e = employees.find(x => String(x.id) === String(pa.employeeId))
                  const act = ALL_ACTIONS(t).find(x => x.key === pa.action)
                  return (
                    <tr key={pa.id} className='hover:bg-gray-50/50'>
                      <td className='px-4 py-3'>
                        <Link href={`/hr/employee/personnel-action/${act?.href || ''}`}
                          className='font-mono text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded hover:bg-emerald-100 transition-colors'>
                          {pa.paNumber}
                        </Link>
                      </td>
                      <td className='px-4 py-3'>
                        <span className='font-medium text-gray-800'>{e?.name || '—'}</span>
                      </td>
                      <td className='px-4 py-3'>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${PA_ACTION_COLOR[pa.action] || 'bg-gray-100 text-gray-600'}`}>
                          {pa.action}
                        </span>
                      </td>
                      <td className='px-4 py-3 text-xs text-gray-600'>{pa.effectiveDate || '—'}</td>
                      <td className='px-4 py-3'>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${PA_STATUS_COLOR[pa.status] || ''}`}>{pa.status}</span>
                      </td>
                      <td className='px-4 py-3 text-xs text-gray-400'>{pa.createdAt}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
