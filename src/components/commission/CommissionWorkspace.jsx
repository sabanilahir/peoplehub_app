'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useEmployeeStore } from '@/store/employeeStore'
import Icon from '@/components/ui/Icon'

const TYPE_META = {
  affiliate: {
    title: 'Komisi Affiliate',
    subtitle: 'Laporan insentif pencapaian GMV Team Affiliate, bonus tier, bukti GMV, dan persetujuan berjenjang.',
    defaultTitle: 'Komisi Affiliate Per ',
    achievementLabel: 'Pencapaian Team Affiliate (GMV)',
    sheetLabel: 'Laporan Insentif Affiliate (Link Spreadsheet)',
    evidenceLabel: 'Gambar GMV Affiliate (Diisi oleh Online Sales Manager)',
    defaultTiers: [
      { minAmount: 620000000, bonus: 100000 },
      { minAmount: 780000000, bonus: 500000 },
      { minAmount: 1000000000, bonus: 1000000 },
    ],
  },
  reseller: {
    title: 'Komisi Reseller',
    subtitle: 'Laporan insentif pencapaian Team Reseller, bonus tier, bukti pencapaian, dan persetujuan berjenjang.',
    defaultTitle: 'Komisi Reseller Per ',
    achievementLabel: 'Pencapaian Team Reseller',
    sheetLabel: 'Laporan Insentif Reseller (Link Spreadsheet)',
    evidenceLabel: 'Bukti Pencapaian Reseller',
    defaultTiers: [
      { minAmount: 500000000, bonus: 500000 },
      { minAmount: 1000000000, bonus: 1000000 },
    ],
  },
  spv_slavina: {
    title: 'Komisi SPV Slavina',
    subtitle: 'Laporan insentif pencapaian SPV Slavina, bonus tier, bukti pencapaian, dan persetujuan berjenjang.',
    defaultTitle: 'Komisi SPV Slavina Per ',
    achievementLabel: 'Pencapaian SPV Slavina',
    sheetLabel: 'Laporan Insentif SPV Slavina (Link Spreadsheet)',
    evidenceLabel: 'Bukti Pencapaian SPV Slavina',
    defaultTiers: [
      { minAmount: 500000000, bonus: 500000 },
      { minAmount: 1000000000, bonus: 1000000 },
    ],
  },
}

const STATUS_STYLE = {
  Draft:        'bg-gray-100 text-gray-700',
  Submitted:    'bg-amber-100 text-amber-800',
  Acknowledged: 'bg-blue-100 text-blue-800',
  Approved:     'bg-emerald-100 text-emerald-800',
  Rejected:     'bg-red-100 text-red-700',
}

const STATUS_LABEL = {
  Draft:        'Draft',
  Submitted:    'Diajukan',
  Acknowledged: 'Diketahui',
  Approved:     'Disetujui',
  Rejected:     'Ditolak',
}

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID')
const todayStr = () => new Date().toISOString().split('T')[0]

function computeAchievedBonus(gmv, tiers) {
  const val = Number(gmv) || 0
  let bonus = 0
  const sorted = [...(tiers || [])].sort((a, b) => Number(a.minAmount) - Number(b.minAmount))
  for (const t of sorted) {
    if (val >= Number(t.minAmount || 0)) bonus = Number(t.bonus || 0)
  }
  return bonus
}

