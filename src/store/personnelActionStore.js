import { create } from 'zustand'

export const PA_ACTIONS = [
  'Promote',
  'Transfer',
  'Demote',
  'Transfer Across Company',
  'Terminate',
  'Rehire',
  'Change Employment Type',
  'Extend Contract',
]

export const PA_REASONS = {
  'Promote':                  ['Performance-Based', 'Merit Promotion', 'Acting Assignment', 'Structural Change'],
  'Transfer':                 ['Internal Transfer', 'Interdepartmental Transfer', 'Business Need', 'Relocation', 'Restructuring'],
  'Demote':                   ['Performance Issue', 'Disciplinary Action', 'Voluntary Demotion', 'Restructuring'],
  'Transfer Across Company':  ['Intercompany Transfer', 'Business Restructure', 'Employee Request', 'Acquisition'],
  'Terminate':                ['Resignation', 'End of Contract', 'Retirement', 'Layoff / Redundancy', 'Dismissal', 'Mutual Agreement', 'Death'],
  'Rehire':                   ['Rehire After Resignation', 'Rehire After Contract End', 'Reinstatement', 'New Position'],
  'Change Employment Type':   ['Conversion from Contract', 'Conversion to Contract', 'Business Need', 'Mutual Agreement'],
  'Extend Contract':          ['Performance', 'Business Need', 'Project Extension', 'Mutual Agreement'],
}

export const PA_ACTION_COLOR = {
  'Promote':                  'bg-red-100 text-red-700',
  'Transfer':                 'bg-blue-100 text-blue-700',
  'Demote':                   'bg-orange-100 text-orange-700',
  'Transfer Across Company':  'bg-indigo-100 text-indigo-700',
  'Terminate':                'bg-red-100 text-red-700',
  'Rehire':                   'bg-green-100 text-green-700',
  'Change Employment Type':   'bg-cyan-100 text-cyan-700',
  'Extend Contract':          'bg-teal-100 text-teal-700',
}

export const PA_ACTION_ICON = {
  'Promote':                  '⬆️',
  'Transfer':                 '↔️',
  'Demote':                   '⬇️',
  'Transfer Across Company':  '🏢',
  'Terminate':                '🚪',
  'Rehire':                   '🔄',
  'Change Employment Type':   '📋',
  'Extend Contract':          '📅',
}

export const PA_STATUS_COLOR = {
  'Draft':     'bg-gray-100 text-gray-600',
  'Submitted': 'bg-yellow-100 text-yellow-700',
  'Approved':  'bg-blue-100 text-blue-700',
  'Rejected':  'bg-red-100 text-red-700',
  'Applied':   'bg-green-100 text-green-700',
}

// Maps PA action to the action value stored in employee history
export const PA_TO_HIST = {
  'Promote':                  'Promotion',
  'Transfer':                 'Transfer',
  'Demote':                   'Demotion',
  'Transfer Across Company':  'Transfer',
  'Terminate':                'Termination',
  'Rehire':                   'Hire',
  'Change Employment Type':   'Data Change',
  'Extend Contract':          'Data Change',
}

const pad3 = n => String(n).padStart(3, '0')
const api = (url, opts) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts })

export const usePersonnelActionStore = create((set, get) => ({
  pas:        [],
  paCounters: {},
  _hydrated:  false,

  fetchPAs: async () => {
    try {
      const res = await fetch('/api/personnel-actions')
      if (!res.ok) return
      const rows = await res.json()
      if (Array.isArray(rows)) set({ pas: rows, _hydrated: true })
    } catch (e) {
      console.error('[PersonnelActionStore] fetchPAs error:', e)
    }
  },

  nextNumber: () => {
    const year = new Date().getFullYear()
    const prefix = `PA-${year}-`
    const maxSeq = (get().pas || []).reduce((m, p) => {
      if (p?.paNumber?.startsWith(prefix)) {
        const n = parseInt(p.paNumber.slice(prefix.length), 10)
        if (!isNaN(n)) return Math.max(m, n)
      }
      return m
    }, get().paCounters[year] || 0)
    const seq = maxSeq + 1
    set(s => ({ paCounters: { ...s.paCounters, [year]: seq } }))
    return `${prefix}${pad3(seq)}`
  },

  addPA: (d) => {
    const tempId = -Date.now()
    const temp = { id: tempId, ...d }
    set(s => ({ pas: [...s.pas, temp] }))
    api('/api/personnel-actions', { method: 'POST', body: JSON.stringify(d) })
      .then(r => (r.ok ? r.json() : null))
      .then(created => {
        if (created?.id) {
          set(s => ({ pas: s.pas.map(p => (p.id === tempId ? created : p)) }))
        }
      })
      .catch(e => console.error('[PersonnelActionStore] addPA error:', e))
  },

  updatePA: (id, d) => {
    set(s => ({ pas: s.pas.map(p => (p.id === id ? { ...p, ...d } : p)) }))
    if (id > 0) {
      api('/api/personnel-actions', { method: 'PUT', body: JSON.stringify({ id, ...d }) })
        .catch(e => console.error('[PersonnelActionStore] updatePA error:', e))
    }
  },

  deletePA: (id) => {
    set(s => ({ pas: s.pas.filter(p => p.id !== id) }))
    if (id > 0) {
      fetch(`/api/personnel-actions?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
        .catch(e => console.error('[PersonnelActionStore] deletePA error:', e))
    }
  },
}))
