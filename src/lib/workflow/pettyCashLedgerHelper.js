import { prisma } from '@/lib/prisma'

const DEFAULT_FUNDS = [
  {
    department: 'GA',
    departmentLabel: 'General Affairs (GA)',
    plafonAmount: 15000000,
    currentBalance: 15000000,
    totalTopUp: 15000000,
  },
  {
    department: 'SALES',
    departmentLabel: 'Sales Department',
    plafonAmount: 20000000,
    currentBalance: 20000000,
    totalTopUp: 20000000,
  },
]

export async function ensureDefaultFunds() {
  const count = await prisma.pettyCashFund.count()
  if (count > 0) return

  for (const f of DEFAULT_FUNDS) {
    const fund = await prisma.pettyCashFund.create({ data: f })
    await prisma.pettyCashLedger.create({
      data: {
        fundId: fund.id,
        refType: 'TOP_UP',
        refNumber: `INIT-${f.department}`,
        description: `Saldo Awal Petty Cash ${f.departmentLabel}`,
        amount: f.plafonAmount,
        balanceAfter: f.currentBalance,
        actorName: 'System Seed',
      },
    })
  }
}

export async function topUpPettyCashFund({
  department,
  amount,
  description = 'Top-Up Saldo Petty Cash',
  actorName = 'Finance',
}) {
  await ensureDefaultFunds()
  const val = Number(amount)
  if (!val || val <= 0) throw new Error('Nominal top-up harus lebih dari 0')

  return prisma.$transaction(async (tx) => {
    const existing = await tx.pettyCashFund.findUnique({ where: { department } })
    const newBalance = (existing?.currentBalance || 0) + val
    const fund = existing
      ? await tx.pettyCashFund.update({
          where: { department },
          data: {
            currentBalance: { increment: val },
            totalTopUp: { increment: val },
          },
        })
      : await tx.pettyCashFund.create({
          data: {
            department,
            departmentLabel: department,
            plafonAmount: val,
            currentBalance: val,
            totalTopUp: val,
          },
        })

    const ledger = await tx.pettyCashLedger.create({
      data: {
        fundId: fund.id,
        refType: 'TOP_UP',
        refNumber: `TOPUP-${Date.now().toString().slice(-6)}`,
        description,
        amount: val,
        balanceAfter: newBalance,
        actorName,
      },
    })

    return { fund, ledger }
  })
}

export async function creditPettyCashFund({
  department = 'GA',
  refType = 'PETTY_CASH',
  refNumber,
  description,
  amount,
  actorName = 'Finance',
}) {
  await ensureDefaultFunds()
  const val = Math.abs(Number(amount) || 0)
  if (val <= 0) return null

  return prisma.$transaction(async (tx) => {
    let fund = await tx.pettyCashFund.findUnique({ where: { department } })
    if (!fund) {
      fund = await tx.pettyCashFund.create({
        data: {
          department,
          departmentLabel: department,
          plafonAmount: val,
          currentBalance: 0,
        },
      })
    }

    const balanceAfter = fund.currentBalance + val
    const updatedFund = await tx.pettyCashFund.update({
      where: { id: fund.id },
      data: {
        currentBalance: balanceAfter,
        totalTopUp: { increment: val },
      },
    })

    const ledger = await tx.pettyCashLedger.create({
      data: {
        fundId: fund.id,
        refType,
        refNumber,
        description,
        amount: val,
        balanceAfter,
        actorName,
      },
    })

    return { fund: updatedFund, ledger }
  })
}

export async function deductPettyCashFund({
  department = 'GA',
  refType,
  refNumber,
  description,
  amount,
  actorName = 'Finance',
}) {
  await ensureDefaultFunds()
  const val = Math.abs(Number(amount) || 0)
  if (val <= 0) return null

  return prisma.$transaction(async (tx) => {
    let fund = await tx.pettyCashFund.findUnique({ where: { department } })
    if (!fund) {
      fund = await tx.pettyCashFund.create({
        data: {
          department,
          departmentLabel: department,
          plafonAmount: 0,
          currentBalance: 0,
        },
      })
    }

    const balanceAfter = fund.currentBalance - val
    const updatedFund = await tx.pettyCashFund.update({
      where: { id: fund.id },
      data: {
        currentBalance: balanceAfter,
        ...(refType === 'REIMBURSEMENT'
          ? { totalUsedReimbursement: { increment: val } }
          : { totalUsedPettyCash: { increment: val } }),
      },
    })

    const ledger = await tx.pettyCashLedger.create({
      data: {
        fundId: fund.id,
        refType,
        refNumber,
        description,
        amount: -val,
        balanceAfter,
        actorName,
      },
    })

    return { fund: updatedFund, ledger }
  })
}
