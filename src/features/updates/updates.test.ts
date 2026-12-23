import { describe, expect, it } from 'vitest'
import { CHECK_EVERY_MS, createActivityClock, shouldPrompt } from './schedule'
import { formatVersion } from './version'

const MINUTE = 60_000

describe('createActivityClock', () => {
  const setup = () => {
    let time = 0
    const clock = createActivityClock(MINUTE, () => time)
    /** Runs `minutes` ticks and returns how many asked for a check. */
    const run = (minutes: number, state = { visible: true, watching: false }, touching = true) => {
      let due = 0
      for (let i = 0; i < minutes; i++) {
        time += MINUTE
        if (touching) clock.input()
        if (clock.tick(state)) due++
      }
      return due
    }
    return { run }
  }

  it('asks once per 30 minutes of use', () => {
    const { run } = setup()
    expect(run(29)).toBe(0)
    expect(run(1)).toBe(1)
    expect(run(60)).toBe(2)
    expect(CHECK_EVERY_MS).toBe(30 * MINUTE)
  })

  it('does not count time the app is hidden or left idle', () => {
    const { run } = setup()
    expect(run(120, { visible: false, watching: false })).toBe(0)
    expect(run(120, { visible: true, watching: false }, false)).toBe(0)
  })

  it('counts watching as use', () => {
    const { run } = setup()
    expect(run(30, { visible: true, watching: true }, false)).toBe(1)
  })
})

describe('shouldPrompt', () => {
  const base = { hasUpdate: true, dismissed: false, busy: false, watching: false }

  it('never shows during playback', () => {
    expect(shouldPrompt({ ...base, watching: true })).toBe(false)
    expect(shouldPrompt({ ...base, watching: true, busy: true })).toBe(false)
  })

  it('respects dismissal unless an install is running', () => {
    expect(shouldPrompt(base)).toBe(true)
    expect(shouldPrompt({ ...base, dismissed: true })).toBe(false)
    expect(shouldPrompt({ ...base, dismissed: true, busy: true })).toBe(true)
    expect(shouldPrompt({ ...base, hasUpdate: false })).toBe(false)
  })
})

describe('formatVersion', () => {
  it('shows releases as yyyy-mm-revision', () => {
    expect(formatVersion('2026.1.3')).toBe('2026-01-3')
    expect(formatVersion('2026.12.14')).toBe('2026-12-14')
  })

  it('leaves development versions alone', () => {
    expect(formatVersion('0.1.0')).toBe('0.1.0')
  })
})
