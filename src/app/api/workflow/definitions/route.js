import { NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'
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

const prisma = new PrismaClient()

const DEFAULT_DEFINITIONS = [
  {
    key: 'overtime-request-process',
    name: 'Persetujuan Lembur Karyawan',
    xml: OVERTIME_REQUEST_BPMN_XML,
    forms: DEFAULT_OVERTIME_FORMS,
    description: 'Alur persetujuan lembur karyawan oleh Atasan Langsung (MSS) dan Verifikasi HR Payroll (HO Calculator & Odoo).',
  },
  {
    key: 'petty-cash-process',
    name: 'Pengajuan & Approval Petty Cash (GA & Sales)',
    xml: PETTY_CASH_BPMN_XML,
    forms: DEFAULT_PETTY_CASH_FORMS,
    description: 'Workflow pengajuan kas kecil operasional GA (Servis Mobil, Bayar Jasa/Orang) dan Sales Dept dengan pemotongan saldo otomatis.',
  },
  {
    key: 'reimbursement-process',
    name: 'Klaim & Approval Reimbursement (Potong Saldo)',
    xml: REIMBURSEMENT_BPMN_XML,
    forms: DEFAULT_REIMBURSEMENT_BPM_FORMS,
    description: 'Workflow klaim reimbursement karyawan yang terhubung ke pengurangan pemakaian saldo Petty Cash GA/Sales.',
  },
  {
    key: 'manpower-request-process',
    name: 'Permintaan SDM (Manpower Request)',
    xml: MANPOWER_REQUEST_BPMN_XML,
    forms: DEFAULT_MANPOWER_FORMS,
    description: 'Workflow pengajuan penambahan atau penggantian SDM lintas divisi (Div/Dept Head -> HRD/TA -> Director).',
  },
]

export async function GET() {
  try {
    for (const def of DEFAULT_DEFINITIONS) {
      const existing = await prisma.workflowDefinition.findFirst({
        where: { key: def.key },
      })
      if (!existing) {
        await prisma.workflowDefinition.create({
          data: {
            name: def.name,
            key: def.key,
            xml: def.xml,
            forms: def.forms,
            description: def.description,
            active: true,
          },
        })
      } else if (!existing.forms || !existing.xml?.includes('BPMNEdge')) {
        await prisma.workflowDefinition.update({
          where: { id: existing.id },
          data: {
            ...(!existing.forms ? { forms: def.forms } : {}),
            ...(!existing.xml?.includes('BPMNEdge') ? { xml: def.xml } : {}),
          },
        })
      }
    }

    const definitions = await prisma.workflowDefinition.findMany({
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({
      success: true,
      data: definitions,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

export async function POST(request) {
  try {
    const body = await request.json()
    const { name, key, xml, description, forms } = body

    if (!name || !xml) {
      return NextResponse.json(
        { success: false, error: 'name and xml are required' },
        { status: 400 }
      )
    }

    // Generate key from name if not provided
    const workflowKey = key || name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')

    // Check if key already exists
    const existing = await prisma.workflowDefinition.findFirst({
      where: { key: workflowKey }
    })

    let definition
    if (existing) {
      definition = await prisma.workflowDefinition.update({
        where: { id: existing.id },
        data: {
          name,
          xml,
          forms: forms !== undefined ? forms : existing.forms,
          description: description !== undefined ? description : existing.description,
          updatedAt: new Date(),
        }
      })
    } else {
      definition = await prisma.workflowDefinition.create({
        data: {
          name,
          key: workflowKey,
          xml,
          forms: forms || null,
          description: description || '',
          active: true
        }
      })
    }

    return NextResponse.json({
      success: true,
      data: definition,
      message: existing ? 'Workflow definition updated' : 'Workflow definition created'
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
