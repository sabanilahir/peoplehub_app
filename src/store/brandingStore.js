import { create } from "zustand"
import { persist } from "zustand/middleware"

export const DEFAULT_BRAND_LOGO = '/logos/san-logo.png'

const DEFAULT = {
  companyName: "San PeopleHub",
  iconColor: "#052B52",
  footerText: "© 2026 San PeopleHub. All rights reserved.",
  topbarLogo: '/logos/san-logo.png',
  loginLogo: '/logos/san-logo.png',
  favicon: null,
}

export const PRESET_THEMES = [
  { key: 'default', name: 'Default Corporate', gradient: 'linear-gradient(135deg, #052B52, #039299)' },
  { key: 'ramadan', name: 'Ramadan Kareem', gradient: 'linear-gradient(135deg, #0B3C2D, #D4AF37)' },
  { key: 'independence', name: 'HUT RI Merdeka', gradient: 'linear-gradient(135deg, #B91C1C, #DC2626)' },
  { key: 'newyear', name: 'Tahun Baru', gradient: 'linear-gradient(135deg, #1E1B4B, #6366F1)' },
]

export const BG_CONSTRAINTS = {
  maxWidth: 1920,
  maxHeight: 1080,
  maxSizeMB: 5,
  maxSizeBytes: 5 * 1024 * 1024,
  acceptedExt: '.png, .jpg, .jpeg, .webp',
  acceptedTypes: ['image/png', 'image/jpeg', 'image/webp'],
}

export const LOGO_CONSTRAINTS = {
  maxWidth: 400,
  maxHeight: 200,
  maxSizeMB: 2,
  maxSizeBytes: 2 * 1024 * 1024,
  acceptedExt: ".png, .jpg, .jpeg, .svg, .webp",
  acceptedTypes: ["image/png", "image/jpeg", "image/svg+xml", "image/webp"],
}

const BRANDING_KEYS = ['companyName', 'iconColor', 'footerText', 'topbarLogo', 'loginLogo', 'favicon']

function pickBranding(state) {
  const out = {}
  for (const k of BRANDING_KEYS) out[k] = state[k] ?? DEFAULT[k]
  return out
}

function saveBrandingToDb(nextState) {
  if (typeof window === 'undefined') return
  fetch('/api/sync/branding', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: 'default', value: JSON.stringify(pickBranding(nextState)) }),
  }).catch((e) => console.warn('[BrandingStore] sync to DB failed:', e))
}

export const useBrandingStore = create(
  persist(
    (set, get) => {
      const updateAndSync = (patch) => {
        set(patch)
        saveBrandingToDb(get())
      }

      return {
        ...DEFAULT,
        _dbLoaded: false,

        fetchBranding: async () => {
          if (typeof window === 'undefined') return
          try {
            const res = await fetch('/api/sync/branding', { cache: 'no-store' })
            if (!res.ok) return
            const rows = await res.json()
            const defRow = Array.isArray(rows) ? rows.find((r) => r.key === 'default') : null
            if (defRow?.value) {
              const parsed = JSON.parse(defRow.value)
              if (parsed && typeof parsed === 'object') {
                set({ ...DEFAULT, ...parsed, _dbLoaded: true })
                return
              }
            }
            set({ _dbLoaded: true })
          } catch (e) {
            console.warn('[BrandingStore] fetchBranding failed:', e)
          }
        },

        setCompanyName: (v) => updateAndSync({ companyName: v }),
        setIconColor: (v) => updateAndSync({ iconColor: v }),
        setFooterText: (v) => updateAndSync({ footerText: v }),
        setTopbarLogo: (v) => updateAndSync({ topbarLogo: v }),
        setLoginLogo: (v) => updateAndSync({ loginLogo: v }),
        setFavicon: (v) => updateAndSync({ favicon: v }),
        removeTopbarLogo: () => updateAndSync({ topbarLogo: '/logos/san-logo.png' }),
        removeLoginLogo: () => updateAndSync({ loginLogo: '/logos/san-logo.png' }),
        removeFavicon: () => updateAndSync({ favicon: null }),
        reset: () => updateAndSync({ ...DEFAULT }),
      }
    },
    {
      name: "hcm-branding",
      partialize: (s) => pickBranding(s),
      migrate: (persistedState) => {
        if (persistedState) {
          if (!persistedState.companyName || persistedState.companyName === 'Rans PeopleHub') {
            persistedState.companyName = 'San PeopleHub'
          }
          if (typeof persistedState.footerText === 'string') {
            persistedState.footerText = persistedState.footerText
              .replace(/Rans PeopleHub/g, 'San PeopleHub')
              .replace(/Â©/g, '©')
          }
          if (!persistedState.topbarLogo || persistedState.topbarLogo.includes('manusistem') || persistedState.topbarLogo.includes('Rans')) {
            persistedState.topbarLogo = '/logos/san-logo.png'
          }
          if (!persistedState.loginLogo || persistedState.loginLogo.includes('manusistem') || persistedState.loginLogo.includes('Rans')) {
            persistedState.loginLogo = '/logos/san-logo.png'
          }
        }
        return persistedState
      },
      version: 2,
    }
  )
)

// Auto-hydrate branding from PostgreSQL on browser load (works on /login and all pages)
if (typeof window !== 'undefined') {
  useBrandingStore.getState().fetchBranding()
}
