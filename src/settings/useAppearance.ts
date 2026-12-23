import { useEffect, useLayoutEffect } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { setNativeTheme } from '../platform'
import { resolveTheme } from './schema'
import { useSettings } from './store'

/** Mirrors the appearance settings onto <html>, where the CSS tokens read them. */
export function useAppearance() {
  const theme = useSettings((s) => s.theme)
  const lead = useSettings((s) => s.lead)
  const motion = useSettings((s) => s.motion)
  const glass = useSettings((s) => s.glass)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const systemReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const resolved = resolveTheme(theme, systemDark)
  const reduced = motion === 'reduced' || (motion === 'system' && systemReduced)

  useLayoutEffect(() => {
    const root = document.documentElement
    const apply = () => {
      root.dataset.theme = resolved
      root.dataset.lead = lead
    }
    const changed = root.dataset.theme && (root.dataset.theme !== resolved || root.dataset.lead !== lead)
    // Cross-fade the whole page in one step rather than transitioning every element.
    if (changed && !reduced && document.startViewTransition) document.startViewTransition(apply)
    else apply()
  }, [resolved, lead, reduced])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.motion = reduced ? 'reduced' : 'full'
    root.style.setProperty('--glass', String(glass / 100))
  }, [reduced, glass])

  useEffect(() => {
    setNativeTheme(theme)
  }, [theme])
}
