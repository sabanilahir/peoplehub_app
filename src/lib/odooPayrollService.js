// src/lib/odooPayrollService.js
import { prisma } from './prisma.js'
import {
  getSalaryBreakdownConfig,
  getEmployeeAllowanceOverrides,
  calculateSalaryBreakdown,
  resolveOdooStructureId,
  REGULAR_PAY_SAN_STRUCTURE_NAME,
} from './odooWageService.js'
import { getWorkingDaysFromDb, calculateWorkingDays } from './workdayCalculator.js'
import { resolveEmployeeOvertimeRate } from './hoPayrollEngine.js'

function getVariableEarningsKey(dateFrom, dateTo) {
  return `payroll_variable_earnings_${dateFrom}_${dateTo}`
}

export async function getVariableEarnings(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) return {}
  try {
    const row = await prisma.appState.findUnique({
      where: { key: getVariableEarningsKey(dateFrom, dateTo) },
    })
    if (row?.value) {
      const parsed = JSON.parse(row.value)
      return parsed && typeof parsed === 'object' ? parsed : {}
    }
  } catch (err) {
    console.warn('[Variable Earnings] Failed to read:', err.message)
  }
  return {}
}

export async function upsertVariableEarning({
  dateFrom,
  dateTo,
  empId,
  cateringAmount = 0,
  thrAmount = 0,
  otherAmount = 0,
}) {
  const key = getVariableEarningsKey(dateFrom, dateTo)
  const existing = await getVariableEarnings(dateFrom, dateTo)
  const next = {
    ...existing,
    [String(empId)]: {
      cateringAmount: Math.max(0, Math.round(Number(cateringAmount) || 0)),
      thrAmount: Math.max(0, Math.round(Number(thrAmount) || 0)),
      otherAmount: Math.max(0, Math.round(Number(otherAmount) || 0)),
      updatedAt: new Date().toISOString(),
    },
  }
  await prisma.appState.upsert({
    where: { key },
    create: { key, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  })
  return next[String(empId)]
}

function findOdooInputType(inputTypes, candidates = [], fallbackId = null) {
  const normalize = (str) => String(str || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  for (const cand of candidates) {
    const normCand = normalize(cand)
    const hit = inputTypes.find(
      (t) => normalize(t.code) === normCand || normalize(t.name) === normCand
    )
    if (hit) return hit.id
  }
  return fallbackId
}

/**
 * Menghitung rentang tanggal cut-off presensi (26 bulan lalu s/d 25 bulan berjalan)
 * @param {string|Date} [dateRef] - Tanggal acuan (default hari ini)
 * @returns {{ dateFrom: string, dateTo: string, label: string }}
 */
export function getCutoffDateRange(dateRef) {
  const d = dateRef ? new Date(dateRef) : new Date()
  const year = d.getFullYear()
  const month = d.getMonth() // 0-11
  const day = d.getDate()

  let startYear, startMonth, endYear, endMonth

  if (day >= 26) {
    // Sedang berada di siklus berjalan menuju tanggal 25 bulan depan
    startYear = year
    startMonth = month
    const nextDate = new Date(year, month + 1, 1)
    endYear = nextDate.getFullYear()
    endMonth = nextDate.getMonth()
  } else {
    // Sedang berada sebelum tanggal 26, berarti cut-off saat ini adalah 26 bulan lalu s/d 25 bulan ini
    const prevDate = new Date(year, month - 1, 1)
    startYear = prevDate.getFullYear()
    startMonth = prevDate.getMonth()
    endYear = year
    endMonth = month
  }

  const pad = (n) => String(n).padStart(2, '0')
  const dateFrom = `${startYear}-${pad(startMonth + 1)}-26`
  const dateTo = `${endYear}-${pad(endMonth + 1)}-25`

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]

  const label = `26 ${monthNames[startMonth]} ${startYear} - 25 ${monthNames[endMonth]} ${endYear}`

  return { dateFrom, dateTo, label, periodKey: `${endYear}-${pad(endMonth + 1)}` }
}

/**
 * Mengambil dan mengagregasi data presensi cut-off untuk seluruh karyawan
 */
export async function aggregateCutoffAttendance({ dateFrom, dateTo }) {
  // 1. Ambil seluruh karyawan aktif (termasuk joinDate & endDate untuk prorata)
  const employees = await prisma.employee.findMany({
    where: { status: 'Active' },
    select: {
      id: true,
      odoo_id: true,
      nik: true,
      name: true,
      dept: true,
      location: true,
      workLocationCode: true,
      salary: true,
      joinDate: true,
      endDate: true,
    },
    orderBy: { name: 'asc' },
  })

  // 2. Hitung hari kerja efektif cut-off untuk HO (default)
  const hoWorkDayInfo = await getWorkingDaysFromDb({
    startDate: dateFrom,
    endDate: dateTo,
    workLocationCode: 'ho',
  }).catch(() => ({ workingDays: 22, holidays: [] }))
  const defaultWorkingDays = hoWorkDayInfo.workingDays || 22

  // 3. Ambil seluruh record presensi dalam rentang tanggal cut-off
  const attendances = await prisma.attendance.findMany({
    where: {
      date: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    orderBy: { date: 'asc' },
  })

  // 4. Ambil seluruh record lembur yang Approved dalam periode cut-off
  const overtimes = await prisma.overtimeRecord.findMany({
    where: {
      date: { gte: dateFrom, lte: dateTo },
      status: 'Approved',
    },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  }).catch(() => [])

  // 5. Ambil seluruh permohonan cuti / izin yang Approved yang beririsan dengan periode cut-off
  const leaves = await prisma.leave.findMany({
    where: {
      status: 'Approved',
      startDate: { lte: dateTo },
      endDate: { gte: dateFrom },
    },
    include: {
      user: { select: { id: true, employeeId: true } },
      leaveType: true,
    },
  }).catch(() => [])

  // 6. Ambil konfigurasi reward per lokasi dari workLocationConfig
  const configs = await prisma.workLocationConfig.findMany({ where: { active: true } })
  const configMap = new Map(configs.map((c) => [c.locationCode, c]))
  const hoConfig = configs.find((c) => c.locationCode === 'ho') || configs[0]

  // 6b. Ambil konfigurasi rasio gaji, override tunjangan, dan variable earnings periode ini
  const salaryConfig = await getSalaryBreakdownConfig()
  const overrides = await getEmployeeAllowanceOverrides() || {}
  const variableEarningsMap = await getVariableEarnings(dateFrom, dateTo)

  // Kelompokkan presensi per empId
  const attByEmp = new Map()
  for (const att of attendances) {
    if (!attByEmp.has(att.empId)) {
      attByEmp.set(att.empId, [])
    }
    attByEmp.get(att.empId).push(att)
  }

  // Kelompokkan lembur per empId
  const otByEmp = new Map()
  for (const ot of overtimes) {
    if (!otByEmp.has(ot.empId)) {
      otByEmp.set(ot.empId, [])
    }
    otByEmp.get(ot.empId).push(ot)
  }

  // Kelompokkan leave per empId (link melalui userId atau user.employeeId)
  const leavesByEmp = new Map()
  for (const lv of leaves) {
    const eId = lv.user?.employeeId || lv.userId
    if (!leavesByEmp.has(eId)) {
      leavesByEmp.set(eId, [])
    }
    leavesByEmp.get(eId).push(lv)
  }

  // 7. Hitung rekap komprehensif per karyawan
  const summaryList = employees.map((emp) => {
    const records = attByEmp.get(emp.id) || []
    let presentDays = 0
    let lateDays = 0
    let lateMinutes = 0
    let totalPenalty = 0
    let halfDayCutCount = 0
    let absentDays = 0
    let leaveDays = 0

    records.forEach((r) => {
      if (r.status === 'Present') presentDays++
      else if (r.status === 'Late') {
        lateDays++
        lateMinutes += Number(r.lateMinutes) || 0
        totalPenalty += Number(r.penaltyAmount) || 0
        if (r.note && r.note.toLowerCase().includes('setengah hari')) {
          halfDayCutCount++
        }
      } else if (r.status === 'Absent') absentDays++
      else if (r.status === 'Leave') leaveDays++
    })

    // Hitung reward kehadiran (syarat: tidak ada telat, tidak ada absent, tidak ada leave)
    const locCode = emp.workLocationCode || 'ho'
    const locConf = configMap.get(locCode) || hoConfig
    const rewardBase = locConf ? Number(locConf.rewardAmount) || 0 : 0
    let isEligibleReward = false
    let rewardAmount = 0

    if (records.length > 0 && rewardBase > 0) {
      if (lateDays === 0 && absentDays === 0 && leaveDays === 0) {
        isEligibleReward = true
        rewardAmount = rewardBase
      }
    }

    // Hitung breakdown komponen gaji (Basic 75%, Transport 15%, NPA 10%)
    const empOverride = overrides[emp.id] || overrides[String(emp.id)] || null
    const wageInput = emp.salary
    const breakdown = calculateSalaryBreakdown(
      wageInput,
      salaryConfig,
      {
        locationCode: locCode,
        employeeOverride: empOverride,
      }
    )

    const workingDays = defaultWorkingDays

    // A. Hitung Lembur (Overtime)
    const empOts = otByEmp.get(emp.id) || []
    let overtimeHours = 0
    let overtimeAmount = 0
    for (const ot of empOts) {
      const hours = Number(ot.totalHours) || 0
      overtimeHours += hours
      if (ot.totalFee && ot.totalFee > 0) {
        overtimeAmount += ot.totalFee
      } else {
        const rateInfo = resolveEmployeeOvertimeRate({
          employee: emp,
          date: ot.date,
          workingDays,
        })
        overtimeAmount += Math.round((rateInfo.exactHourlyRate || rateInfo.hourlyRate) * hours)
      }
    }

    // B. Hitung Cuti & Potongan Absen Sesuai Aturan HO / Kalkulator
    const empLvs = leavesByEmp.get(emp.id) || []
    let halfDayCount = 0
    let sickDays = 0
    let unpaidDays = 0

    empLvs.forEach((lv) => {
      const typeLower = (lv.typeName || lv.leaveType?.name || '').toLowerCase()
      const days = Number(lv.days) || 1
      if (typeLower.includes('setengah')) {
        halfDayCount += days
      } else if (typeLower.includes('sakit')) {
        const hasDoc = Boolean(lv.attachment && String(lv.attachment).trim().length > 0)
        if (hasDoc) {
          sickDays += days
        } else {
          // Sakit tanpa surat dokter yang sah dialihkan jadi Unpaid Leave
          unpaidDays += days
        }
      } else if (typeLower.includes('unpaid') || typeLower.includes('potong gaji')) {
        unpaidDays += days
      }
    })

    // Pertimbangkan potongan setengah hari dari catatan presensi jika lebih besar
    if (halfDayCutCount > halfDayCount) {
      halfDayCount = halfDayCutCount
    }

    // Aturan 2: Potongan Setengah Hari = (Gross / workingDays) / 2
    const halfDayDeduction = workingDays > 0 ? Math.round(((breakdown.grossSalary / workingDays) / 2) * halfDayCount) : 0

    // Aturan 3: Potongan Cuti Sakit = HANYA memotong prorata Tunjangan Kehadiran / Tunjangan yang ditandai isSickDeductible
    const sickDeductibleBase = breakdown.sickDeductibleTotal ?? breakdown.transportAllowance ?? 0
    const sickLeaveDeduction = workingDays > 0 ? Math.round((sickDeductibleBase / workingDays) * sickDays) : 0

    // Aturan 4: Potongan Unpaid Leave = Gross / workingDays
    const unpaidLeaveDeduction = workingDays > 0 ? Math.round((breakdown.grossSalary / workingDays) * unpaidDays) : 0

    const totalLeaveDeductions = halfDayDeduction + sickLeaveDeduction + unpaidLeaveDeduction

    // C. Aturan 5 & 6: Prorata Join / Resign Tengah Bulan
    let isProrated = false
    let prorateReason = null
    let activeWorkingDays = workingDays
    let proratedBaseGross = breakdown.grossSalary

    if (emp.joinDate && emp.joinDate >= dateFrom && emp.joinDate <= dateTo) {
      isProrated = true
      prorateReason = 'New Joiner (Join Tengah Bulan)'
      const joinDaysInfo = calculateWorkingDays({
        startDate: emp.joinDate,
        endDate: dateTo,
        workLocationCode: locCode,
        holidays: hoWorkDayInfo.holidays || [],
      })
      activeWorkingDays = joinDaysInfo.workingDays || 0
      if (workingDays > 0) {
        proratedBaseGross = Math.round((breakdown.grossSalary / workingDays) * activeWorkingDays)
      }
    } else if (emp.endDate && emp.endDate >= dateFrom && emp.endDate <= dateTo) {
      isProrated = true
      prorateReason = 'Resignation (Resign Tengah Bulan)'
      const resignDaysInfo = calculateWorkingDays({
        startDate: dateFrom,
        endDate: emp.endDate,
        workLocationCode: locCode,
        holidays: hoWorkDayInfo.holidays || [],
      })
      activeWorkingDays = resignDaysInfo.workingDays || 0
      if (workingDays > 0) {
        proratedBaseGross = Math.round((breakdown.grossSalary / workingDays) * activeWorkingDays)
      }
    }

    // D. Variable Earnings Periode (Catering, THR/Bonus, Other) & Subtotal (A) Monetary Earnings
    const varEarn = variableEarningsMap[emp.id] || variableEarningsMap[String(emp.id)] || {}
    const cateringAmount = Math.max(0, Math.round(Number(varEarn.cateringAmount) || 0))
    const thrAmount = Math.max(0, Math.round(Number(varEarn.thrAmount) || 0))
    const otherAmount = Math.max(0, Math.round(Number(varEarn.otherAmount) || 0))

    const baseSalaryForNet = isProrated ? proratedBaseGross : breakdown.grossSalary
    const subtotalA = baseSalaryForNet + rewardAmount + overtimeAmount + cateringAmount + thrAmount + otherAmount
    const netSalaryEstimate = Math.max(0, subtotalA - totalPenalty - totalLeaveDeductions)

    return {
      empId: emp.id,
      odoo_id: emp.odoo_id ? Number(emp.odoo_id) : null,
      hasOdoo: !!emp.odoo_id,
      nik: emp.nik,
      name: emp.name,
      dept: emp.dept || 'General',
      location: emp.location || 'Head Office',
      locationCode: locCode,
      dateFrom,
      dateTo,
      workingDays,
      // Gaji & Tunjangan
      salary: Number(emp.salary) || 0,
      basicSalary: breakdown.basicSalary,
      transportAllowance: breakdown.transportAllowance,
      nonPermanentAllowance: breakdown.nonPermanentAllowance,
      kpiAllowance: breakdown.kpiAllowance, // alias
      grossSalary: breakdown.grossSalary,
      enableTransport: breakdown.enableTransport,
      enableNonPermanent: breakdown.enableNonPermanent,
      enableKpi: breakdown.enableKpi, // alias
      isOverridden: breakdown.isOverridden,
      items: breakdown.items,
      components: breakdown.components,
      sickDeductibleTotal: breakdown.sickDeductibleTotal,
      // Prorata
      isProrated,
      prorateReason,
      activeWorkingDays,
      proratedBaseGross,
      // Presensi & Denda
      attendanceCount: records.length,
      presentDays,
      lateDays,
      lateMinutes,
      totalPenalty,
      halfDayCutCount,
      absentDays,
      leaveDays,
      isEligibleReward,
      rewardAmount,
      // Lembur (Overtime)
      overtimeHours: Math.round(overtimeHours * 100) / 100,
      overtimeAmount,
      // Monetary Earnings Tambahan & Subtotal (A)
      cateringAmount,
      thrAmount,
      otherAmount,
      subtotalA,
      // Potongan Cuti / Absen
      halfDayCount,
      halfDayDeduction,
      sickDays,
      sickLeaveDeduction,
      unpaidDays,
      unpaidLeaveDeduction,
      totalLeaveDeductions,
      // Estimasi Gaji Bersih
      netSalaryEstimate,
    }
  })

  return summaryList
}

/**
 * Mengirim data items payroll (denda keterlambatan & reward) ke Odoo ERP
 */
export async function syncCutoffToOdoo({
  dateFrom,
  dateTo,
  employeeIds,
  dryRun = false,
  onlyUpdateExistingDraft = true,
}) {
  // 1. Ambil pengaturan Odoo
  const s = await prisma.odooSettings.findFirst()
  if (!s || !s.url || !s.db || !s.user || !s.apiKey) {
    throw new Error('Kredensial Odoo belum dikonfigurasi di OdooSettings.')
  }

  const baseUrl = s.url.replace(/\/$/, '').replace(/\/odoo$/, '')
  const jsonRpcUrl = `${baseUrl}/jsonrpc`

  // 2. Authenticate ke Odoo
  const authRes = await fetch(jsonRpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'call',
      params: { service: 'common', method: 'authenticate', args: [s.db, s.user, s.apiKey, {}] },
      id: 1,
    }),
  })
  const authData = await authRes.json()
  const uid = authData.result
  if (!uid) {
    throw new Error(`Autentikasi Odoo gagal: ${authData.error?.data?.message || authData.error?.message || 'Invalid credentials'}`)
  }

  // 3. Ambil data agregasi presensi cut-off
  let summary = await aggregateCutoffAttendance({ dateFrom, dateTo })

  if (Array.isArray(employeeIds) && employeeIds.length > 0) {
    const idSet = new Set(employeeIds.map(Number))
    summary = summary.filter((item) => idSet.has(item.empId))
  }

  // Filter hanya karyawan yang memiliki odoo_id
  const syncableEmployees = summary.filter((item) => item.odoo_id)

  if (dryRun) {
    return {
      success: true,
      dryRun: true,
      dateFrom,
      dateTo,
      totalEmployees: summary.length,
      syncableEmployees: syncableEmployees.length,
      details: syncableEmployees,
    }
  }

  // 4. Resolve Structure "Indonesia: Regular Pay-SAN" & Input Types di Odoo
  const salaryConfig = await getSalaryBreakdownConfig()
  const targetStructId = await resolveOdooStructureId({
    jsonRpcUrl,
    db: s.db,
    uid,
    apiKey: s.apiKey,
    structureName: REGULAR_PAY_SAN_STRUCTURE_NAME,
    fallbackId: 6,
  })

  const inputTypeRes = await fetch(jsonRpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'call',
      params: {
        service: 'object',
        method: 'execute_kw',
        args: [s.db, uid, s.apiKey, 'hr.payslip.input.type', 'search_read', [[]], { fields: ['id', 'name', 'code'] }],
      },
      id: 2,
    }),
  })
  const inputTypes = (await inputTypeRes.json()).result || []

  const dedTypeId = findOdooInputType(inputTypes, ['late', 'ded_abs', 'deduction'], 29)
  const reimbTypeId = findOdooInputType(inputTypes, ['attendance_reward', 'attendance reward', 'reimbursement'], 20)
  const transportTypeId = findOdooInputType(inputTypes, ['transport', 'transport_alw', 'transport allowance'], 12)
  const npaTypeId = findOdooInputType(inputTypes, ['non_permanent_allowance', 'non permanent allowance', 'npa'], 19)
  const overtimeTypeId = findOdooInputType(inputTypes, ['overtime'], 21)
  const cateringTypeId = findOdooInputType(inputTypes, ['catering'], 22)
  const thrTypeId = findOdooInputType(inputTypes, ['thr', 'thr/bonus'], 18)
  const otherTypeId = findOdooInputType(inputTypes, ['other', 'other_alw'], 23)
  const halfLeaveTypeId = findOdooInputType(inputTypes, ['half_leave', 'half leave'], 28)
  const sickLeaveTypeId = findOdooInputType(inputTypes, ['sick_leave', 'sick leave'], 26)
  const leaveTypeId = findOdooInputType(inputTypes, ['leave'], 27)

  // List ID tipe input yang dikelola PeopleHub (mencakup seluruh komponen aktif Structure Regular Pay-SAN)
  const dynamicInputTypeIds = (salaryConfig.components || [])
    .filter((c) => !c.isBase)
    .map((c) => findOdooInputType(inputTypes, [c.odooInputCode, c.odooRuleCode, c.code, c.name], null))
    .filter(Boolean)

  const managedInputTypeIds = Array.from(
    new Set([
      dedTypeId,
      reimbTypeId,
      transportTypeId,
      npaTypeId,
      overtimeTypeId,
      cateringTypeId,
      thrTypeId,
      otherTypeId,
      halfLeaveTypeId,
      sickLeaveTypeId,
      leaveTypeId,
      13, // legacy KPI / INSENTIF id
      ...dynamicInputTypeIds,
    ].filter(Boolean))
  )

  // 5. Pay Run Batch (hr.payslip.run) - dibuat jika ada slip baru yang perlu dibuat
  const runName = `Pay Run Cut-off ${dateFrom} s/d ${dateTo}`
  let runId = null

  const getOrCreateRunId = async () => {
    if (runId) return runId
    const existingRunRes = await fetch(jsonRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'call',
        params: {
          service: 'object',
          method: 'execute_kw',
          args: [
            s.db, uid, s.apiKey, 'hr.payslip.run', 'search_read',
            [[['date_start', '<=', dateTo], ['date_end', '>=', dateFrom]]],
            { fields: ['id', 'name', 'state'], limit: 1 },
          ],
        },
        id: 3,
      }),
    })
    const existingRuns = (await existingRunRes.json()).result || []
    if (existingRuns.length > 0) {
      runId = existingRuns[0].id
    } else {
      const createRunRes = await fetch(jsonRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'call',
          params: {
            service: 'object',
            method: 'execute_kw',
            args: [
              s.db, uid, s.apiKey, 'hr.payslip.run', 'create',
              [{
                name: runName,
                date_start: dateFrom,
                date_end: dateTo,
                structure_id: 6,
              }],
            ],
          },
          id: 4,
        }),
      })
      runId = (await createRunRes.json()).result
    }
    return runId
  }

  // 6. Sinkronkan masing-masing karyawan ke hr.payslip & hr.payslip.input
  const results = []
  let successCount = 0
  let skippedCount = 0
  let failedCount = 0

  for (const emp of syncableEmployees) {
    try {
      const odooEmpId = emp.odoo_id
      const hasDenda = emp.totalPenalty > 0
      const hasReward = emp.rewardAmount > 0

      // Smart Search: Cari slip gaji karyawan di Odoo yang beririsan dengan periode cut-off
      const slipRes = await fetch(jsonRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'call',
          params: {
            service: 'object',
            method: 'execute_kw',
            args: [
              s.db, uid, s.apiKey, 'hr.payslip', 'search_read',
              [[
                ['employee_id', '=', odooEmpId],
                ['date_from', '<=', dateTo],
                ['date_to', '>=', dateFrom],
              ]],
              { fields: ['id', 'name', 'state', 'input_line_ids'], order: 'id desc', limit: 5 },
            ],
          },
          id: 5,
        }),
      })
      const slips = (await slipRes.json()).result || []

      // Prioritaskan slip berstatus draft jika ada
      let targetSlip = slips.find((sl) => sl.state === 'draft') || slips[0] || null

      if (!targetSlip) {
        if (onlyUpdateExistingDraft) {
          skippedCount++
          results.push({
            empId: emp.empId,
            name: emp.name,
            odoo_id: odooEmpId,
            status: 'pending_draft',
            message: 'Draft slip gaji belum dibuat di Odoo untuk periode ini. Silakan buat draft payslip / batch run di Odoo terlebih dahulu.',
          })
          continue
        } else {
          // Buat draft payslip baru jika diperbolehkan
          const activeRunId = await getOrCreateRunId()
          const slipName = `Salary Slip - ${emp.name} - Cutoff ${dateFrom} - ${dateTo}`
          const createSlipRes = await fetch(jsonRpcUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              method: 'call',
              params: {
                service: 'object',
                method: 'execute_kw',
                args: [
                  s.db, uid, s.apiKey, 'hr.payslip', 'create',
                  [{
                    name: slipName,
                    employee_id: odooEmpId,
                    date_from: dateFrom,
                    date_to: dateTo,
                    struct_id: targetStructId,
                    payslip_run_id: activeRunId || false,
                  }],
                ],
              },
              id: 6,
            }),
          })
          const slipCreateData = await createSlipRes.json()
          const newId = slipCreateData.result
          if (newId) {
            targetSlip = { id: newId, name: slipName, state: 'draft' }
          }
        }
      }

      if (!targetSlip) {
        failedCount++
        results.push({
          empId: emp.empId,
          name: emp.name,
          odoo_id: odooEmpId,
          status: 'failed',
          message: 'Gagal membuat/menemukan hr.payslip di Odoo',
        })
        continue
      }

      // Proteksi Status: Jika slip gaji di Odoo sudah final (validated / paid / done)
      if (['validated', 'done', 'paid'].includes(targetSlip.state)) {
        skippedCount++
        results.push({
          empId: emp.empId,
          name: emp.name,
          odoo_id: odooEmpId,
          payslipId: targetSlip.id,
          status: 'locked',
          message: `Slip gaji #${targetSlip.id} (${targetSlip.name}) di Odoo sudah final (${targetSlip.state}). Tidak dapat diubah.`,
        })
        continue
      }

      const payslipId = targetSlip.id

      // Bersihkan input denda presensi lama pada payslip ini agar tidak double count
      const oldInputsRes = await fetch(jsonRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'call',
          params: {
            service: 'object',
            method: 'execute_kw',
            args: [
              s.db, uid, s.apiKey, 'hr.payslip.input', 'search_read',
              [[
                ['payslip_id', '=', payslipId],
                ['input_type_id', 'in', managedInputTypeIds],
              ]],
              { fields: ['id'] },
            ],
          },
          id: 7,
        }),
      })
      const oldInputs = (await oldInputsRes.json()).result || []
      if (oldInputs.length > 0) {
        const delIds = oldInputs.map((x) => x.id)
        await fetch(jsonRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            method: 'call',
            params: {
              service: 'object',
              method: 'execute_kw',
              args: [s.db, uid, s.apiKey, 'hr.payslip.input', 'unlink', [delIds]],
            },
            id: 8,
          }),
        })
      }

      // Masukkan item payroll baru ke hr.payslip.input
      const newInputs = []

      // 1. Denda Keterlambatan Presensi (Late)
      if (emp.totalPenalty > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: dedTypeId,
          name: 'Late',
          amount: emp.totalPenalty,
        })
      }

      // 2. Reward Kehadiran Penuh (Attendance Reward)
      if (emp.rewardAmount > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: reimbTypeId,
          name: 'Attendance Reward',
          amount: emp.rewardAmount,
        })
      }

      // 3. Tunjangan-tunjangan Dinamis dari Komponen Gaji (Structure Regular Pay-SAN)
      const npAllowance = emp.nonPermanentAllowance ?? emp.kpiAllowance ?? 0
      const isNpEnabled = emp.enableNonPermanent ?? emp.enableKpi ?? true
      const dynamicComponents = (salaryConfig.components || []).filter((c) => !c.isBase)
      const pushedInputTypeIds = new Set()

      for (const comp of dynamicComponents) {
        const compItem = emp.items?.[comp.code]
        let amount = 0
        let isEnabled = true

        if (compItem) {
          amount = compItem.amount || 0
          isEnabled = compItem.enabled
        } else if (comp.code === 'TRANS' || comp.code === 'TRANSPORT_ALW') {
          amount = emp.transportAllowance || 0
          isEnabled = emp.enableTransport ?? true
        } else if (comp.code === 'NPA' || comp.code === 'Non_Permanent_Allowance') {
          amount = npAllowance
          isEnabled = isNpEnabled
        }

        if (isEnabled && amount > 0) {
          let fallbackCompInputId = otherTypeId
          const codeUpper = String(comp.code || '').toUpperCase()
          if (codeUpper === 'TRANS' || codeUpper === 'TRANSPORT_ALW') fallbackCompInputId = transportTypeId
          else if (codeUpper === 'NPA' || codeUpper === 'NON_PERMANENT_ALLOWANCE') fallbackCompInputId = npaTypeId
          else if (codeUpper === 'CATERING') fallbackCompInputId = cateringTypeId
          else if (codeUpper === 'THR') fallbackCompInputId = thrTypeId
          else if (codeUpper === 'OTHER') fallbackCompInputId = otherTypeId

          const matchedTypeId = findOdooInputType(
            inputTypes,
            [comp.odooInputCode, comp.odooRuleCode, comp.code, comp.name],
            fallbackCompInputId
          )

          if (matchedTypeId) {
            pushedInputTypeIds.add(matchedTypeId)
            newInputs.push({
              payslip_id: payslipId,
              input_type_id: matchedTypeId,
              name: comp.name,
              amount,
            })
          }
        }
      }

      // 4. Monetary Earnings Variabel Tambahan (Catering, THR/Bonus, Other)
      if ((emp.cateringAmount || 0) > 0 && cateringTypeId && !pushedInputTypeIds.has(cateringTypeId)) {
        pushedInputTypeIds.add(cateringTypeId)
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: cateringTypeId,
          name: 'Catering',
          amount: emp.cateringAmount,
        })
      }
      if ((emp.thrAmount || 0) > 0 && thrTypeId && !pushedInputTypeIds.has(thrTypeId)) {
        pushedInputTypeIds.add(thrTypeId)
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: thrTypeId,
          name: 'THR/Bonus',
          amount: emp.thrAmount,
        })
      }
      if ((emp.otherAmount || 0) > 0 && otherTypeId && !pushedInputTypeIds.has(otherTypeId)) {
        pushedInputTypeIds.add(otherTypeId)
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: otherTypeId,
          name: 'Other',
          amount: emp.otherAmount,
        })
      }

      // 5. Lembur (Overtime)
      if (emp.overtimeAmount > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: overtimeTypeId,
          name: 'Overtime',
          amount: emp.overtimeAmount,
        })
      }

      // 6. Potongan Setengah Hari (Half Leave)
      if (emp.halfDayDeduction > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: halfLeaveTypeId,
          name: 'Half Leave',
          amount: emp.halfDayDeduction,
        })
      }

      // 7. Potongan Cuti Sakit (Sick Leave)
      if (emp.sickLeaveDeduction > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: sickLeaveTypeId,
          name: 'Sick Leave',
          amount: emp.sickLeaveDeduction,
        })
      }

      // 8. Potongan Unpaid Leave / Mangkir (Leave)
      if (emp.unpaidLeaveDeduction > 0) {
        newInputs.push({
          payslip_id: payslipId,
          input_type_id: leaveTypeId,
          name: 'Leave',
          amount: emp.unpaidLeaveDeduction,
        })
      }

      for (const inputVal of newInputs) {
        await fetch(jsonRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            method: 'call',
            params: {
              service: 'object',
              method: 'execute_kw',
              args: [s.db, uid, s.apiKey, 'hr.payslip.input', 'create', [inputVal]],
            },
            id: 9,
          }),
        })
      }

      // Jalankan compute_sheet agar Odoo otomatis menghitung potongan Late dan reward ke take-home pay
      try {
        await fetch(jsonRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            method: 'call',
            params: {
              service: 'object',
              method: 'execute_kw',
              args: [s.db, uid, s.apiKey, 'hr.payslip', 'compute_sheet', [[payslipId]]],
            },
            id: 10,
          }),
        })
      } catch (cErr) {
        console.warn(`[Compute Sheet Warning] Payslip ${payslipId}:`, cErr.message)
      }

      successCount++
      results.push({
        empId: emp.empId,
        name: emp.name,
        odoo_id: odooEmpId,
        payslipId,
        payslipName: targetSlip.name,
        penaltyAmount: emp.totalPenalty,
        rewardAmount: emp.rewardAmount,
        transportAmount: emp.enableTransport ? emp.transportAllowance : 0,
        nonPermanentAmount: isNpEnabled ? npAllowance : 0,
        kpiAmount: isNpEnabled ? npAllowance : 0, // alias
        overtimeHours: emp.overtimeHours,
        overtimeAmount: emp.overtimeAmount,
        cateringAmount: emp.cateringAmount || 0,
        thrAmount: emp.thrAmount || 0,
        otherAmount: emp.otherAmount || 0,
        subtotalA: emp.subtotalA || 0,
        halfDayDeduction: emp.halfDayDeduction,
        sickLeaveDeduction: emp.sickLeaveDeduction,
        unpaidLeaveDeduction: emp.unpaidLeaveDeduction,
        totalLeaveDeductions: emp.totalLeaveDeductions,
        status: 'synced',
        message: `Berhasil diupdate ke Draft Slip #${payslipId} (${targetSlip.name}). Subtotal(A): Rp ${(emp.subtotalA || 0).toLocaleString('id-ID')}, Lembur: Rp ${emp.overtimeAmount.toLocaleString('id-ID')}, NPA: Rp ${(isNpEnabled ? npAllowance : 0).toLocaleString('id-ID')}, Denda: Rp ${emp.totalPenalty.toLocaleString('id-ID')}, Reward: Rp ${emp.rewardAmount.toLocaleString('id-ID')}, Potongan Cuti: Rp ${emp.totalLeaveDeductions.toLocaleString('id-ID')}`,
      })
    } catch (empErr) {
      failedCount++
      results.push({
        empId: emp.empId,
        name: emp.name,
        odoo_id: emp.odoo_id,
        status: 'failed',
        message: empErr.message || 'Error sync per employee',
      })
    }
  }

  return {
    success: true,
    structureId: targetStructId,
    structureName: REGULAR_PAY_SAN_STRUCTURE_NAME,
    runId,
    runName,
    dateFrom,
    dateTo,
    totalSyncable: syncableEmployees.length,
    successCount,
    skippedCount,
    failedCount,
    results,
  }
}

