/** The preferences that follow an account. How the app looks stays with each device. */
import type { Change, SettingRow } from '../library/state'
import { sanitizeSettings, type Settings } from '../settings/schema'

const SYNCED = [
  'source',
  'quality',
  'subtitleLanguage',
  'audioLanguage',
  'autoplay',
  'autoNext',
  'resume',
  'skipIntro',
  'blockAds',
  'recommendations',
  'profileSince',
] as const satisfies readonly (keyof Settings)[]

export const changedPreferences = (now: Settings, before: Settings, at: number): Change[] =>
  SYNCED.filter((name) => now[name] !== before[name]).map((name) => ({ op: 'setting', name, value: JSON.stringify(now[name]), at }))

/** What the synced rows change here. A value this version does not understand is left alone. */
export function pulledPreferences(rows: SettingRow[], current: Settings): Partial<Settings> {
  const patch: Record<string, unknown> = {}
  for (const name of SYNCED) {
    const row = rows.find((r) => r.name === name)
    if (!row) continue
    let value: unknown
    try {
      value = JSON.parse(row.value)
    } catch {
      continue
    }
    if (value !== current[name] && sanitizeSettings({ ...current, [name]: value })[name] === value) patch[name] = value
  }
  return patch
}
