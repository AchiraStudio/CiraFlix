import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutoHide } from './autoHide'
import { isRevealSwipe } from './reveal'
import { tabMove } from './tabHistory'

describe('createAutoHide', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const setup = () => {
    const onChange = vi.fn<(visible: boolean) => void>()
    return { onChange, bar: createAutoHide(5000, onChange) }
  }

  it('hides 5 seconds after being shown', () => {
    const { bar, onChange } = setup()
    bar.show()
    vi.advanceTimersByTime(4999)
    expect(onChange).toHaveBeenLastCalledWith(true)
    vi.advanceTimersByTime(1)
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('restarts the countdown on each interaction', () => {
    const { bar, onChange } = setup()
    bar.show()
    vi.advanceTimersByTime(4000)
    bar.show()
    vi.advanceTimersByTime(4000)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('stays visible while held, then counts down after release', () => {
    const { bar, onChange } = setup()
    bar.show()
    bar.hold('hover')
    bar.hold('focus')
    vi.advanceTimersByTime(60_000)
    bar.release('hover')
    vi.advanceTimersByTime(60_000)
    expect(onChange).toHaveBeenLastCalledWith(true)
    bar.release('focus')
    vi.advanceTimersByTime(5000)
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('does not reappear when releasing a hold that was never taken', () => {
    const { bar, onChange } = setup()
    bar.show()
    vi.advanceTimersByTime(5000)
    bar.release('pinned')
    expect(onChange).toHaveBeenLastCalledWith(false)
  })
})

describe('isRevealSwipe', () => {
  const height = 800

  it('accepts an upward swipe from the bottom strip', () => {
    expect(isRevealSwipe({ x: 100, y: 780 }, { x: 105, y: 740 }, height)).toBe(true)
  })

  it('ignores swipes that start higher up, move sideways, or are tiny', () => {
    expect(isRevealSwipe({ x: 100, y: 400 }, { x: 100, y: 300 }, height)).toBe(false)
    expect(isRevealSwipe({ x: 100, y: 780 }, { x: 200, y: 750 }, height)).toBe(false)
    expect(isRevealSwipe({ x: 100, y: 780 }, { x: 100, y: 770 }, height)).toBe(false)
  })

  it('moves the strip above the system gesture inset', () => {
    expect(isRevealSwipe({ x: 0, y: 660 }, { x: 0, y: 600 }, height)).toBe(false)
    expect(isRevealSwipe({ x: 0, y: 660 }, { x: 0, y: 600 }, height, 48)).toBe(true)
  })
})

describe('tabMove', () => {
  it('keeps Home one back-press away from any tab', () => {
    expect(tabMove('/', '/search', false)).toBe('push')
    expect(tabMove('/search', '/library', true)).toBe('replace')
    expect(tabMove('/library', '/', true)).toBe('back')
  })

  it('replaces when the app opened directly on a tab', () => {
    expect(tabMove('/library', '/', false)).toBe('replace')
  })

  it('does nothing for the current tab', () => {
    expect(tabMove('/search', '/search', true)).toBe('none')
  })
})
