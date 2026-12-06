import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { dbStorage } from '@/lib/dbStorage'

export const PERSONAL_FORM_FIELDS = [
  { key: 'ktp', label: 'No. KTP / NIK Kependudukan', source: 'employee', required: true },
  { key: 'phone', label: 'No. HP / WhatsApp', source: 'employee', required: true },
  { key: 'personalEmail', label: 'Email Pribadi', source: 'employee', required: false },
  { key: 'birthPlace', label: 'Tempat Lahir', source: 'employee', required: true },
  { key: 'birthDate', label: 'Tanggal Lahir', source: 'employee', required: true },
  { key: 'gender', label: 'Jenis Kelamin', source: 'employee', required: true },
  { key: 'maritalStatus', label: 'Status Pernikahan', source: 'employee', required: true },
  { key: 'address', label: 'Alamat Domisili Lengkap', source: 'employee', required: true },
  { key: 'city', label: 'Kota / Kabupaten', source: 'employee', required: false },
  { key: 'npwp', label: 'No. NPWP', source: 'extra', required: false },
  { key: 'bpjsKesehatan', label: 'No. BPJS Kesehatan', source: 'extra', required: false },
  { key: 'bpjsKetenagakerjaan', label: 'No. BPJS Ketenagakerjaan', source: 'extra', required: false },
  { key: 'emergencyName', label: 'Nama Kontak Darurat', source: 'extra', required: true },
  { key: 'emergencyRelation', label: 'Hubungan Kontak Darurat', source: 'extra', required: true },
  { key: 'emergencyPhone', label: 'No. HP Kontak Darurat', source: 'extra', required: true },
  { key: 'bankName', label: 'Nama Bank', source: 'extra', required: true },
  { key: 'bankAccountNumber', label: 'Nomor Rekening', source: 'extra', required: true },
  { key: 'bankAccountHolder', label: 'Nama Pemilik Rekening', source: 'extra', required: true },
]

export function computePersonalCompletion(emp, extra) {
  const requiredFields = PERSONAL_FORM_FIELDS.filter(f => f.required)
  let filled = 0
  for (const f of requiredFields) {
    const val = f.source === 'employee' ? emp?.[f.key] : extra?.[f.key]
    if (String(val || '').trim()) filled++
  }
  const total = requiredFields.length
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0
  return { filled, total, pct }
}

export const useOnboardingPersonalStore = create(
  persist(
    (set, get) => ({
      records: {}, // { [employeeId]: { npwp, bpjsKesehatan, ..., submittedAt, verifiedByHr, verifiedAt } }

      getForEmployee: (employeeId) => {
        if (employeeId == null) return {}
        return get().records[String(employeeId)] || {}
      },

      saveForEmployee: (employeeId, patch) => {
        if (employeeId == null) return
        const key = String(employeeId)
        set(s => ({
          records: {
            ...s.records,
            [key]: {
              ...(s.records[key] || {}),
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        }))
      },

      markVerified: (employeeId, hrName) => {
        if (employeeId == null) return
        const key = String(employeeId)
        set(s => ({
          records: {
            ...s.records,
            [key]: {
              ...(s.records[key] || {}),
              verifiedByHr: hrName || 'HR',
              verifiedAt: new Date().toISOString(),
            },
          },
        }))
      },
    }),
    {
      name: 'hcm-employee-onboarding-personal-v1',
      storage: createJSONStorage(() => dbStorage),
    }
  )
)
