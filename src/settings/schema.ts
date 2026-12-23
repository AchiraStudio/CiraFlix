import { PROVIDER_IDS, type ProviderId } from '../providers'

export const THEMES = ['system', 'light', 'dark'] as const
export const LEADS = ['sky', 'tangerine'] as const
export const MOTION_PREFS = ['system', 'reduced', 'full'] as const

export type ThemePref = (typeof THEMES)[number]
export type ColorLead = (typeof LEADS)[number]
export type MotionPref = (typeof MOTION_PREFS)[number]

export interface Settings {
  theme: ThemePref
  lead: ColorLead
  motion: MotionPref
  /** Frosted glass strength, 0 (solid) to 100. */
  glass: number
  pinNav: boolean
  /** The streaming source used when something is played. */
  source: ProviderId
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  lead: 'sky',
  motion: 'system',
  glass: 70,
  pinNav: false,
  source: 'vidrift',
}

const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback

/** Stored settings are untrusted: an old or hand-edited value falls back per field. */
export function sanitizeSettings(stored: unknown): Settings {
  const raw = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const glass = typeof raw.glass === 'number' && Number.isFinite(raw.glass) ? raw.glass : DEFAULT_SETTINGS.glass
  return {
    theme: oneOf(THEMES, raw.theme, DEFAULT_SETTINGS.theme),
    lead: oneOf(LEADS, raw.lead, DEFAULT_SETTINGS.lead),
    motion: oneOf(MOTION_PREFS, raw.motion, DEFAULT_SETTINGS.motion),
    glass: Math.round(Math.min(100, Math.max(0, glass))),
    pinNav: raw.pinNav === true,
    source: oneOf(PROVIDER_IDS, raw.source, DEFAULT_SETTINGS.source),
  }
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  if (pref === 'system') return systemDark ? 'dark' : 'light'
  return pref
}
