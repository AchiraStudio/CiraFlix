import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings/schema'
import { changedPreferences, pulledPreferences } from './preferences'

const row = (name: string, value: unknown) => ({ name, value: JSON.stringify(value), at: 1 })

describe('synced preferences', () => {
  it('notes playback changes and leaves appearance on the device', () => {
    const changes = changedPreferences({ ...DEFAULT_SETTINGS, autoNext: false, theme: 'dark' }, DEFAULT_SETTINGS, 5)
    expect(changes).toEqual([{ op: 'setting', name: 'autoNext', value: 'false', at: 5 }])
  })

  it('takes only values it understands', () => {
    const rows = [row('quality', '720p'), row('source', 'gone'), row('theme', 'dark'), { name: 'resume', value: '{', at: 1 }]
    expect(pulledPreferences(rows, DEFAULT_SETTINGS)).toEqual({ quality: '720p' })
  })
})
