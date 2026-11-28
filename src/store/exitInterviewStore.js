import { create } from 'zustand'

// ── HR interviewers & rooms (demo master data) ────────────────────────────────
export const HR_INTERVIEWERS = [
  'Larasati Putri (HRBP)',
  'Bagus Wirawan (HR Manager)',
  'Dewi Anjani (HRBP)',
  'Rina Marlina (HR Specialist)',
]
export const INTERVIEW_ROOMS = [
  'Meeting Room Melati - Lt. 3',
  'Ruang HR - Lt. 2',
  'Ruang Meeting Anggrek - Lt. 1',
  'Ruang Meeting Mawar - Lt. 4',
]

// ── Exit Interview Digital Form definition ────────────────────────────────────
// Section I — rating aspects (1 = sangat tidak baik … 4 = sangat baik)
export const RATING_SCALE = [
  { v: 1, l: 'Sangat Tidak Baik' },
  { v: 2, l: 'Tidak Baik' },
  { v: 3, l: 'Baik' },
  { v: 4, l: 'Sangat Baik' },
]
export const RATING_SECTIONS = [
  { code: 'A', title: 'PERUSAHAAN', items: [
    'Perusahaan memiliki citra (image) yang baik',
    'Budaya Perusahaan diimplementasikan dengan baik',
    'SOP dan sistem kerja berjalan dengan baik dan sesuai',
    'Suasana kerja mendukung Karyawan untuk produktif',
  ]},
  { code: 'B', title: 'LINGKUNGAN KERJA', items: [
    'Saya memperoleh umpan balik secara rutin dari Atasan',
    'Komunikasi saya dengan Atasan berjalan dengan baik',
    '(Bila memiliki bawahan) Komunikasi saya dengan Bawahan berjalan dengan baik',
    'Komunikasi saya dengan Rekan kerja berjalan dengan baik',
    'Komunikasi saya dengan Departemen/Unit lain berjalan dengan baik',
  ]},
  { code: 'C', title: 'PENGEMBANGAN', items: [
    'Pengembangan karyawan telah diberikan dengan cukup untuk memahami Perusahaan dan pekerjaan',
    'Pengembangan karyawan dilakukan secara berkala untuk mempersiapkan tugas dengan baik',
  ]},
  { code: 'D', title: 'KOMPENSASI & BENEFIT', items: [
    'Sistem penggajian bersaing dibandingkan Perusahaan lain yang sejenis',
    'Benefit yang diberikan Perusahaan bagus',
    'Fasilitas kerja sudah memadai',
  ]},
  { code: 'E', title: 'LAINNYA', items: [
    'Perusahaan ini merupakan tempat yang baik dan layak untuk bekerja',
    'Secara umum saya merasa puas bekerja di Perusahaan ini',
  ]},
]
// Flattened list of scored aspects, in order — ratings arrays align to this.
export const RATING_ITEMS = RATING_SECTIONS.flatMap(s => s.items.map(label => ({ section: s.code, label })))

// Section A — pengunduran diri
export const RESIGN_REASON_OPTIONS = [
  'Sistem dan koordinasi pembagian tugas / pekerjaan',
  'Lingkungan kerja',
  'Atasan',
  'Rekan kerja',
  'Planning & controlling serta implementasi rencana kerja',
  'Penilaian kerja',
  'Kekecewaan / ketidakpuasan',
  'Lain-lain',
]
export const AFTER_PLAN_OPTIONS = [
  'Pindah ke Perusahaan lain',
  'Membuka usaha sendiri',
  'Mengurus anak / orang tua / keluarga',
  'Melanjutkan pendidikan',
  'Belum ada kegiatan khusus',
  'Lain-lain',
]
// Section B & C — open questions
export const WORK_QUESTIONS = [
  'Apa hal yang paling memuaskan dari pekerjaan dan tanggung jawab Anda?',
  'Apa hal yang paling tidak memuaskan dari pekerjaan dan tanggung jawab Anda?',
  'Apakah pekerjaan sesuai dengan harapan Anda?',
  'Apa hal yang paling Anda sukai dari Perusahaan?',
  'Apa hal yang paling tidak Anda sukai dari Perusahaan?',
]
export const SUGGESTION_QUESTIONS = [
  'Saran & masukan agar Perusahaan dapat memperbaiki pekerjaan / situasi / lingkungan kerja',
  'Saran agar Perusahaan menjadi tempat bekerja / berkarir yang lebih baik',
  'Hal lain yang ingin disampaikan',
  'Alamat dan nomor kontak yang bisa dihubungi bila diperlukan',
]

export const avgOf = (ratings) => {
  if (!Array.isArray(ratings) || ratings.length === 0) return 0
  const nums = ratings.filter(n => typeof n === 'number' && n > 0)
  if (!nums.length) return 0
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100
}

// ── Seed schedules (match the reference design) ───────────────────────────────
const api = (url, opts) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts })

export const useExitInterviewStore = create((set, get) => ({
  schedules: [],
  _hydrated: false,

  fetchSchedules: async () => {
    try {
      const res = await fetch('/api/offboarding/exit-interview')
      if (!res.ok) return
      const rows = await res.json()
      if (Array.isArray(rows)) set({ schedules: rows, _hydrated: true })
    } catch (e) {
      console.error('[ExitInterviewStore] fetchSchedules error:', e)
    }
  },

  addSchedule: (data) => {
    const tempId = -Date.now()
    const created = {
      employeeId: null, employeeName: '', position: '', dept: '',
      hrName: HR_INTERVIEWERS[0], date: '', time: '',
      mode: 'Offline', room: INTERVIEW_ROOMS[0], link: '',
      formAccess: false, status: 'Scheduled', result: null,
      ...data,
      id: tempId,
    }
    set(s => ({ schedules: [...s.schedules, created] }))
    api('/api/offboarding/exit-interview', { method: 'POST', body: JSON.stringify(created) })
      .then(r => (r.ok ? r.json() : null))
      .then(row => {
        if (row?.id) set(s => ({ schedules: s.schedules.map(x => (x.id === tempId ? row : x)) }))
      })
      .catch(e => console.error('[ExitInterviewStore] addSchedule error:', e))
    return tempId
  },

  updateSchedule: (id, patch) => {
    set(s => ({ schedules: s.schedules.map(x => (x.id === id ? { ...x, ...patch } : x)) }))
    if (id > 0) {
      api('/api/offboarding/exit-interview', { method: 'PUT', body: JSON.stringify({ id, ...patch }) })
        .catch(e => console.error('[ExitInterviewStore] updateSchedule error:', e))
    }
  },

  deleteSchedule: (id) => {
    set(s => ({ schedules: s.schedules.filter(x => x.id !== id) }))
    if (id > 0) {
      fetch(`/api/offboarding/exit-interview?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
        .catch(e => console.error('[ExitInterviewStore] deleteSchedule error:', e))
    }
  },

  toggleAccess: (id) => {
    const cur = get().schedules.find(x => x.id === id)
    if (!cur) return
    const nextVal = !cur.formAccess
    set(s => ({ schedules: s.schedules.map(x => (x.id === id ? { ...x, formAccess: nextVal } : x)) }))
    if (id > 0) {
      api('/api/offboarding/exit-interview', { method: 'PUT', body: JSON.stringify({ id, formAccess: nextVal }) })
        .catch(e => console.error('[ExitInterviewStore] toggleAccess error:', e))
    }
  },
}))
