import { create } from 'zustand'
import { addDays, todayStr } from '@/lib/offboarding'

// Two owners of offboarding activities
export const OFFBOARDING_CATEGORIES = ['HR', 'Atasan Langsung']

// Execution status of an activity (used by the offboarding tracker)
export const OFFBOARDING_STATUSES = ['Not Started', 'In Progress', 'Complete']

const DEFAULT_TEMPLATE = [
  { category: 'HR', title: 'Kembalikan ID Card & Access Card', description: 'Serahkan ID card dan kartu akses gedung ke HR/security', picName: 'Rina Wulandari', remark: 'Serahkan ke resepsionis/security', dueOffset: 0 },
  { category: 'HR', title: 'Kembalikan Laptop & Perangkat IT', description: 'Kembalikan laptop, charger, dan perangkat kerja lain', picName: 'Andi Pratama', remark: 'Pastikan data pribadi sudah dibackup', dueOffset: 0 },
  { category: 'HR', title: 'Kembalikan Aset Perusahaan', description: 'Kunci, loker, seragam, dan aset lain milik perusahaan', picName: 'Rina Wulandari', remark: 'Cek daftar aset yang dipinjam', dueOffset: 0 },
  { category: 'HR', title: 'Lapor ke Payroll untuk Settlement', description: 'Konfirmasi data rekening & komponen gaji akhir/THP', picName: 'Budi Hartono', remark: 'Pastikan nomor rekening masih aktif', dueOffset: -7 },
  { category: 'HR', title: 'Lengkapi Dokumen Klaim BPJS/JHT', description: 'Siapkan dokumen untuk klaim JHT BPJS Ketenagakerjaan', picName: 'Sari Melati', remark: 'Koordinasi dengan HR', dueOffset: -5 },
  { category: 'HR', title: 'Selesaikan Kewajiban Finansial', description: 'Lunasi pinjaman, cash advance, dan reimbursement', picName: 'Dewi Lestari', remark: 'Minta bukti lunas dari Finance', dueOffset: 3 },
  { category: 'Atasan Langsung', title: 'Serah Terima Pekerjaan & Dokumen', description: 'Serahkan file, dokumen proyek, dan kredensial kerja', picName: '', remark: 'Upload ke shared drive tim', dueOffset: 3 },
  { category: 'Atasan Langsung', title: 'Knowledge Transfer ke Tim', description: 'Transfer pengetahuan ke pengganti / rekan tim', picName: '', remark: 'Minimal beberapa sesi dokumentasi', dueOffset: 5 },
  { category: 'Atasan Langsung', title: 'Kembalikan Akses & Kredensial Tim', description: 'Kembalikan akses sistem/tools tim ke atasan', picName: '', remark: 'Termasuk akun bersama', dueOffset: 1 },
  { category: 'Atasan Langsung', title: 'Isi Exit Clearance & Pamitan', description: 'Konfirmasi clearance ke atasan dan pamitan ke tim', picName: '', remark: 'Sesuai kebijakan tim', dueOffset: 2 },
]

const nextId = (items) => items.reduce((max, i) => Math.max(max, Number(i.id) || 0), 0) + 1
const dueFrom = (lwd, offset) => (lwd ? addDays(lwd, -(offset || 0)) : '')
const api = (url, opts) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts })

export const useOffboardingChecklistStore = create((set, get) => ({
  items: [],
  _hydrated: false,

  fetchItems: async () => {
    try {
      const res = await fetch('/api/offboarding/checklist')
      if (!res.ok) return
      const rows = await res.json()
      if (Array.isArray(rows)) set({ items: rows, _hydrated: true })
    } catch (e) {
      console.error('[OffboardingChecklistStore] fetchItems error:', e)
    }
  },

  forEmployee: (employeeId) =>
    get().items.filter(i => String(i.employeeId) === String(employeeId)),

  addActivity: (data) => {
    const tempId = -Date.now()
    const created = {
      category: 'HR', title: '', description: '', picName: '', deadline: '', remark: '',
      status: 'Not Started', evidence: '', completedAt: '',
      ...data,
      employeeId: Number(data.employeeId),
      id: tempId,
    }
    set(s => ({ items: [...s.items, created] }))
    api('/api/offboarding/checklist', { method: 'POST', body: JSON.stringify(created) })
      .then(r => (r.ok ? r.json() : null))
      .then(row => {
        if (row?.id) set(s => ({ items: s.items.map(i => (i.id === tempId ? row : i)) }))
      })
      .catch(e => console.error('[OffboardingChecklistStore] addActivity error:', e))
    return tempId
  },

  updateActivity: (id, patch) => {
    const item = get().items.find(i => i.id === id)
    const nextPatch = { ...patch }
    if (patch.status !== undefined) {
      if (patch.status === 'Complete' && !item?.completedAt) nextPatch.completedAt = todayStr()
      if (patch.status !== 'Complete') nextPatch.completedAt = ''
    }
    set(s => ({
      items: s.items.map(i => (i.id === id ? { ...i, ...nextPatch } : i)),
    }))
    if (id > 0) {
      api('/api/offboarding/checklist', { method: 'PUT', body: JSON.stringify({ id, ...nextPatch }) })
        .catch(e => console.error('[OffboardingChecklistStore] updateActivity error:', e))
    }
  },

  deleteActivity: (id) => {
    set(s => ({ items: s.items.filter(i => i.id !== id) }))
    if (id > 0) {
      fetch(`/api/offboarding/checklist?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
        .catch(e => console.error('[OffboardingChecklistStore] deleteActivity error:', e))
    }
  },

  applyTemplateToEmployee: (employeeId, activities = [], lwd, { replace = true, templateId = null, templateName = '', preserveProgress = true } = {}) => {
    const eid = Number(employeeId)
    const keyOf = (a) => `${a.category || 'HR'}||${(a.title || '').trim().toLowerCase()}`
    const mine = get().items.filter(i => i.employeeId === eid)
    const prevByKey = {}
    if (preserveProgress) mine.forEach(i => { prevByKey[keyOf(i)] = i })
    const kept = replace ? get().items.filter(i => i.employeeId !== eid) : get().items
    let maxId = nextId(get().items)
    const seeded = activities.map(a => {
      const prev = prevByKey[keyOf(a)]
      return {
        category: a.category || 'HR',
        title: a.title || '',
        description: a.description || '',
        picName: a.picName || '',
        remark: prev?.remark || a.remark || '',
        employeeId: eid,
        deadline: dueFrom(lwd, a.dueOffset),
        status: prev?.status || 'Not Started',
        evidence: prev?.evidence || '',
        completedAt: prev?.completedAt || '',
        templateId,
        templateName,
        id: -(maxId++),
      }
    })
    set({ items: [...kept, ...seeded] })
    api('/api/offboarding/checklist', {
      method: 'POST',
      body: JSON.stringify({ mode: 'applyTemplate', employeeId: eid, replace, items: seeded }),
    })
      .then(r => (r.ok ? r.json() : null))
      .then(rows => {
        if (Array.isArray(rows)) {
          set(s => ({
            items: [...s.items.filter(i => !(i.employeeId === eid && i.id < 0)), ...rows],
          }))
        }
      })
      .catch(e => console.error('[OffboardingChecklistStore] applyTemplate error:', e))
  },

  seedForEmployee: (employeeId, lwd) => {
    if (!get()._hydrated) return
    const eid = Number(employeeId)
    if (get().items.some(i => i.employeeId === eid)) return
    get().applyTemplateToEmployee(eid, DEFAULT_TEMPLATE, lwd, { replace: false, templateId: 1, templateName: 'Standar Offboarding' })
  },
}))
