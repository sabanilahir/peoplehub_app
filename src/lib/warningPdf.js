// Client-side PDF generator for Teguran & Surat Peringatan (jspdf)
export async function generateWarningPdf({ warning, employeeName, nik, dept, position, company }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const M = 56

  const LEVEL_TITLE = {
    TEGURAN: 'SURAT TEGURAN TERTULIS',
    SP1:     'SURAT PERINGATAN PERTAMA (SP-1)',
    SP2:     'SURAT PERINGATAN KEDUA (SP-2)',
    SP3:     'SURAT PERINGATAN KETIGA (SP-3)',
    SPPT:    'SURAT PERINGATAN PERTAMA DAN TERAKHIR',
  }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
  doc.text((company || 'PERUSAHAAN').toUpperCase(), w / 2, M, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110)
  doc.text('Human Resources Department', w / 2, M + 15, { align: 'center' })
  doc.setDrawColor(180); doc.line(M, M + 25, w - M, M + 25)
  doc.setTextColor(20)

  let y = M + 56
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
  doc.text(LEVEL_TITLE[warning.level] || 'SURAT PERINGATAN', w / 2, y, { align: 'center' })
  y += 16
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  doc.text(`No: ${warning.letterNumber}`, w / 2, y, { align: 'center' })
  y += 32

  doc.setFontSize(10.5)
  doc.text('Yang bertanda tangan di bawah ini memberikan sanksi disiplin kepada karyawan:', M, y)
  y += 22

  const info = [
    ['Nama', employeeName || '-'],
    ['NIK', nik || '-'],
    ['Departemen / Jabatan', `${dept || '-'} / ${position || '-'}`],
    ['Dasar Aturan', `${warning.pasal || '-'} (${warning.ruleCode || '-'})`],
    ['Masa Berlaku', `${warning.issuedDate} s/d ${warning.validUntil}`],
  ]
  info.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold'); doc.text(k, M + 8, y)
    doc.setFont('helvetica', 'normal'); doc.text(`: ${v}`, M + 140, y)
    y += 18
  })
  y += 12

  doc.setFont('helvetica', 'bold'); doc.text('Bentuk Pelanggaran:', M, y); y += 16
  doc.setFont('helvetica', 'normal')
  const detailText = `${warning.violationTitle}\n${warning.violationDetail || ''}${warning.notes ? `\nCatatan: ${warning.notes}` : ''}`
  const lines = doc.splitTextToSize(detailText.trim(), w - 2 * M)
  doc.text(lines, M, y, { lineHeightFactor: 1.45 })
  y += lines.length * 16 + 20

  const closing = 'Surat ini berlaku sesuai masa berlaku yang tercantum di atas. Apabila yang bersangkutan kembali melakukan pelanggaran selama masa berlaku ini, maka Perusahaan dapat menjatuhkan sanksi lanjutan sesuai Peraturan Perusahaan yang berlaku.'
  const closingLines = doc.splitTextToSize(closing, w - 2 * M)
  doc.text(closingLines, M, y, { lineHeightFactor: 1.45 })
  y += closingLines.length * 16 + 44

  doc.text(`Diterbitkan tanggal ${warning.issuedDate}`, M, y); y += 22
  doc.text('Diterbitkan Oleh,', M, y)
  doc.text('Diterima Oleh Karyawan,', w - M - 150, y)
  y += 64
  doc.setFont('helvetica', 'bold')
  doc.text(warning.issuedByName || 'HR / Atasan', M, y)
  doc.text(employeeName || 'Karyawan', w - M - 150, y)

  doc.save(`${warning.letterNumber.replace(/\//g, '-')}-${(employeeName || 'karyawan').replace(/\s+/g, '_')}.pdf`)
}
