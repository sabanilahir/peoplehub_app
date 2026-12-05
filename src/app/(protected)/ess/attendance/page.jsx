'use client'
import { useState, useMemo }    from 'react'
import { useAuthStore }       from '@/store/authStore'
import { useAttendanceStore } from '@/store/attendanceStore'
import { useT } from '@/store/languageStore'
import { PageHeader, StatCard, DataTable, Tr, Td, StatusBadge, EmptyState, FilterBar, FilterPill } from '@/components/ui'

const STATUS_TONE = {
  Present: 'success',
  Late:    'warning',
  Absent:  'danger',
  Leave:   'info',
}

const STAT_TONE = {
  Present: 'green',
  Late:    'orange',
  Absent:  'red',
  Leave:   'blue',
}

const STAT_ICON = {
  Present: '✅',
  Late:    '⏰',
  Absent:  '🚫',
  Leave:   '🏖️',
}

export default function AttendancePage() {
  const t = useT()
  const { currentUser } = useAuthStore()
  const { records }     = useAttendanceStore()
  const [period, setPeriod] = useState('14d')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const mineAll = useMemo(() =>
    records
      .filter(r => r.userId === currentUser?.id)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [records, currentUser?.id]
  )

  const mine = useMemo(() => {
    if (period === 'all') return mineAll
    const now = new Date()
    const toStr = (d) => d.toISOString().slice(0, 10)
    if (period === '14d') {
      const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 14)
      return mineAll.filter(r => r.date >= toStr(cutoff))
    }
    if (period === '30d') {
      const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 30)
      return mineAll.filter(r => r.date >= toStr(cutoff))
    }
    if (period === 'month') {
      const ym = toStr(now).slice(0, 7)
      return mineAll.filter(r => r.date.startsWith(ym))
    }
    if (period === 'custom') {
      return mineAll.filter(r => (!customStart || r.date >= customStart) && (!customEnd || r.date <= customEnd))
    }
    return mineAll
  }, [mineAll, period, customStart, customEnd])

  const summary = {
    Present: mine.filter(r => r.status === 'Present').length,
    Late:    mine.filter(r => r.status === 'Late').length,
    Absent:  mine.filter(r => r.status === 'Absent').length,
    Leave:   mine.filter(r => r.status === 'Leave').length,
  }

  const statusLabel = {
    Present: t('Hadir', 'Present'),
    Late:    t('Terlambat', 'Late'),
    Absent:  t('Absen', 'Absent'),
    Leave:   t('Cuti', 'Leave'),
  }

  return (
    <div>
      <PageHeader
        icon='🕒'
        title={t('My Attendance', 'My Attendance')}
        subtitle={t('Rekap kehadiran pribadi berdasarkan periode yang dipilih.', 'Your personal attendance summary by selected period.')}
      />

      {/* Period Filter */}
      <div className='bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6 flex flex-wrap items-center justify-between gap-3'>
        <FilterBar>
          {[
            { id: '14d', label: t('14 Hari', '14 Days') },
            { id: '30d', label: t('30 Hari', '30 Days') },
            { id: 'month', label: t('Bulan Ini', 'This Month') },
            { id: 'all', label: t('Semua', 'All') },
            { id: 'custom', label: t('Custom', 'Custom') },
          ].map(p => (
            <FilterPill key={p.id} active={period === p.id} onClick={() => setPeriod(p.id)}>
              {p.label}
            </FilterPill>
          ))}
        </FilterBar>
        {period === 'custom' && (
          <div className='flex items-center gap-2 text-xs'>
            <input type='date' value={customStart} onChange={e => setCustomStart(e.target.value)} className='px-2.5 py-1.5 border border-gray-200 rounded-lg' />
            <span className='text-gray-400'>—</span>
            <input type='date' value={customEnd} onChange={e => setCustomEnd(e.target.value)} className='px-2.5 py-1.5 border border-gray-200 rounded-lg' />
          </div>
        )}
      </div>

      {/* Summary */}
      <div className='grid grid-cols-2 md:grid-cols-4 gap-4 mb-6'>
        {Object.entries(summary).map(([status, count]) => (
          <StatCard
            key={status}
            label={statusLabel[status]}
            value={count}
            icon={STAT_ICON[status]}
            tone={STAT_TONE[status]}
          />
        ))}
      </div>

      {/* Table */}
      {mine.length ? (
        <DataTable
          columns={[
            { label: t('Tanggal', 'Date') },
            { label: t('Check In', 'Check In') },
            { label: t('Check Out', 'Check Out') },
            { label: 'Status' },
          ]}
        >
          {mine.map(r => (
            <Tr key={r.id}>
              <Td className='font-medium text-gray-800'>{r.date}</Td>
              <Td>{r.checkIn || '—'}</Td>
              <Td>{r.checkOut || '—'}</Td>
              <Td>
                <StatusBadge tone={STATUS_TONE[r.status]}>
                  {statusLabel[r.status] ?? r.status}
                </StatusBadge>
              </Td>
            </Tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState
          icon='📅'
          title={t('Belum ada data kehadiran.', 'No attendance records yet.')}
          description={t('Catatan kehadiran kamu akan muncul di sini.', 'Your attendance records will appear here.')}
        />
      )}
    </div>
  )
}
