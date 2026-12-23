import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, resolveTheme, sanitizeSettings } from './schema'

describe('sanitizeSettings', () => {
  it('returns defaults for missing or corrupt storage', () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(sanitizeSettings('garbage')).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid fields and replaces invalid ones', () => {
    expect(sanitizeSettings({ theme: 'light', lead: 'purple', glass: 400, pinNav: 'yes', source: 'nowhere' })).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'light',
      glass: 100,
    })
  })
})

describe('resolveTheme', () => {
  it('follows the OS only in system mode', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
