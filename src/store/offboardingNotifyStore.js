import { create } from 'zustand'

const todayStr = () => new Date().toISOString().split('T')[0]
const api = (url, opts) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts })

export const useOffboardingNotifyStore = create((set, get) => ({
  sends: {},
  _hydrated: false,

  fetchSends: async () => {
    try {
      const res = await fetch('/api/offboarding/notify')
      if (!res.ok) return
      const data = await res.json()
      if (data?.sends && typeof data.sends === 'object') {
        set({ sends: data.sends, _hydrated: true })
      }
    } catch (e) {
      console.error('[OffboardingNotifyStore] fetchSends error:', e)
    }
  },

  getSend: (employeeId, dept) => get().sends[`${employeeId}:${dept}`] || null,

  markSent: (employeeId, dept, scheduledDate) => {
    const sentAt = todayStr()
    set(s => ({
      sends: {
        ...s.sends,
        [`${employeeId}:${dept}`]: { status: 'Sent', scheduledDate: scheduledDate || '', sentAt },
      },
    }))
    api('/api/offboarding/notify', {
      method: 'POST',
      body: JSON.stringify({ employeeId, deptKey: dept, scheduledDate: scheduledDate || '', sentAt }),
    }).catch(e => console.error('[OffboardingNotifyStore] markSent error:', e))
  },

  markAllSent: (employeeId, depts, scheduledDate) => {
    const sentAt = todayStr()
    set(s => {
      const next = { ...s.sends }
      ;(depts || []).forEach(d => {
        next[`${employeeId}:${d}`] = { status: 'Sent', scheduledDate: scheduledDate || '', sentAt }
      })
      return { sends: next }
    })
    api('/api/offboarding/notify', {
      method: 'POST',
      body: JSON.stringify({ employeeId, depts, scheduledDate: scheduledDate || '', sentAt }),
    }).catch(e => console.error('[OffboardingNotifyStore] markAllSent error:', e))
  },

  resetSend: (employeeId, dept) => {
    set(s => {
      const next = { ...s.sends }
      delete next[`${employeeId}:${dept}`]
      return { sends: next }
    })
    fetch(`/api/offboarding/notify?employeeId=${encodeURIComponent(employeeId)}&deptKey=${encodeURIComponent(dept)}`, { method: 'DELETE' })
      .catch(e => console.error('[OffboardingNotifyStore] resetSend error:', e))
  },
}))
