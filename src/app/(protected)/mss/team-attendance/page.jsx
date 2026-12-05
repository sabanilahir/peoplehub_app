'use client'
import { useState }           from 'react'
import { useAttendanceStore }  from '@/store/attendanceStore'
import { useEmployeeStore }    from '@/store/employeeStore'
import { useT } from '@/store/languageStore'
import { PageHeader, StatCard, SectionCard, DataTable, Tr, Td, FilterBar, FilterPill, StatusBadge, EmptyState } from '@/components/ui'

const STATUS_STYLE = {
  Present: 'bg-green-100 text-green-700',
  Late:    'bg-yellow-100 text-yellow-700',
  Absent:  'bg-red-100 text-red-700',
  Leave:   'bg-blue-100 text-blue-700',
}

const STATUS_TONE = {
  Present: 'success',
  Late:    'warning',
  Absent:  'danger',
  Leave:   'info',
}

export default function TeamAttendancePage() {
  const t = useT()
  const { records }   = useAttendanceStore()
  const { employees } = useEmployeeStore()

  const dates = [...new Set(records.map(r => r.date))].sort((a,b) => b.localeCompare(a))
  const [selDate, setSelDate] = useState(dates[0] || '')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const dayRecords = records.filter(r => r.date === selDate)
  const activeEmps = employees.filter(e => e.status === 'Active')
  const filteredEmps = activeEmps.filter(emp => {
    const q = searchQuery.trim().toLowerCase()
    if (q && !emp.name?.toLowerCase().includes(q) && !emp.nik?.toLowerCase().includes(q)) return false
    if (statusFilter !== 'ALL') {
      const rec = dayRecords.find(r => r.userId === emp.id)
      if (!rec || rec.status !== statusFilter) return false
    }
    return true
  })

  const summary = (status) => dayRecords.filter(r => r.status === status).length

  const TONES = { Present: 'green', Late: 'orange', Absent: 'red', Leave: 'blue' }

  return (
    <div>
      <PageHeader
        icon='👥'
        title='Team Attendance'
        subtitle={t('Monitor kehadiran tim per hari.', 'Monitor your team attendance by day.')}
      />

      {/* Date picker */}
      <SectionCard
        title={t('Pilih Tanggal', 'Select Date')}
        icon='🗓️'
        className='mb-6'
      >
        {dates.length ? (
          <FilterBar>
            {dates.map(d => (
              <FilterPill key={d} active={selDate === d} onClick={() => setSelDate(d)}>
                {d}
              </FilterPill>
            ))}
          </FilterBar>
        ) : (
          <p className='text-xs text-gray-400'>{t('Belum ada data.', 'No data available.')}</p>
        )}
      </SectionCard>

      {/* Summary */}
      <div className='grid grid-cols-2 md:grid-cols-4 gap-4 mb-6'>
        {['Present','Late','Absent','Leave'].map(s => (
          <StatCard key={s} label={s} value={summary(s)} tone={TONES[s]} />
        ))}
      </div>

      {/* Table */}
      <SectionCard
        title={`${t('Detail Kehadiran', 'Attendance Detail')} — ${selDate || '—'}`}
        icon='👥'
        bodyClass='p-0'
      >
        <div className='p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-gray-50/50'>
          <input
            type='text'
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t('Cari nama atau NIK karyawan...', 'Search employee name or NIK...')}
            className='w-full sm:w-64 px-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500'
          />
          <FilterBar>
            {['ALL', 'Present', 'Late', 'Absent', 'Leave'].map(st => (
              <FilterPill key={st} active={statusFilter === st} onClick={() => setStatusFilter(st)}>
                {st === 'ALL' ? t('Semua', 'All') : st}
              </FilterPill>
            ))}
          </FilterBar>
        </div>
        <DataTable
          columns={[
            { label: t('Nama', 'Name') },
            { label: t('Check In', 'Check In') },
            { label: t('Check Out', 'Check Out') },
            { label: 'Status' },
          ]}
          className='ring-0 shadow-none rounded-none'
        >
          {filteredEmps.length ? filteredEmps.map(emp => {
            const rec = dayRecords.find(r => r.userId === emp.id)
            return (
              <Tr key={emp.id}>
                <Td className='font-medium text-gray-800'>{emp.name}</Td>
                <Td className='text-gray-600'>{rec?.checkIn  || '—'}</Td>
                <Td className='text-gray-600'>{rec?.checkOut || '—'}</Td>
                <Td>
                  {rec ? (
                    <StatusBadge tone={STATUS_TONE[rec.status]}>{rec.status}</StatusBadge>
                  ) : (
                    <span className='text-xs text-gray-400'>{t('Tidak ada data', 'No data')}</span>
                  )}
                </Td>
              </Tr>
            )
          }) : (
            <tr>
              <td colSpan={4} className='px-4 py-10'>
                <EmptyState icon='👥' title={t('Tidak ada karyawan aktif.', 'No active employees.')} />
              </td>
            </tr>
          )}
        </DataTable>
      </SectionCard>
    </div>
  )
}