export default function CommissionWorkspace({ type = 'affiliate' }) {
  const meta = TYPE_META[type] || TYPE_META.affiliate
  const { currentUser } = useAuthStore()
  const { employees = [] } = useEmployeeStore()
  const fileRef = useRef(null)

  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [editing, setEditing] = useState(null) // null = view list, object = form state
  const [rejectNote, setRejectNote] = useState('')
  const [msg, setMsg] = useState(null)

  const flash = (text, kind = 'success') => {
    setMsg({ text, kind })
    setTimeout(() => setMsg(null), 3200)
  }

  const loadReports = async (selectAfterId = null) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/commission?type=${encodeURIComponent(type)}`, { cache: 'no-store' })
      if (res.ok) {
        const rows = await res.json()
        setReports(Array.isArray(rows) ? rows : [])
        if (selectAfterId) setSelectedId(selectAfterId)
        else if (Array.isArray(rows) && rows.length > 0 && !selectedId) setSelectedId(rows[0].id)
      }
    } catch (e) {
      flash('Gagal memuat data komisi dari database.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, [type]) // eslint-disable-line react-hooks/exhaustive-deps

  const selected = useMemo(
    () => reports.find(r => r.id === selectedId) || null,
    [reports, selectedId]
  )

  const stats = useMemo(() => {
    const total = reports.length
    const latestGmv = reports[0]?.teamAchievement || 0
    const totalPaid = reports.filter(r => r.status === 'Approved').reduce((s, r) => s + (Number(r.totalCommission) || 0), 0)
    const pending = reports.filter(r => ['Submitted', 'Acknowledged'].includes(r.status)).length
    return { total, latestGmv, totalPaid, pending }
  }, [reports])

  const openNew = () => {
    const now = new Date()
    const ym = now.toISOString().slice(0, 7)
    const monthLabel = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
    setEditing({
      id: null,
      type,
      period: ym,
      title: `${meta.defaultTitle}${monthLabel}`,
      sheetUrl: '',
      evidenceImage: '',
      teamAchievement: 0,
      tiers: meta.defaultTiers.map(t => ({ ...t })),
      members: [
        { employeeId: '', name: '', amount: 0, note: '' },
      ],
      status: 'Draft',
    })
  }

  const openEdit = (rep) => {
    setEditing({
      ...rep,
      tiers: Array.isArray(rep.tiers) && rep.tiers.length ? rep.tiers.map(t => ({ ...t })) : meta.defaultTiers.map(t => ({ ...t })),
      members: Array.isArray(rep.members) ? rep.members.map(m => ({ ...m })) : [],
    })
  }

  const handleImageUpload = (file) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      return flash('Format gambar harus PNG, JPG, atau WEBP.', 'error')
    }
    if (file.size > 3 * 1024 * 1024) {
      return flash('Ukuran gambar maksimal 3 MB.', 'error')
    }
    const reader = new FileReader()
    reader.onload = (e) => setEditing(ed => ({ ...ed, evidenceImage: e.target.result }))
    reader.readAsDataURL(file)
  }

  const applyTierToAllMembers = () => {
    if (!editing) return
    const bonus = computeAchievedBonus(editing.teamAchievement, editing.tiers)
    setEditing(ed => ({
      ...ed,
      members: (ed.members || []).map(m => ({ ...m, amount: bonus })),
    }))
    flash(`Nominal seluruh anggota disesuaikan ke ${rp(bonus)}.`)
  }

  const handleSave = async (targetStatus = null) => {
    if (!editing) return
    if (!editing.period.trim() || !editing.title.trim()) {
      return flash('Periode dan Judul laporan wajib diisi.', 'error')
    }
    setSaving(true)
    try {
      const cleanMembers = (editing.members || []).filter(m => m.name.trim())
      const payload = {
        ...editing,
        type,
        members: cleanMembers,
      }
      if (targetStatus === 'Submitted') {
        payload.status = 'Submitted'
        payload.submittedByName = currentUser?.name || 'Online Sales Manager'
        payload.submittedAt = todayStr()
      }

      const method = editing.id ? 'PUT' : 'POST'
      const res = await fetch('/api/commission', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Gagal menyimpan laporan')
      const saved = await res.json()
      setEditing(null)
      await loadReports(saved.id)
      flash(targetStatus === 'Submitted' ? 'Laporan disimpan & diajukan ke HR.' : 'Laporan komisi tersimpan ke database.')
    } catch (e) {
      flash(e.message || 'Terjadi kesalahan saat menyimpan.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleWorkflow = async (rep, nextStatus) => {
    if (nextStatus === 'Rejected' && !rejectNote.trim()) {
      return flash('Masukkan alasan penolakan.', 'error')
    }
    setSaving(true)
    try {
      const actor = currentUser?.name || 'HR'
      const patch = { id: rep.id, status: nextStatus }
      if (nextStatus === 'Submitted') {
        patch.submittedByName = actor
        patch.submittedAt = todayStr()
      } else if (nextStatus === 'Acknowledged') {
        patch.acknowledgedByName = actor
        patch.acknowledgedAt = todayStr()
      } else if (nextStatus === 'Approved') {
        patch.approvedByName = actor
        patch.approvedAt = todayStr()
      } else if (nextStatus === 'Rejected') {
        patch.rejectNote = rejectNote.trim()
      }
      const res = await fetch('/api/commission', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) throw new Error('Gagal memperbarui status')
      setRejectNote('')
      await loadReports(rep.id)
      flash(`Status laporan diperbarui menjadi ${STATUS_LABEL[nextStatus] || nextStatus}.`)
    } catch (e) {
      flash(e.message || 'Gagal memperbarui status.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/commission?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Gagal menghapus laporan')
      setSelectedId(null)
      await loadReports()
      flash('Laporan komisi dihapus.')
    } catch (e) {
      flash(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const editingBonus = editing ? computeAchievedBonus(editing.teamAchievement, editing.tiers) : 0
  const editingTotal = editing ? (editing.members || []).reduce((s, m) => s + (Number(m.amount) || 0), 0) : 0

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='w-full px-6 py-6 space-y-6'>
        {/* Header */}
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <h1 className='text-2xl font-bold text-gray-900'>{meta.title}</h1>
            <p className='text-gray-500 mt-1 text-sm'>{meta.subtitle}</p>
          </div>
          {!editing && (
            <button
              onClick={openNew}
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition'
            >
              <span>+</span> Buat Laporan {meta.title}
            </button>
          )}
        </div>

        {/* Stats */}
        <div className='grid grid-cols-2 lg:grid-cols-4 gap-4'>
          {[
            { label: 'Total Laporan', val: stats.total, tint: 'bg-gray-100 text-gray-600', icon: 'fileText' },
            { label: 'Pencapaian Terbaru', val: rp(stats.latestGmv), tint: 'bg-emerald-50 text-emerald-600', icon: 'trending' },
            { label: 'Total Komisi Disetujui', val: rp(stats.totalPaid), tint: 'bg-blue-50 text-blue-600', icon: 'coins' },
            { label: 'Menunggu Approval', val: stats.pending, tint: 'bg-amber-50 text-amber-600', icon: 'clock' },
          ].map(s => (
            <div key={s.label} className='bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-4 flex items-center justify-between'>
              <div className='min-w-0'>
                <p className='text-xs text-gray-500 truncate'>{s.label}</p>
                <p className='text-xl font-bold text-gray-900 mt-1 truncate'>{s.val}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${s.tint}`}>
                <Icon e={s.icon} size={18} />
              </div>
            </div>
          ))}
        </div>

        {/* Editor Form */}
        {editing ? (
          <div className='bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6'>
            <div className='flex items-center justify-between border-b border-gray-100 pb-4'>
              <div>
                <h2 className='text-lg font-bold text-gray-900'>{editing.id ? `Edit ${meta.title}` : `Buat ${meta.title}`}</h2>
                <p className='text-xs text-gray-500'>Data disimpan langsung ke database PostgreSQL.</p>
              </div>
              <button onClick={() => setEditing(null)} className='px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg'>Tutup</button>
            </div>

            {/* Identitas & Link Spreadsheet */}
            <div className='grid grid-cols-1 md:grid-cols-3 gap-4'>
              <div>
                <label className='block text-xs font-semibold text-gray-700 mb-1'>Periode (YYYY-MM)</label>
                <input type='month' value={editing.period} onChange={e => setEditing(ed => ({ ...ed, period: e.target.value }))}
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-emerald-500' />
              </div>
              <div className='md:col-span-2'>
                <label className='block text-xs font-semibold text-gray-700 mb-1'>Judul Laporan</label>
                <input type='text' value={editing.title} onChange={e => setEditing(ed => ({ ...ed, title: e.target.value }))}
                  placeholder='Contoh: Komisi Affiliate Per September 26'
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-emerald-500' />
              </div>
              <div className='md:col-span-3'>
                <label className='block text-xs font-semibold text-gray-700 mb-1'>{meta.sheetLabel}</label>
                <input type='url' value={editing.sheetUrl} onChange={e => setEditing(ed => ({ ...ed, sheetUrl: e.target.value }))}
                  placeholder='https://docs.google.com/spreadsheets/d/...'
                  className='w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-emerald-500' />
              </div>
            </div>

            {/* Bukti Gambar GMV */}
            <div>
              <label className='block text-xs font-semibold text-gray-700 mb-1.5'>{meta.evidenceLabel}</label>
              <div className='border-2 border-dashed border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4 bg-gray-50/50'>
                <input ref={fileRef} type='file' accept='image/png,image/jpeg,image/webp' className='hidden'
                  onChange={e => handleImageUpload(e.target.files?.[0])} />
                <button type='button' onClick={() => fileRef.current?.click()}
                  className='px-4 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-xs'>
                  Upload Gambar GMV
                </button>
                {editing.evidenceImage ? (
                  <div className='flex items-center gap-3'>
                    <img src={editing.evidenceImage} alt='Bukti GMV' className='h-20 rounded-lg border border-gray-200 object-contain bg-white' />
                    <button type='button' onClick={() => setEditing(ed => ({ ...ed, evidenceImage: '' }))}
                      className='text-xs text-red-600 font-semibold hover:underline'>Hapus</button>
                  </div>
                ) : (
                  <span className='text-xs text-gray-400'>PNG / JPG / WEBP, maks. 3 MB</span>
                )}
              </div>
            </div>

            {/* Pencapaian & Bonus Tier */}
            <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
              <div className='space-y-3'>
                <label className='block text-xs font-semibold text-gray-700'>{meta.achievementLabel}</label>
                <input type='number' min={0} value={editing.teamAchievement}
                  onChange={e => setEditing(ed => ({ ...ed, teamAchievement: e.target.value }))}
                  className='w-full px-3 py-2.5 border border-gray-200 rounded-lg text-base font-bold text-gray-900 outline-none focus:border-emerald-500' />
                <div className='bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between'>
                  <span className='text-xs font-semibold text-emerald-800'>Bonus Tier Tercapai (per orang):</span>
                  <span className='text-base font-bold text-emerald-700'>{rp(editingBonus)}</span>
                </div>
              </div>

              <div>
                <div className='flex items-center justify-between mb-1.5'>
                  <label className='text-xs font-semibold text-gray-700'>Tabel Bonus Tier & Target</label>
                  <button type='button'
                    onClick={() => setEditing(ed => ({ ...ed, tiers: [...ed.tiers, { minAmount: 0, bonus: 0 }] }))}
                    className='text-xs font-semibold text-emerald-700 hover:underline'>+ Tambah Tier</button>
                </div>
                <div className='border border-gray-200 rounded-xl overflow-hidden'>
                  <table className='w-full text-xs'>
                    <thead className='bg-gray-50 border-b border-gray-200'>
                      <tr>
                        <th className='text-left px-3 py-2 font-semibold text-gray-600'>Min. Pencapaian (Rp)</th>
                        <th className='text-left px-3 py-2 font-semibold text-gray-600'>Target Bonus (Rp)</th>
                        <th className='w-10'></th>
                      </tr>
                    </thead>
                    <tbody className='divide-y divide-gray-100'>
                      {editing.tiers.map((t, idx) => {
                        const hit = Number(editing.teamAchievement || 0) >= Number(t.minAmount || 0) && Number(t.bonus) === editingBonus && editingBonus > 0
                        return (
                          <tr key={idx} className={hit ? 'bg-lime-100/70' : ''}>
                            <td className='p-1.5'>
                              <input type='number' min={0} value={t.minAmount}
                                onChange={e => setEditing(ed => ({ ...ed, tiers: ed.tiers.map((x, i) => i === idx ? { ...x, minAmount: e.target.value } : x) }))}
                                className='w-full px-2 py-1 border border-gray-200 rounded bg-white' />
                            </td>
                            <td className='p-1.5'>
                              <input type='number' min={0} value={t.bonus}
                                onChange={e => setEditing(ed => ({ ...ed, tiers: ed.tiers.map((x, i) => i === idx ? { ...x, bonus: e.target.value } : x) }))}
                                className='w-full px-2 py-1 border border-gray-200 rounded bg-white' />
                            </td>
                            <td className='p-1.5 text-center'>
                              {editing.tiers.length > 1 && (
                                <button type='button'
                                  onClick={() => setEditing(ed => ({ ...ed, tiers: ed.tiers.filter((_, i) => i !== idx) }))}
                                  className='text-red-500 hover:text-red-700 font-bold'>×</button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Penerima Komisi */}
            <div>
              <div className='flex flex-wrap items-center justify-between gap-2 mb-2'>
                <label className='text-xs font-semibold text-gray-700'>Daftar Penerima Komisi Team</label>
                <div className='flex items-center gap-3'>
                  <button type='button' onClick={applyTierToAllMembers}
                    className='text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-1 rounded-lg hover:bg-blue-100'>
                    Terapkan Bonus Tier ({rp(editingBonus)}) ke Semua
                  </button>
                  <button type='button'
                    onClick={() => setEditing(ed => ({ ...ed, members: [...ed.members, { employeeId: '', name: '', amount: editingBonus, note: '' }] }))}
                    className='text-xs font-semibold text-emerald-700 hover:underline'>+ Tambah Anggota</button>
                </div>
              </div>
              <div className='border border-gray-200 rounded-xl overflow-hidden'>
                <table className='w-full text-xs'>
                  <thead className='bg-gray-50 border-b border-gray-200'>
                    <tr>
                      <th className='text-left px-3 py-2 font-semibold text-gray-600'>Pilih Karyawan (Opsional)</th>
                      <th className='text-left px-3 py-2 font-semibold text-gray-600'>Nama Penerima</th>
                      <th className='text-left px-3 py-2 font-semibold text-gray-600'>Komisi (Rp)</th>
                      <th className='text-left px-3 py-2 font-semibold text-gray-600'>Catatan</th>
                      <th className='w-10'></th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-gray-100'>
                    {editing.members.map((m, idx) => (
                      <tr key={idx}>
                        <td className='p-1.5'>
                          <select value={m.employeeId || ''}
                            onChange={e => {
                              const emp = employees.find(x => String(x.id) === e.target.value)
                              setEditing(ed => ({
                                ...ed,
                                members: ed.members.map((x, i) => i === idx ? { ...x, employeeId: e.target.value, name: emp ? emp.name : x.name } : x),
                              }))
                            }}
                            className='w-full px-2 py-1.5 border border-gray-200 rounded bg-white'>
                            <option value=''>-- Input Manual --</option>
                            {employees.filter(e => e.status === 'Active').map(e => (
                              <option key={e.id} value={e.id}>{e.name} ({e.nik})</option>
                            ))}
                          </select>
                        </td>
                        <td className='p-1.5'>
                          <input type='text' value={m.name} placeholder='Nama penerima'
                            onChange={e => setEditing(ed => ({ ...ed, members: ed.members.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) }))}
                            className='w-full px-2 py-1.5 border border-gray-200 rounded' />
                        </td>
                        <td className='p-1.5'>
                          <input type='number' min={0} value={m.amount}
                            onChange={e => setEditing(ed => ({ ...ed, members: ed.members.map((x, i) => i === idx ? { ...x, amount: e.target.value } : x) }))}
                            className='w-full px-2 py-1.5 border border-gray-200 rounded font-semibold' />
                        </td>
                        <td className='p-1.5'>
                          <input type='text' value={m.note || ''} placeholder='Opsional'
                            onChange={e => setEditing(ed => ({ ...ed, members: ed.members.map((x, i) => i === idx ? { ...x, note: e.target.value } : x) }))}
                            className='w-full px-2 py-1.5 border border-gray-200 rounded' />
                        </td>
                        <td className='p-1.5 text-center'>
                          <button type='button'
                            onClick={() => setEditing(ed => ({ ...ed, members: ed.members.filter((_, i) => i !== idx) }))}
                            className='text-red-500 hover:text-red-700 font-bold'>×</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className='bg-yellow-50 border-t border-yellow-200'>
                    <tr>
                      <td colSpan={2} className='px-3 py-2 font-bold text-gray-900'>Total Komisi</td>
                      <td className='px-3 py-2 font-bold text-gray-900'>{rp(editingTotal)}</td>
                      <td colSpan={2}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className='flex flex-wrap justify-end gap-2 pt-2 border-t border-gray-100'>
              <button disabled={saving} onClick={() => setEditing(null)} className='px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl'>Batal</button>
              <button disabled={saving} onClick={() => handleSave()} className='px-4 py-2 text-xs font-semibold text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-xl'>Simpan Draft</button>
              <button disabled={saving} onClick={() => handleSave('Submitted')} className='px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm'>
                {saving ? 'Menyimpan...' : 'Simpan & Ajukan'}
              </button>
            </div>
          </div>
        ) : (
          /* List + Detail Split View */
          <div className='grid grid-cols-1 lg:grid-cols-12 gap-6'>
            {/* Left: Report List */}
            <div className='lg:col-span-4 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden'>
              <div className='px-5 py-4 border-b border-gray-100 flex items-center justify-between'>
                <p className='font-bold text-gray-900 text-sm'>Daftar Laporan</p>
                <span className='text-xs text-gray-400'>{reports.length} periode</span>
              </div>
              {loading ? (
                <div className='p-6 text-center text-xs text-gray-400'>Memuat data dari PostgreSQL...</div>
              ) : reports.length === 0 ? (
                <div className='p-8 text-center text-xs text-gray-400'>Belum ada laporan {meta.title}. Klik &ldquo;Buat Laporan&rdquo; untuk memulai.</div>
              ) : (
                <div className='divide-y divide-gray-50'>
                  {reports.map(r => (
                    <button key={r.id} onClick={() => setSelectedId(r.id)}
                      className={`w-full text-left px-5 py-3.5 transition ${selectedId === r.id ? 'bg-emerald-50/70 border-l-4 border-emerald-600' : 'hover:bg-gray-50'}`}>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='text-xs font-bold text-gray-900 truncate'>{r.title}</span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[r.status] || ''}`}>
                          {STATUS_LABEL[r.status] || r.status}
                        </span>
                      </div>
                      <div className='flex items-center justify-between text-xs text-gray-500 mt-1'>
                        <span>GMV: {rp(r.teamAchievement)}</span>
                        <span className='font-semibold text-emerald-700'>{rp(r.totalCommission)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Selected Report View */}
            <div className='lg:col-span-8'>
              {!selected ? (
                <div className='bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center text-sm text-gray-400'>
                  Pilih laporan di sebelah kiri atau buat laporan baru.
                </div>
              ) : (
                <div className='bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5'>
                  <div className='flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4'>
                    <div>
                      <div className='flex items-center gap-2'>
                        <h2 className='text-lg font-bold text-gray-900'>{selected.title}</h2>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${STATUS_STYLE[selected.status] || ''}`}>
                          {STATUS_LABEL[selected.status] || selected.status}
                        </span>
                      </div>
                      <p className='text-xs text-gray-500 mt-0.5'>Periode: {selected.period}</p>
                    </div>
                    <div className='flex items-center gap-2'>
                      {['Draft', 'Rejected'].includes(selected.status) && (
                        <>
                          <button onClick={() => openEdit(selected)} className='px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg'>Edit</button>
                          <button onClick={() => handleDelete(selected.id)} className='px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg'>Hapus</button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Spreadsheet Link & GMV Evidence */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <div className='rounded-xl border border-gray-200 p-4 bg-gray-50/50'>
                      <p className='text-xs font-semibold text-gray-500 mb-1'>{meta.sheetLabel}</p>
                      {selected.sheetUrl ? (
                        <a href={selected.sheetUrl} target='_blank' rel='noreferrer'
                          className='text-xs font-semibold text-blue-600 hover:underline break-all'>
                          {selected.sheetUrl} ↗
                        </a>
                      ) : (
                        <p className='text-xs text-gray-400'>Belum ada link spreadsheet.</p>
                      )}
                    </div>
                    <div className='rounded-xl border border-gray-200 p-4 bg-gray-50/50'>
                      <p className='text-xs font-semibold text-gray-500 mb-1.5'>{meta.evidenceLabel}</p>
                      {selected.evidenceImage ? (
                        <img src={selected.evidenceImage} alt='Bukti GMV' className='max-h-40 rounded-lg border border-gray-200 bg-white object-contain' />
                      ) : (
                        <p className='text-xs text-gray-400'>Belum ada gambar GMV diunggah.</p>
                      )}
                    </div>
                  </div>

                  {/* Achievement + Tier Table */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <div className='border border-gray-200 rounded-xl overflow-hidden'>
                      <div className='bg-yellow-100 px-4 py-2.5 flex items-center justify-between border-b border-yellow-200'>
                        <span className='text-xs font-bold text-gray-900'>{meta.achievementLabel}</span>
                        <span className='text-sm font-bold text-gray-900'>{rp(selected.teamAchievement)}</span>
                      </div>
                      <table className='w-full text-xs'>
                        <tbody className='divide-y divide-gray-100'>
                          {(selected.members || []).map((m, i) => (
                            <tr key={i} className='bg-emerald-50/40'>
                              <td className='px-4 py-2 font-medium text-gray-800'>{m.name}</td>
                              <td className='px-4 py-2 text-right font-semibold text-gray-900'>{rp(m.amount)}</td>
                            </tr>
                          ))}
                          <tr className='bg-yellow-100 font-bold'>
                            <td className='px-4 py-2 text-gray-900'>Total</td>
                            <td className='px-4 py-2 text-right text-gray-900'>{rp(selected.totalCommission)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className='border border-gray-200 rounded-xl overflow-hidden'>
                      <div className='bg-gray-50 px-4 py-2 border-b border-gray-200 flex justify-between text-xs font-semibold text-gray-600'>
                        <span>Bonus Tier</span>
                        <span>Target</span>
                      </div>
                      <table className='w-full text-xs'>
                        <tbody className='divide-y divide-gray-100'>
                          {(selected.tiers || []).map((t, i) => {
                            const hit = Number(selected.teamAchievement) >= Number(t.minAmount) && Number(t.bonus) === Number(selected.achievedTierBonus) && Number(selected.achievedTierBonus) > 0
                            return (
                              <tr key={i} className={hit ? 'bg-lime-200/80 font-bold' : ''}>
                                <td className='px-4 py-2 text-gray-800'>{rp(t.minAmount)}</td>
                                <td className='px-4 py-2 text-right text-gray-900'>{rp(t.bonus)}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 3-Step Sign-off */}
                  <div className='grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2'>
                    {[
                      { label: 'Diajukan Oleh,', name: selected.submittedByName, at: selected.submittedAt },
                      { label: 'Diketahui Oleh,', name: selected.acknowledgedByName, at: selected.acknowledgedAt },
                      { label: 'Disetujui Oleh,', name: selected.approvedByName, at: selected.approvedAt },
                    ].map(sig => (
                      <div key={sig.label} className='rounded-xl border border-gray-200 p-3 bg-gray-50/50 text-xs'>
                        <p className='text-gray-500'>{sig.label}</p>
                        <p className='font-bold text-gray-900 mt-3'>{sig.name || '—'}</p>
                        <p className='text-[11px] text-gray-400 mt-0.5'>{sig.at || 'Belum ditandatangani'}</p>
                      </div>
                    ))}
                  </div>

                  {selected.rejectNote && (
                    <div className='bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700'>
                      <strong>Alasan Penolakan:</strong> {selected.rejectNote}
                    </div>
                  )}

                  {/* Workflow Actions */}
                  {['Draft', 'Submitted', 'Acknowledged'].includes(selected.status) && (
                    <div className='flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100'>
                      {['Submitted', 'Acknowledged'].includes(selected.status) ? (
                        <input type='text' value={rejectNote} onChange={e => setRejectNote(e.target.value)}
                          placeholder='Alasan penolakan (jika ditolak)...'
                          className='flex-1 min-w-[200px] px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-red-400' />
                      ) : <div />}

                      <div className='flex items-center gap-2'>
                        {selected.status === 'Draft' && (
                          <button disabled={saving} onClick={() => handleWorkflow(selected, 'Submitted')}
                            className='px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold'>
                            Ajukan (Diajukan Oleh)
                          </button>
                        )}
                        {selected.status === 'Submitted' && (
                          <>
                            <button disabled={saving} onClick={() => handleWorkflow(selected, 'Rejected')}
                              className='px-3 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold'>Tolak</button>
                            <button disabled={saving} onClick={() => handleWorkflow(selected, 'Acknowledged')}
                              className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold'>
                              Ketahui (Diketahui Oleh)
                            </button>
                          </>
                        )}
                        {selected.status === 'Acknowledged' && (
                          <>
                            <button disabled={saving} onClick={() => handleWorkflow(selected, 'Rejected')}
                              className='px-3 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold'>Tolak</button>
                            <button disabled={saving} onClick={() => handleWorkflow(selected, 'Approved')}
                              className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold'>
                              Setujui (Disetujui Oleh)
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {msg && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-xl text-xs font-semibold ${msg.kind === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}>
          {msg.text}
        </div>
      )}
    </div>
  )
}