/**
 * Mengambil peta draft payslip dari Odoo yang beririsan dengan periode cut-off
 * @returns {Promise<Map<number, { id: number, name: string, state: string, hasInputs: boolean }>>}
 */
export async function getOdooDraftPayslipsMap({ dateFrom, dateTo }) {
  try {
    const s = await prisma.odooSettings.findFirst()
    if (!s || !s.url || !s.db || !s.user || !s.apiKey) return new Map()

    const baseUrl = s.url.replace(/\/$/, '').replace(/\/odoo$/, '')
    const jsonRpcUrl = `${baseUrl}/jsonrpc`

    const authRes = await fetch(jsonRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'call',
        params: { service: 'common', method: 'authenticate', args: [s.db, s.user, s.apiKey, {}] },
        id: 1,
      }),
    })
    const authData = await authRes.json()
    const uid = authData.result
    if (!uid) return new Map()

    const res = await fetch(jsonRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'call',
        params: {
          service: 'object',
          method: 'execute_kw',
          args: [
            s.db, uid, s.apiKey, 'hr.payslip', 'search_read',
            [[['date_from', '<=', dateTo], ['date_to', '>=', dateFrom]]],
            { fields: ['id', 'name', 'employee_id', 'state', 'input_line_ids'], order: 'id desc' },
          ],
        },
        id: 2,
      }),
    })
    const slips = (await res.json()).result || []
    const map = new Map()
    for (const slip of slips) {
      const odooEmpId = Array.isArray(slip.employee_id) ? slip.employee_id[0] : slip.employee_id
      if (!map.has(odooEmpId) || (slip.state === 'draft' && map.get(odooEmpId).state !== 'draft')) {
        map.set(odooEmpId, {
          id: slip.id,
          name: slip.name,
          state: slip.state,
          hasInputs: Array.isArray(slip.input_line_ids) && slip.input_line_ids.length > 0,
        })
      }
    }
    return map
  } catch (err) {
    console.warn('Failed to fetch Odoo draft payslips map:', err.message)
    return new Map()
  }
}
