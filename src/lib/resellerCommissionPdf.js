'use client'

const fmtRp = (val) => `Rp ${Math.round(Number(val || 0)).toLocaleString('id-ID')}`

export async function generateResellerCommissionPdf(report) {
  if (!report) return
  const { default: jsPDF } = await import('jspdf')

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  // Header Box
  doc.setDrawColor(40)
  doc.setLineWidth(0.3)
  doc.rect(10, 10, pageWidth - 20, 18)
  doc.line(75, 10, 75, 28)
  doc.line(205, 10, 205, 28)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(report.companyName || 'PT. RANS KOSMETIKA INDONESIA', 14, 19)
  doc.text('Form Perhitungan Komisi Sales', 140, 20, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`No.         : ${report.docNumber || '-'}`, 209, 15)
  doc.text(`Tgl. terbit : ${report.printDate || '-'}`, 209, 20)
  doc.text(`Periode     : ${report.periodLabel || '-'}`, 209, 25)

  doc.setFontSize(8.5)
  doc.text(`Jenis Dokumen : Pencairan Komisi Sales (${report.department || 'Sales Dept.'})`, 10, 34)
  doc.text(`Nama Sales    : ${report.salesName || '-'}`, 10, 39)
  doc.text(`Target Monthly: ${fmtRp(report.monthlyTarget)}`, 130, 34)
  doc.text(`Rate Komisi   : ${Number(report.commissionRatePct || 0).toFixed(3)}%`, 130, 39)

  // Table columns (total width = 277mm)
  const cols = [
    { label: 'No', w: 9, align: 'center' },
    { label: 'Tgl Order', w: 20, align: 'left' },
    { label: 'Nama Reseller', w: 40, align: 'left' },
    { label: 'No. Sales Order', w: 38, align: 'left' },
    { label: 'Harga/pcs', w: 21, align: 'right' },
    { label: 'Ctn', w: 12, align: 'right' },
    { label: 'Total Pesanan', w: 28, align: 'right' },
    { label: 'Status', w: 14, align: 'center' },
    { label: 'Penc.%', w: 15, align: 'right' },
    { label: 'Sisa / Over', w: 29, align: 'right' },
    { label: 'Comm Paid', w: 24, align: 'right' },
    { label: 'Fee Bulan Ini', w: 21, align: 'right' },
    { label: 'Fin', w: 6, align: 'center' },
  ]

  const drawTableHeader = (yPos) => {
    doc.setFillColor(30, 41, 59)
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    let x = 10
    doc.rect(x, yPos, pageWidth - 20, 7, 'F')
    for (const c of cols) {
      const tx = c.align === 'right' ? x + c.w - 1.5 : c.align === 'center' ? x + c.w / 2 : x + 1.5
      doc.text(c.label, tx, yPos + 4.7, { align: c.align === 'left' ? 'left' : c.align })
      x += c.w
    }
    doc.setTextColor(20, 20, 20)
    return yPos + 7
  }

  let y = drawTableHeader(43)
  const orders = Array.isArray(report.orders) ? report.orders : []

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)

  for (const o of orders) {
    if (y + 6 > pageHeight - 15) {
      doc.addPage()
      y = drawTableHeader(14)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
    }
    const vals = [
      String(o.rowNumber),
      String(o.orderDate || '-').slice(0, 10),
      String(o.resellerName || '-').slice(0, 24),
      String(o.salesOrderNo || '-').slice(0, 22),
      fmtRp(o.unitPrice),
      String(o.cartonQty),
      fmtRp(o.totalOrderAmount),
      o.paymentStatus,
      `${Number(o.achievementPct || 0).toFixed(2)}%`,
      fmtRp(o.remainingTarget),
      o.paymentStatus === 'Paid' ? fmtRp(o.commissionPaid) : '-',
      fmtRp(o.commissionFeeRounded),
      o.financeChecklist ? 'OK' : '-',
    ]
    let x = 10
    doc.setDrawColor(220)
    doc.rect(x, y, pageWidth - 20, 5.5)
    vals.forEach((v, idx) => {
      const c = cols[idx]
      const tx = c.align === 'right' ? x + c.w - 1.5 : c.align === 'center' ? x + c.w / 2 : x + 1.5
      doc.text(String(v), tx, y + 3.8, { align: c.align === 'left' ? 'left' : c.align })
      x += c.w
    })
    y += 5.5
  }

  // Subtotal row
  if (y + 8 > pageHeight - 15) {
    doc.addPage()
    y = 14
  }
  doc.setFillColor(241, 245, 249)
  doc.rect(10, y, pageWidth - 20, 6.5, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.text('Subtotal', 120, y + 4.3, { align: 'right' })
  doc.text(String(report.totalCartons || 0), 148.5, y + 4.3, { align: 'right' })
  doc.text(fmtRp(report.subtotalOrderAmount), 176.5, y + 4.3, { align: 'right' })
  doc.text(`${Number(report.achievementPct || 0).toFixed(2)}%`, 205.5, y + 4.3, { align: 'right' })
  doc.text(fmtRp(report.remainingTarget), 234.5, y + 4.3, { align: 'right' })
  doc.text(fmtRp(report.totalCommissionPaid), 258.5, y + 4.3, { align: 'right' })
  doc.text(fmtRp(report.finalPayoutAmount), 279.5, y + 4.3, { align: 'right' })
  y += 10

  // Bank Transfer & Signature Block
  if (y + 58 > pageHeight - 10) {
    doc.addPage()
    y = 18
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('Informasi Transfer Pencairan Komisi:', 10, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(`Transfer ke Bank       : ${report.bankName || '-'}`, 10, y + 5)
  doc.text(`No. Rekening           : ${report.bankAccountNo || '-'}`, 10, y + 10)
  doc.text(`Nominal Pencairan      : ${fmtRp(report.finalPayoutAmount)}`, 10, y + 15)
  doc.text(`Nama Pemilik Rekening  : ${report.bankAccountName || report.salesName || '-'}`, 10, y + 20)

  const sigY = y + 26
  const boxW = (pageWidth - 20) / 4
  const headers = [
    'Proposed by (Sales Account Mgr)',
    'Approved by (FAT Manager)',
    'Acknowledged by (Direktur Utama)',
    'Notes',
  ]
  const bodies = [
    `${report.proposedBy || report.salesName || '-'}\nTgl: ${report.proposedAt || '-'}`,
    `${report.approvedBy || '-'}\nTgl: ${report.approvedAt || '-'}`,
    `${report.acknowledgedBy || '-'}\nTgl: ${report.acknowledgedAt || '-'}`,
    'Incoming Transfer masuk GMV bulan yang sama. Komisi SO Unpaid dibayar setelah lunas.',
  ]

  doc.setDrawColor(80)
  headers.forEach((h, i) => {
    const bx = 10 + i * boxW
    doc.setFillColor(248, 250, 252)
    doc.rect(bx, sigY, boxW, 7, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.text(h, bx + boxW / 2, sigY + 4.6, { align: 'center' })
    doc.rect(bx, sigY + 7, boxW, 20)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    const lines = doc.splitTextToSize(bodies[i], boxW - 4)
    doc.text(lines, bx + 2, sigY + 13)
  })

  doc.save(
    `Komisi_Reseller_${(report.salesName || 'Sales').replace(/\s+/g, '_')}_${(report.docNumber || '').replace(/[^\w-]/g, '_')}.pdf`
  )
}
