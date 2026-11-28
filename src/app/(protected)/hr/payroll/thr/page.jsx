'use client'
import { useState, useEffect, useMemo } from 'react'
import * as XLSX from 'xlsx'
import Icon from '@/components/ui/Icon'

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID')

function daysBetween(joinStr, idulStr) {
  if (!joinStr || !idulStr) return 0
  const a = new Date(joinStr)
  const b = new Date(idulStr)
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0
  return Math.max(0, Math.round((b - a) / 86400000))
}

function recalcRow(row, idulFitriDate) {
  const dailyBasis = daysBetween(row.joinDate, idulFitriDate)
  const calcType = dailyBasis >= 365 ? 'Full' : 'Prorate'
  const totalFullThr = Number(row.totalFullThr) || 0
  const thrAmount = calcType === 'Full' ? totalFullThr : Math.round((totalFullThr * dailyBasis) / 365)
  return { ...row, idulFitriDate, dailyBasis, calcType, thrAmount }
}

export default function ThrCalculatorPage() {
  const [reports, setReports] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showNewModal, setShowNewModal] = useState(false)
  const [newForm, setNewForm] = useState({
    year: new Date().getFullYear(),
    title: `THR ${new Date().getFullYear()}`,
    idulFitriDate: `${new Date().getFullYear()}-03-20`,
    autoPopulate: true,
  })
  const [search, setSearch] = useState('')
  const [filterDiv, setFilterDiv] = useState('ALL')
  const [filterType, setFilterType] = useState('ALL')
  const [filterRel, setFilterRel] = useState('ALL')
  const [msg, setMsg] = useState(null)

  const flash = (text, kind = 'success') => {
    setMsg({ text, kind })
    setTimeout(() => setMsg(null), 3200)
  }

  const loadReports = async (selectId = null) => {
    setLoading(true)
    try {
      const res = await fetch('/api/payroll/thr', { cache: 'no-store' })
      if (res.ok) {
        const rows = await res.json()
        setReports(Array.isArray(rows) ? rows : [])
        const target = selectId
          ? rows.find(r => r.id === selectId)
          : (rows.find(r => r.id === selectedId) || rows[0])
        if (target) {
          setSelectedId(target.id)
          setDraft(structuredClone(target))
        } else {
          setSelectedId(null)
          setDraft(null)
        }
      }
    } catch (e) {
      flash('Gagal memuat data THR dari database.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectReport = (r) => {
    setSelectedId(r.id)
    setDraft(structuredClone(r))
  }

  const handleCreate = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/payroll/thr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newForm),
      })
      if (!res.ok) throw new Error('Gagal membuat periode THR')
      const created = await res.json()
      setShowNewModal(false)
      await loadReports(created.id)
      flash(`Periode ${created.title} berhasil dibuat (${(created.entries || []).length} karyawan).`)
    } catch (e) {
      flash(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const updateIdulFitriDate = (newDate) => {
    if (!draft) return
    setDraft(d => ({
      ...d,
      idulFitriDate: newDate,
      entries: (d.entries || []).map(row => recalcRow(row, newDate)),
    }))
  }

  const updateRow = (idx, patch) => {
    if (!draft) return
    setDraft(d => ({
      ...d,
      entries: (d.entries || []).map((row, i) => (i === idx ? recalcRow({ ...row, ...patch }, d.idulFitriDate) : row)),
    }))
  }

  const addEmptyRow = () => {
    if (!draft) return
    setDraft(d => ({
      ...d,
      entries: [
        ...(d.entries || []),
        recalcRow({
          employeeId: null,
          name: '',
          divisi: '',
          joinDate: '',
          totalFullThr: 0,
          release: true,
          bankName: 'BCA',
          bankAccNo: '',
          bankAccName: '',
        }, d.idulFitriDate),
      ],
    }))
  }

  const removeRow = (idx) => {
    if (!draft) return
    setDraft(d => ({
      ...d,
      entries: (d.entries || []).filter((_, i) => i !== idx),
    }))
  }

  const saveDraft = async (nextStatus = null) => {
    if (!draft) return
    setSaving(true)
    try {
      const payload = {
        ...draft,
        status: nextStatus || draft.status,
      }
      const res = await fetch('/api/payroll/thr', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Gagal menyimpan data THR')
      const updated = await res.json()
      await loadReports(updated.id)
      flash(nextStatus === 'Finalized' ? 'Perhitungan THR difinalisasi & tersimpan.' : 'Perubahan THR tersimpan ke database.')
    } catch (e) {
      flash(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const deleteReport = async (id) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/payroll/thr?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Gagal menghapus periode THR')
      await loadReports()
      flash('Periode THR dihapus.')
    } catch (e) {
      flash(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const exportExcel = () => {
    if (!draft) return
    const rows = (draft.entries || []).map((e, i) => ({
      No: i + 1,
      Name: e.name,
      Divisi: e.divisi,
      'Join Date': e.joinDate,
      'Idul Fitri Date': e.idulFitriDate || draft.idulFitriDate,
      'Full / Prorate': e.calcType,
      'Daily Basis': e.dailyBasis,
      'Total full for THR': Number(e.totalFullThr) || 0,
      'Total for THR based on monthly calculation': Number(e.thrAmount) || 0,
      Release: e.release ? 'YES' : 'NO',
      'Bank Acc Information': e.bankName || '',
      'Acc No.': e.bankAccNo || '',
      'Name in Bank': e.bankAccName || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [
      { wch: 5 }, { wch: 24 }, { wch: 18 }, { wch: 13 }, { wch: 15 },
      { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 24 }, { wch: 10 },
      { wch: 18 }, { wch: 16 }, { wch: 22 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, draft.title || 'THR')
    XLSX.writeFile(wb, `${(draft.title || 'THR').replace(/\s+/g, '_')}.xlsx`)
    flash('File Excel THR berhasil diunduh.')
  }

  const divisions = useMemo(() => {
    const s = new Set((draft?.entries || []).map(e => e.divisi).filter(Boolean))
    return ['ALL', ...Array.from(s).sort()]
  }, [draft])

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (draft?.entries || []).map((e, idx) => ({ ...e, _idx: idx })).filter(e => {
      if (q && !e.name.toLowerCase().includes(q) && !e.divisi.toLowerCase().includes(q)) return false
      if (filterDiv !== 'ALL' && e.divisi !== filterDiv) return false
      if (filterType !== 'ALL' && e.calcType !== filterType) return false
      if (filterRel === 'YES' && !e.release) return false
      if (filterRel === 'NO' && e.release) return false
      return true
    })
  }, [draft, search, filterDiv, filterType, filterRel])

  const stats = useMemo(() => {
    const list = draft?.entries || []
    const fullCount = list.filter(e => e.calcType === 'Full').length
    const prorateCount = list.length - fullCount
    const totalThr = list.reduce((s, e) => s + (Number(e.thrAmount) || 0), 0)
    const totalRelease = list.reduce((s, e) => s + (e.release ? (Number(e.thrAmount) || 0) : 0), 0)
    return { total: list.length, fullCount, prorateCount, totalThr, totalRelease }
  }, [draft])

  const isLocked = draft?.status === 'Finalized'

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='w-full px-6 py-6 space-y-6'>
        {/* Header */}
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <h1 className='text-2xl font-bold text-gray-900'>Penghitungan THR</h1>
            <p className='text-gray-500 mt-1 text-sm'>
              Kalkulasi Tunjangan Hari Raya otomatis (Full &ge; 365 hari, Prorate = Daily Basis / 365) langsung tersimpan ke PostgreSQL.
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            {draft && (
              <button onClick={exportExcel}
                className='px-3.5 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold shadow-2xs transition'>
                📥 Ekspor Excel (.xlsx)
              </button>
            )}
            <button onClick={() => setShowNewModal(true)}
              className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition'>
              + Buat Periode THR
            </button>
          </div>
        </div>

        {/* Period Selector Tabs */}
        {reports.length > 0 && (
          <div className='flex flex-wrap items-center gap-2'>
            {reports.map(r => (
              <button key={r.id} onClick={() => handleSelectReport(r)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
                  selectedId === r.id
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}>
                <span>{r.title}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  selectedId === r.id
                    ? 'bg-white/20 text-white'
                    : r.status === 'Finalized' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'
                }`}>{r.status}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className='bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-400'>
            Memuat data THR dari PostgreSQL...
          </div>
        ) : !draft ? (
          <div className='bg-white rounded-2xl border border-gray-100 p-12 text-center space-y-3'>
            <p className='text-sm text-gray-500'>Belum ada data perhitungan THR.</p>
            <button onClick={() => setShowNewModal(true)}
              className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold'>
              + Buat Periode THR Pertama
            </button>
          </div>
        ) : (
          <>
            {/* Stat Cards */}
            <div className='grid grid-cols-2 lg:grid-cols-4 gap-4'>
              {[
                { label: 'Total Karyawan', val: stats.total, sub: `${stats.fullCount} Full · ${stats.prorateCount} Prorate`, tint: 'bg-gray-100 text-gray-600', icon: 'users' },
                { label: 'Tanggal Idul Fitri', val: draft.idulFitriDate, sub: `Periode ${draft.title}`, tint: 'bg-blue-50 text-blue-600', icon: 'calendar' },
                { label: 'Total THR Dihitung', val: rp(stats.totalThr), sub: 'Semua baris', tint: 'bg-emerald-50 text-emerald-600', icon: 'coins' },
                { label: 'Total Siap Release (YES)', val: rp(stats.totalRelease), sub: 'Status Release = YES', tint: 'bg-amber-50 text-amber-600', icon: 'checkCircle' },
              ].map(s => (
                <div key={s.label} className='bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-4 flex items-center justify-between'>
                  <div className='min-w-0'>
                    <p className='text-xs text-gray-500 truncate'>{s.label}</p>
                    <p className='text-lg font-bold text-gray-900 mt-1 truncate'>{s.val}</p>
                    <p className='text-[11px] text-gray-400 mt-0.5 truncate'>{s.sub}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.tint}`}>
                    <Icon e={s.icon} size={18} />
                  </div>
                </div>
              ))}
            </div>

            {/* Controls & Filters */}
            <div className='bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3'>
              <div className='flex flex-wrap items-center gap-2.5'>
                <input type='text' value={search} onChange={e => setSearch(e.target.value)}
                  placeholder='Cari nama / divisi...'
                  className='px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-emerald-500 w-48' />
                <select value={filterDiv} onChange={e => setFilterDiv(e.target.value)}
                  className='px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white outline-none'>
                  {divisions.map(d => <option key={d} value={d}>{d === 'ALL' ? 'Semua Divisi' : d}</option>)}
                </select>
                <select value={filterType} onChange={e => setFilterType(e.target.value)}
                  className='px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white outline-none'>
                  <option value='ALL'>Semua Tipe (Full / Prorate)</option>
                  <option value='Full'>Full</option>
                  <option value='Prorate'>Prorate</option>
                </select>
                <select value={filterRel} onChange={e => setFilterRel(e.target.value)}
                  className='px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white outline-none'>
                  <option value='ALL'>Semua Release</option>
                  <option value='YES'>Release: YES</option>
                  <option value='NO'>Release: NO</option>
                </select>
                <div className='flex items-center gap-1.5 pl-2 border-l border-gray-200'>
                  <span className='text-xs text-gray-500 font-semibold'>Idul Fitri:</span>
                  <input type='date' disabled={isLocked} value={draft.idulFitriDate}
                    onChange={e => updateIdulFitriDate(e.target.value)}
                    className='px-2.5 py-1 border border-gray-200 rounded-lg text-xs bg-white disabled:bg-gray-100' />
                </div>
              </div>

              <div className='flex flex-wrap items-center gap-2'>
                {!isLocked && (
                  <>
                    <button onClick={addEmptyRow}
                      className='px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold'>
                      + Tambah Baris
                    </button>
                    <button disabled={saving} onClick={() => saveDraft()}
                      className='px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold'>
                      {saving ? 'Menyimpan...' : 'Simpan Draft'}
                    </button>
                    <button disabled={saving} onClick={() => saveDraft('Finalized')}
                      className='px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold'>
                      Finalisasi
                    </button>
                  </>
                )}
                {isLocked && (
                  <button disabled={saving} onClick={() => saveDraft('Draft')}
                    className='px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold'>
                    Buka Kunci (Draft)
                  </button>
                )}
                <button disabled={saving} onClick={() => deleteReport(draft.id)}
                  className='px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold'>
                  Hapus
                </button>
              </div>
            </div>

            {/* Excel-style THR Table */}
            <div className='bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden'>
              <div className='overflow-x-auto'>
                <table className='w-full text-xs min-w-[1200px]'>
                  <thead>
                    <tr className='bg-sky-200/70 border-b border-sky-300 text-gray-900'>
                      <th rowSpan={2} className='px-2.5 py-2 text-center border-r border-sky-300'>No</th>
                      <th rowSpan={2} className='px-3 py-2 text-left border-r border-sky-300'>Name</th>
                      <th rowSpan={2} className='px-3 py-2 text-left border-r border-sky-300'>Divisi</th>
                      <th rowSpan={2} className='px-2.5 py-2 text-left border-r border-sky-300'>Join Date</th>
                      <th rowSpan={2} className='px-2.5 py-2 text-left border-r border-sky-300'>Idul Fitri Date</th>
                      <th colSpan={2} className='px-2.5 py-1.5 text-center border-b border-r border-sky-300'>Prorate Calculation</th>
                      <th rowSpan={2} className='px-3 py-2 text-right border-r border-sky-300'>Total full for THR</th>
                      <th rowSpan={2} className='px-3 py-2 text-right border-r border-sky-300'>Total for THR (Monthly Calc)</th>
                      <th rowSpan={2} className='px-2.5 py-2 text-center border-r border-sky-300'>Release</th>
                      <th colSpan={3} className='px-2.5 py-1.5 text-center border-b border-sky-300'>Bank Acc Information</th>
                      {!isLocked && <th rowSpan={2} className='w-8'></th>}
                    </tr>
                    <tr className='bg-sky-100 border-b border-sky-300 text-gray-800'>
                      <th className='px-2.5 py-1.5 text-center border-r border-sky-300'>Full / Prorate</th>
                      <th className='px-2.5 py-1.5 text-center border-r border-sky-300'>Daily Basis</th>
                      <th className='px-2.5 py-1.5 text-left border-r border-sky-300'>Bank</th>
                      <th className='px-2.5 py-1.5 text-left border-r border-sky-300'>Acc No.</th>
                      <th className='px-2.5 py-1.5 text-left'>Name in Bank</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-gray-200'>
                    {filteredEntries.length === 0 ? (
                      <tr><td colSpan={14} className='py-10 text-center text-gray-400'>Tidak ada data yang cocok dengan filter.</td></tr>
                    ) : filteredEntries.map((row, displayIdx) => {
                      const isFull = row.calcType === 'Full'
                      return (
                        <tr key={row._idx} className={isFull ? 'bg-emerald-50/70' : 'bg-amber-50/80'}>
                          <td className='px-2.5 py-2 text-center text-gray-600 font-medium'>{displayIdx + 1}</td>
                          <td className='px-2 py-1.5'>
                            <input type='text' disabled={isLocked} value={row.name}
                              onChange={e => updateRow(row._idx, { name: e.target.value })}
                              className='w-full px-2 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white font-semibold text-gray-900 outline-none' />
                          </td>
                          <td className='px-2 py-1.5'>
                            <input type='text' disabled={isLocked} value={row.divisi}
                              onChange={e => updateRow(row._idx, { divisi: e.target.value })}
                              className='w-full px-2 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white text-gray-700 outline-none' />
                          </td>
                          <td className='px-2 py-1.5'>
                            <input type='date' disabled={isLocked} value={row.joinDate}
                              onChange={e => updateRow(row._idx, { joinDate: e.target.value })}
                              className='px-1.5 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white text-gray-700 outline-none' />
                          </td>
                          <td className='px-2.5 py-2 text-gray-700 whitespace-nowrap'>{row.idulFitriDate || draft.idulFitriDate}</td>
                          <td className='px-2.5 py-2 text-center'>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isFull ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200/80 text-amber-900'}`}>
                              {row.calcType}
                            </span>
                          </td>
                          <td className='px-2.5 py-2 text-center font-mono font-semibold text-gray-800'>{row.dailyBasis}</td>
                          <td className='px-2 py-1.5'>
                            <input type='number' min={0} disabled={isLocked} value={row.totalFullThr}
                              onChange={e => updateRow(row._idx, { totalFullThr: e.target.value })}
                              className='w-28 text-right px-2 py-1 rounded border border-gray-200/80 bg-white/80 focus:border-emerald-500 font-semibold text-gray-900 outline-none' />
                          </td>
                          <td className='px-3 py-2 text-right font-bold text-gray-900 whitespace-nowrap'>
                            {rp(row.thrAmount)}
                          </td>
                          <td className='px-2.5 py-2 text-center'>
                            <button type='button' disabled={isLocked}
                              onClick={() => updateRow(row._idx, { release: !row.release })}
                              className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition ${
                                row.release ? 'bg-emerald-600 text-white' : 'bg-gray-200 text-gray-600'
                              }`}>
                              {row.release ? 'YES' : 'NO'}
                            </button>
                          </td>
                          <td className='px-2 py-1.5'>
                            <input type='text' disabled={isLocked} value={row.bankName} placeholder='BCA'
                              onChange={e => updateRow(row._idx, { bankName: e.target.value })}
                              className='w-20 px-2 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white outline-none' />
                          </td>
                          <td className='px-2 py-1.5'>
                            <input type='text' disabled={isLocked} value={row.bankAccNo} placeholder='No. Rek'
                              onChange={e => updateRow(row._idx, { bankAccNo: e.target.value })}
                              className='w-28 px-2 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white font-mono outline-none' />
                          </td>
                          <td className='px-2 py-1.5'>
                            <input type='text' disabled={isLocked} value={row.bankAccName} placeholder='Nama di Bank'
                              onChange={e => updateRow(row._idx, { bankAccName: e.target.value })}
                              className='w-32 px-2 py-1 rounded border border-transparent hover:border-gray-300 focus:border-emerald-500 bg-transparent focus:bg-white outline-none' />
                          </td>
                          {!isLocked && (
                            <td className='px-2 py-1.5 text-center'>
                              <button type='button' onClick={() => removeRow(row._idx)} className='text-red-500 hover:text-red-700 font-bold'>×</button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal Buat Periode THR */}
      {showNewModal && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm'>
          <div className='bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4'>
            <div className='flex items-center justify-between border-b border-gray-100 pb-3'>
              <h2 className='text-base font-bold text-gray-900'>Buat Periode Penghitungan THR</h2>
              <button onClick={() => setShowNewModal(false)} className='text-gray-400 hover:text-gray-700'>✕</button>
            </div>
            <div className='space-y-3 text-xs'>
              <div>
                <label className='block font-semibold text-gray-700 mb-1'>Tahun</label>
                <input type='number' value={newForm.year}
                  onChange={e => setNewForm(f => ({ ...f, year: e.target.value, title: `THR ${e.target.value}` }))}
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg outline-none focus:border-emerald-500' />
              </div>
              <div>
                <label className='block font-semibold text-gray-700 mb-1'>Judul Periode</label>
                <input type='text' value={newForm.title}
                  onChange={e => setNewForm(f => ({ ...f, title: e.target.value }))}
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg outline-none focus:border-emerald-500' />
              </div>
              <div>
                <label className='block font-semibold text-gray-700 mb-1'>Idul Fitri Date</label>
                <input type='date' value={newForm.idulFitriDate}
                  onChange={e => setNewForm(f => ({ ...f, idulFitriDate: e.target.value }))}
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg outline-none focus:border-emerald-500' />
              </div>
              <label className='flex items-center gap-2 font-semibold text-gray-700 pt-1 cursor-pointer'>
                <input type='checkbox' checked={newForm.autoPopulate}
                  onChange={e => setNewForm(f => ({ ...f, autoPopulate: e.target.checked }))}
                  className='rounded border-gray-300 text-emerald-600' />
                Otomatis tarik seluruh karyawan Active dari database
              </label>
            </div>
            <div className='flex justify-end gap-2 pt-2 border-t border-gray-100'>
              <button onClick={() => setShowNewModal(false)} className='px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl'>Batal</button>
              <button disabled={saving} onClick={handleCreate} className='px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl'>
                {saving ? 'Membuat...' : 'Generate THR'}
              </button>
            </div>
          </div>
        </div>
      )}

      {msg && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-xl text-xs font-semibold ${msg.kind === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}>
          {msg.text}
        </div>
      )}
    </div>
  )
}
