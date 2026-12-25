import { PROVIDER_IDS, type ProviderId, type Quality } from '../providers'

export const THEMES = ['system', 'light', 'dark'] as const
export const LEADS = ['sky', 'tangerine'] as const
export const MOTION_PREFS = ['system', 'reduced', 'full'] as const
export const TV_MODES = ['auto', 'on', 'off'] as const
export const QUALITIES: readonly Quality[] = ['auto', '1080p', '720p', '480p']
/** Offered for subtitles, audio and the Discover filter. */
export const LANGUAGES = [
  'en', 'id', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'sv', 'pl', 'tr', 'ru', 'ar', 'hi', 'ta', 'te', 'th', 'vi', 'ms', 'tl', 'zh', 'ja', 'ko',
] as const

export type ThemePref = (typeof THEMES)[number]
export type ColorLead = (typeof LEADS)[number]
export type MotionPref = (typeof MOTION_PREFS)[number]
export type TvModePref = (typeof TV_MODES)[number]
export type Language = '' | (typeof LANGUAGES)[number]

export interface Settings {
  theme: ThemePref
  lead: ColorLead
  motion: MotionPref
  /** Frosted glass strength, 0 (solid) to 100. */
  glass: number
  pinNav: boolean
  /** Remote control layout and a lighter display. */
  tvMode: TvModePref
  /** The streaming source used when something is played. */
  source: ProviderId
  quality: Quality
  subtitleLanguage: Language
  audioLanguage: Language
  autoplay: boolean
  autoNext: boolean
  resume: boolean
  skipIntro: boolean
  blockAds: boolean
  recommendations: boolean
  /** Recommendations ignore activity from before this time. */
  profileSince: number
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  lead: 'sky',
  motion: 'system',
  glass: 70,
  pinNav: false,
  tvMode: 'auto',
  source: 'vidrift',
  quality: 'auto',
  subtitleLanguage: '',
  audioLanguage: '',
  autoplay: true,
  autoNext: true,
  resume: true,
  skipIntro: false,
  blockAds: true,
  recommendations: true,
  profileSince: 0,
}

const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback

const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

/** Stored settings are untrusted: an old or hand-edited value falls back per field. */
export function sanitizeSettings(stored: unknown): Settings {
  const raw = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const glass = typeof raw.glass === 'number' && Number.isFinite(raw.glass) ? raw.glass : DEFAULT_SETTINGS.glass
  const language = (value: unknown): Language => oneOf<Language>(['', ...LANGUAGES], value, '')
  return {
    theme: oneOf(THEMES, raw.theme, DEFAULT_SETTINGS.theme),
    lead: oneOf(LEADS, raw.lead, DEFAULT_SETTINGS.lead),
    motion: oneOf(MOTION_PREFS, raw.motion, DEFAULT_SETTINGS.motion),
    glass: Math.round(Math.min(100, Math.max(0, glass))),
    pinNav: flag(raw.pinNav, DEFAULT_SETTINGS.pinNav),
    tvMode: oneOf(TV_MODES, raw.tvMode, DEFAULT_SETTINGS.tvMode),
    source: oneOf(PROVIDER_IDS, raw.source, DEFAULT_SETTINGS.source),
    quality: oneOf(QUALITIES, raw.quality, DEFAULT_SETTINGS.quality),
    subtitleLanguage: language(raw.subtitleLanguage),
    audioLanguage: language(raw.audioLanguage),
    autoplay: flag(raw.autoplay, DEFAULT_SETTINGS.autoplay),
    autoNext: flag(raw.autoNext, DEFAULT_SETTINGS.autoNext),
    resume: flag(raw.resume, DEFAULT_SETTINGS.resume),
    skipIntro: flag(raw.skipIntro, DEFAULT_SETTINGS.skipIntro),
    blockAds: flag(raw.blockAds, DEFAULT_SETTINGS.blockAds),
    recommendations: flag(raw.recommendations, DEFAULT_SETTINGS.recommendations),
    profileSince: Number.isFinite(raw.profileSince) ? (raw.profileSince as number) : DEFAULT_SETTINGS.profileSince,
  }
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  if (pref === 'system') return systemDark ? 'dark' : 'light'
  return pref
}
