import {
  OVERTIME_REQUEST_BPMN_XML,
  DEFAULT_OVERTIME_FORMS,
} from '@/lib/flowable/definitions/overtimeRequestBpmn'
import {
  PETTY_CASH_BPMN_XML,
  DEFAULT_PETTY_CASH_FORMS,
} from '@/lib/flowable/definitions/pettyCashRequestBpmn'
import {
  REIMBURSEMENT_BPMN_XML,
  DEFAULT_REIMBURSEMENT_BPM_FORMS,
} from '@/lib/flowable/definitions/reimbursementRequestBpmn'
import {
  MANPOWER_REQUEST_BPMN_XML,
  DEFAULT_MANPOWER_FORMS,
} from '@/lib/flowable/definitions/manpowerRequestBpmn'

export const DEFAULT_WORKFLOW_DEFINITIONS = [
  {
    key: 'overtime-request-process',
    name: 'Persetujuan Lembur Karyawan',
    xml: OVERTIME_REQUEST_BPMN_XML,
    forms: DEFAULT_OVERTIME_FORMS,
    description:
      'Alur persetujuan lembur karyawan oleh Atasan Langsung (MSS) dan Verifikasi HR Payroll (HO Calculator & Odoo).',
  },
  {
    key: 'petty-cash-process',
    name: 'Pengajuan & Approval Petty Cash (GA & Sales)',
    xml: PETTY_CASH_BPMN_XML,
    forms: DEFAULT_PETTY_CASH_FORMS,
    description:
      'Workflow pengajuan pengisian kas kecil operasional GA (Servis Mobil, Bayar Jasa/Orang) dan Sales Dept dengan penambahan saldo otomatis.',
  },
  {
    key: 'reimbursement-process',
    name: 'Klaim & Approval Reimbursement (Potong Saldo)',
    xml: REIMBURSEMENT_BPMN_XML,
    forms: DEFAULT_REIMBURSEMENT_BPM_FORMS,
    description:
      'Workflow klaim reimbursement karyawan yang terhubung ke pengurangan pemakaian saldo Petty Cash GA/Sales.',
  },
  {
    key: 'manpower-request-process',
    name: 'Permintaan SDM (Manpower Request)',
    xml: MANPOWER_REQUEST_BPMN_XML,
    forms: DEFAULT_MANPOWER_FORMS,
    description:
      'Workflow pengajuan penambahan atau penggantian SDM lintas divisi (Div/Dept Head -> HRD/TA -> Director).',
  },
]
