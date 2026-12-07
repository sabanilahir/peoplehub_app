'use client'
import { useEffect } from 'react'
import { useBrandingStore, DEFAULT_BRAND_LOGO } from '@/store/brandingStore'

export default function DynamicFavicon() {
  const favicon = useBrandingStore((s) => s.favicon)
  const topbarLogo = useBrandingStore((s) => s.topbarLogo)
  const companyName = useBrandingStore((s) => s.companyName)
  const dbLoaded = useBrandingStore((s) => s._dbLoaded)
  const fetchBranding = useBrandingStore((s) => s.fetchBranding)
  const currentLogo = favicon || topbarLogo || DEFAULT_BRAND_LOGO

  useEffect(() => {
    if (!dbLoaded && typeof fetchBranding === 'function') {
      fetchBranding()
    }
  }, [dbLoaded, fetchBranding])

  useEffect(() => {
    if (companyName && typeof document !== 'undefined') {
      document.title = companyName
    }
  }, [companyName])

  useEffect(() => {
    if (!currentLogo || typeof document === 'undefined') return

    // Update existing icon links
    const existingLinks = document.querySelectorAll("link[rel*='icon']")
    if (existingLinks.length > 0) {
      existingLinks.forEach(link => {
        link.href = currentLogo
      })
    } else {
      const link = document.createElement('link')
      link.rel = 'icon'
      link.href = currentLogo
      document.head.appendChild(link)
    }
  }, [currentLogo])

  return null
}

