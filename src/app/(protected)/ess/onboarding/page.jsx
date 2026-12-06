'use client'
import { useState, useEffect, useMemo } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useEmployeeStore } from '@/store/employeeStore'
import { useEmployeeDocumentStore, DOCUMENT_MAX_BYTES } from '@/store/employeeDocumentStore'
import { useDocumentTypeStore } from '@/store/documentTypeStore'
import {
  useOnboardingPersonalStore,
  computePersonalCompletion,
} from '@/store/onboardingPersonalStore'
import {
  User,
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Download,
  Trash2,
  Save,
  ShieldCheck,
} from 'lucide-react'

const formatBytes = (b) => {
  if (!b) return '0 KB'
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`
  return `${(b / (1024 * 1024)).toFixed(1)} MB`
}

export default function EssOnboardingPage() {
  const { currentUser } = useAuthStore()
  const { employees, updateEmployee } = useEmployeeStore()
  const { documents, addDocument, deleteDocument } = useEmployeeDocumentStore()
  const { types: docTypes } = useDocumentTypeStore()
  const { getForEmployee, saveForEmployee } = useOnboardingPersonalStore()

  const [activeTab, setActiveTab] = useState('personal') // 'personal' | 'documents'
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const [uploadModalType, setUploadModalType] = useState(null)
  const [uploadForm, setUploadForm] = useState({
    file: null,
    issuedDate: '',
    effectiveStartDate: '',
    effectiveEndDate: '',
    note: '',
    customFieldValue: '',
    error: '',
  })

  const emp = useMemo(() => {
    if (!currentUser) return null
    const list = employees || []
    if (currentUser.employeeId != null) {
      const byId = list.find(e => Number(e.id) === Number(currentUser.employeeId))
      if (byId) return byId
    }
    if (currentUser.id != null) {
      const byUid = list.find(e => Number(e.id) === Number(currentUser.id))
      if (byUid) return byUid
    }
    return null
  }, [currentUser, employees])

  const empId = emp?.id || currentUser?.employeeId || null
  const extraData = useMemo(() => getForEmployee(empId), [empId, getForEmployee])

  const [form, setForm] = useState({
    ktp: '',
    phone: '',
    personalEmail: '',
    birthPlace: '',
    birthDate: '',
    gender: '',
    maritalStatus: '',
    address: '',
    city: '',
    npwp: '',
    bpjsKesehatan: '',
    bpjsKetenagakerjaan: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
    bankName: '',
    bankAccountNumber: '',
    bankAccountHolder: '',
  })

  useEffect(() => {
    if (!emp && !extraData) return
    setForm({
      ktp: emp?.ktp || '',
      phone: emp?.phone || '',
      personalEmail: emp?.personalEmail || '',
      birthPlace: emp?.birthPlace || '',
      birthDate: emp?.birthDate || '',
      gender: emp?.gender || '',
      maritalStatus: emp?.maritalStatus || '',
      address: emp?.address || '',
      city: emp?.city || '',
      npwp: extraData?.npwp || '',
      bpjsKesehatan: extraData?.bpjsKesehatan || '',
      bpjsKetenagakerjaan: extraData?.bpjsKetenagakerjaan || '',
      emergencyName: extraData?.emergencyName || '',
      emergencyRelation: extraData?.emergencyRelation || '',
      emergencyPhone: extraData?.emergencyPhone || '',
      bankName: extraData?.bankName || '',
      bankAccountNumber: extraData?.bankAccountNumber || '',
      bankAccountHolder: extraData?.bankAccountHolder || emp?.name || '',
    })
  }, [emp, extraData])

  const flash = (text, type = 'success') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3500)
  }

  const activeDocTypes = useMemo(() => {
    return (docTypes || [])
      .filter(d => d.active !== false)
      .sort((a, b) => Number(Boolean(b.mandatory)) - Number(Boolean(a.mandatory)) || a.name.localeCompare(b.name))
  }, [docTypes])

  const mandatoryDocTypes = useMemo(
    () => activeDocTypes.filter(d => d.mandatory),
    [activeDocTypes]
  )

  const myDocs = useMemo(() => {
    if (!empId) return []
    return (documents || []).filter(d => Number(d.employeeId) === Number(empId))
  }, [documents, empId])

  const personalStats = useMemo(
    () => computePersonalCompletion({ ...emp, ...form }, form),
    [emp, form]
  )

  const mandatoryUploadedCount = useMemo(
    () => mandatoryDocTypes.filter(dt => myDocs.some(d => d.category === dt.name)).length,
    [mandatoryDocTypes, myDocs]
  )
  const docPct = mandatoryDocTypes.length > 0
    ? Math.round((mandatoryUploadedCount / mandatoryDocTypes.length) * 100)
    : 100
  const overallPct = Math.round((personalStats.pct + docPct) / 2)

  const handleSavePersonal = async (e) => {
    e.preventDefault()
    if (!empId) return
    setSaving(true)
    try {
      const empPayload = {
        ktp: form.ktp.trim(),
        phone: form.phone.trim(),
        personalEmail: form.personalEmail.trim(),
        birthPlace: form.birthPlace.trim(),
        birthDate: form.birthDate,
        gender: form.gender,
        maritalStatus: form.maritalStatus,
        address: form.address.trim(),
        city: form.city.trim(),
      }
      const res = await fetch(`/api/employees/${empId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(empPayload),
      })
      if (!res.ok) throw new Error('Gagal menyimpan data ke server')

      if (typeof updateEmployee === 'function') {
        updateEmployee(empId, empPayload)
      }

      saveForEmployee(empId, {
        npwp: form.npwp.trim(),
        bpjsKesehatan: form.bpjsKesehatan.trim(),
        bpjsKetenagakerjaan: form.bpjsKetenagakerjaan.trim(),
        emergencyName: form.emergencyName.trim(),
        emergencyRelation: form.emergencyRelation.trim(),
        emergencyPhone: form.emergencyPhone.trim(),
        bankName: form.bankName.trim(),
        bankAccountNumber: form.bankAccountNumber.trim(),
        bankAccountHolder: form.bankAccountHolder.trim(),
        submittedAt: new Date().toISOString(),
      })

      flash('Form data personal berhasil disimpan.')
    } catch (err) {
      flash(err.message || 'Gagal menyimpan data personal.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const openUploadModal = (docType) => {
    setUploadModalType(docType)
    setUploadForm({
      file: null,
      issuedDate: '',
      effectiveStartDate: '',
      effectiveEndDate: '',
      note: '',
      customFieldValue: '',
      error: '',
    })
  }

  const handleFilePick = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > DOCUMENT_MAX_BYTES) {
      setUploadForm(f => ({ ...f, file: null, error: `Ukuran file maksimal ${formatBytes(DOCUMENT_MAX_BYTES)}` }))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setUploadForm(f => ({
        ...f,
        file: { name: file.name, type: file.type, size: file.size, dataUrl: reader.result },
        error: '',
      }))
    }
    reader.readAsDataURL(file)
  }

  const handleSaveDocument = (e) => {
    e.preventDefault()
    if (!empId || !uploadModalType || !uploadForm.file) {
      setUploadForm(f => ({ ...f, error: 'Silakan pilih file terlebih dahulu.' }))
      return
    }
    addDocument({
      employeeId: empId,
      category: uploadModalType.name,
      fileName: uploadForm.file.name,
      fileType: uploadForm.file.type,
      fileSize: uploadForm.file.size,
      dataUrl: uploadForm.file.dataUrl,
      issuedDate: uploadForm.issuedDate || '',
      effectiveStartDate: uploadForm.effectiveStartDate || '',
      effectiveEndDate: uploadForm.effectiveEndDate || '',
      note: uploadForm.note || '',
      customFieldValue: uploadForm.customFieldValue || '',
      uploadedAt: new Date().toISOString(),
      uploadedBy: currentUser?.id,
      uploadedByName: currentUser?.name || emp?.name || '',
    })
    setUploadModalType(null)
    flash(`Dokumen "${uploadModalType.name}" berhasil diupload.`)
  }

  if (!empId) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-sm text-amber-800">
          Data karyawan belum terhubung dengan akun ini. Silakan hubungi tim HR.
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {toast && (
        <div className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm font-semibold shadow-sm ${
          toast.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header & Overall Progress */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-600">Employee Self Service</p>
            <h1 className="text-2xl font-bold text-gray-900 mt-0.5">Onboarding — Form Personal & Dokumen HR</h1>
            <p className="text-sm text-gray-500 mt-1">
              Lengkapi data diri dan unggah dokumen administratif yang diperlukan oleh tim HR.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {extraData?.verifiedAt && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                <ShieldCheck size={15} />
                Diverifikasi HR ({extraData.verifiedByHr || 'HR'})
              </span>
            )}
            <div className="text-right">
              <div className="text-xs text-gray-500 font-medium">Kelengkapan Total</div>
              <div className="text-2xl font-extrabold text-teal-700">{overallPct}%</div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
              <span>1. Form Data Personal</span>
              <span>{personalStats.filled}/{personalStats.total} field wajib ({personalStats.pct}%)</span>
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full bg-teal-600 transition-all" style={{ width: `${personalStats.pct}%` }} />
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
              <span>2. Dokumen Wajib HR</span>
              <span>{mandatoryUploadedCount}/{mandatoryDocTypes.length} dokumen ({docPct}%)</span>
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-600 transition-all" style={{ width: `${docPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          type="button"
          onClick={() => setActiveTab('personal')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
            activeTab === 'personal'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <User size={16} />
          Form Personal ({personalStats.pct}%)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
            activeTab === 'documents'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <FileText size={16} />
          Dokumen HR ({mandatoryUploadedCount}/{mandatoryDocTypes.length} Wajib)
        </button>
      </div>

      {/* TAB 1: FORM PERSONAL */}
      {activeTab === 'personal' && (
        <form onSubmit={handleSavePersonal} className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-6">
          <div>
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-3">A. Identitas & Kontak Pribadi</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. KTP / NIK Kependudukan *</label>
                <input required value={form.ktp} onChange={e => setForm(f => ({ ...f, ktp: e.target.value }))} placeholder="16 digit NIK KTP" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. HP / WhatsApp *</label>
                <input required value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="08xxxxxxxxxx" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tempat Lahir *</label>
                <input required value={form.birthPlace} onChange={e => setForm(f => ({ ...f, birthPlace: e.target.value }))} placeholder="Jakarta" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Lahir *</label>
                <input type="date" required value={form.birthDate} onChange={e => setForm(f => ({ ...f, birthDate: e.target.value }))} className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Jenis Kelamin *</label>
                <select required value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))} className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:border-teal-500">
                  <option value="">— Pilih —</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Status Pernikahan *</label>
                <select required value={form.maritalStatus} onChange={e => setForm(f => ({ ...f, maritalStatus: e.target.value }))} className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:border-teal-500">
                  <option value="">— Pilih —</option>
                  <option value="Belum Menikah">Belum Menikah</option>
                  <option value="Menikah">Menikah</option>
                  <option value="Cerai">Cerai</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Email Pribadi</label>
                <input type="email" value={form.personalEmail} onChange={e => setForm(f => ({ ...f, personalEmail: e.target.value }))} placeholder="nama@email.com" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Kota / Kabupaten</label>
                <input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} placeholder="Jakarta Utara" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">Alamat Domisili Lengkap *</label>
                <textarea required rows={2} value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Nama jalan, RT/RW, kelurahan, kecamatan" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-3">B. Pajak & BPJS</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. NPWP</label>
                <input value={form.npwp} onChange={e => setForm(f => ({ ...f, npwp: e.target.value }))} placeholder="Opsional jika belum punya" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. BPJS Kesehatan</label>
                <input value={form.bpjsKesehatan} onChange={e => setForm(f => ({ ...f, bpjsKesehatan: e.target.value }))} placeholder="13 digit" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. BPJS Ketenagakerjaan</label>
                <input value={form.bpjsKetenagakerjaan} onChange={e => setForm(f => ({ ...f, bpjsKetenagakerjaan: e.target.value }))} placeholder="11 digit KPJ" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-3">C. Kontak Darurat</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Kontak Darurat *</label>
                <input required value={form.emergencyName} onChange={e => setForm(f => ({ ...f, emergencyName: e.target.value }))} placeholder="Nama keluarga/kerabat" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Hubungan *</label>
                <input required value={form.emergencyRelation} onChange={e => setForm(f => ({ ...f, emergencyRelation: e.target.value }))} placeholder="Orang Tua / Pasangan / Saudara" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">No. HP Kontak Darurat *</label>
                <input required value={form.emergencyPhone} onChange={e => setForm(f => ({ ...f, emergencyPhone: e.target.value }))} placeholder="08xxxxxxxxxx" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-3">D. Rekening Payroll</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Bank *</label>
                <input required value={form.bankName} onChange={e => setForm(f => ({ ...f, bankName: e.target.value }))} placeholder="BCA / Mandiri / BRI" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nomor Rekening *</label>
                <input required value={form.bankAccountNumber} onChange={e => setForm(f => ({ ...f, bankAccountNumber: e.target.value }))} placeholder="Nomor rekening aktif" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Pemilik Rekening *</label>
                <input required value={form.bankAccountHolder} onChange={e => setForm(f => ({ ...f, bankAccountHolder: e.target.value }))} placeholder="Sesuai buku tabungan" className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-teal-500" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan Form Personal'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: DOKUMEN WAJIB HR */}
      {activeTab === 'documents' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900">Daftar Dokumen Persyaratan HR</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Unggah scan/foto dokumen yang jelas (PDF, JPG, PNG, atau Word; maks. 5 MB).
              </p>
            </div>
          </div>

          <div className="divide-y divide-gray-100">
            {activeDocTypes.map(dt => {
              const uploaded = myDocs.filter(d => d.category === dt.name)
              const hasFile = uploaded.length > 0
              return (
                <div key={dt.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/50">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-gray-900">{dt.name}</span>
                      {dt.mandatory ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          Wajib
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          Opsional
                        </span>
                      )}
                      {hasFile ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={12} /> Sudah Diupload
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Belum Ada File
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">{dt.title}</p>

                    {uploaded.map(doc => (
                      <div key={doc.id} className="mt-2 inline-flex items-center gap-2.5 bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-xs mr-2">
                        <FileText size={14} className="text-teal-600" />
                        <span className="font-medium text-gray-800 max-w-[200px] truncate">{doc.fileName}</span>
                        <span className="text-gray-400">({formatBytes(doc.fileSize)})</span>
                        {doc.dataUrl && (
                          <a href={doc.dataUrl} download={doc.fileName} className="text-blue-600 hover:text-blue-700" title="Unduh">
                            <Download size={14} />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteDocument(doc.id)}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer"
                          title="Hapus file"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => openUploadModal(dt)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 text-xs font-semibold flex-shrink-0 transition cursor-pointer"
                  >
                    <Upload size={14} />
                    {hasFile ? 'Tambah / Ganti File' : 'Upload Dokumen'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Modal Upload Dokumen */}
      {uploadModalType && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveDocument} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-gray-900">Upload {uploadModalType.name}</h3>
              <p className="text-xs text-gray-500">{uploadModalType.title}</p>
            </div>

            {uploadForm.error && (
              <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200">{uploadForm.error}</div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Pilih File *</label>
              <input type="file" onChange={handleFilePick} className="w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-teal-50 file:text-teal-700 file:font-semibold hover:file:bg-teal-100" />
              {uploadForm.file && (
                <p className="text-xs text-emerald-700 mt-1 font-medium">
                  Terpilih: {uploadForm.file.name} ({formatBytes(uploadForm.file.size)})
                </p>
              )}
            </div>

            {uploadModalType.fields?.issuedDate && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Terbit</label>
                <input type="date" value={uploadForm.issuedDate} onChange={e => setUploadForm(f => ({ ...f, issuedDate: e.target.value }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
              </div>
            )}

            {uploadModalType.fields?.note && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Catatan</label>
                <input type="text" value={uploadForm.note} onChange={e => setUploadForm(f => ({ ...f, note: e.target.value }))} placeholder="Keterangan tambahan (opsional)" className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setUploadModalType(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                Batal
              </button>
              <button type="submit" className="flex-1 py-2 bg-teal-600 text-white rounded-lg text-xs font-semibold hover:bg-teal-700 cursor-pointer">
                Simpan Dokumen
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
