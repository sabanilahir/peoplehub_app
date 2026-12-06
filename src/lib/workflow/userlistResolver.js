/**
 * Shared Userlist membership resolver used by both UI (/sysadmin/workflow/userlists)
 * and backend workflow task APIs (/api/flowable/tasks, /api/workflow/tasks).
 * Strictly evaluates membership according to `list.type` so stale fields
 * from previous resolution types do not leak.
 */

export function matchesUserlistRole(empRole, selectedRoles) {
  if (!empRole || !Array.isArray(selectedRoles) || selectedRoles.length === 0) return false
  const r = String(empRole).toLowerCase().trim()
  const normalized = selectedRoles.map((s) => String(s || '').toLowerCase().trim()).filter(Boolean)
  if (normalized.includes(r)) return true
  if (normalized.includes('hr') && (r.startsWith('hr') || r.includes('hr_'))) return true
  return false
}

export function isEmployeeInUserlist(list, employee, user = null) {
  if (!list) return false
  const type = list.type || 'role'

  if (type === 'role') {
    const roles = Array.isArray(list.roles) ? list.roles : []
    return (
      matchesUserlistRole(user?.role, roles) ||
      matchesUserlistRole(employee?.role, roles)
    )
  }

  if (type === 'position') {
    const posIds = Array.isArray(list.positionIds) ? list.positionIds.map(Number) : []
    return Boolean(employee?.positionId && posIds.includes(Number(employee.positionId)))
  }

  if (type === 'employee') {
    const empIds = Array.isArray(list.employeeIds) ? list.employeeIds.map(Number) : []
    const targetId = employee?.id ?? user?.employeeId
    return Boolean(targetId && empIds.includes(Number(targetId)))
  }

  return false
}

export function getUserlistResolvedEmployees(list, employees = []) {
  if (!list || !Array.isArray(employees)) return []
  const type = list.type || 'role'

  if (type === 'role') {
    const roles = Array.isArray(list.roles) ? list.roles : []
    return employees.filter((e) => matchesUserlistRole(e.role, roles))
  }

  if (type === 'position') {
    const posIds = Array.isArray(list.positionIds) ? list.positionIds.map(Number) : []
    return employees.filter((e) => e.positionId != null && posIds.includes(Number(e.positionId)))
  }

  if (type === 'employee') {
    const empIds = Array.isArray(list.employeeIds) ? list.employeeIds.map(Number) : []
    const idSet = new Set(empIds)
    return employees.filter((e) => idSet.has(Number(e.id)))
  }

  return []
}
