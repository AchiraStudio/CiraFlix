import { describe, expect, it } from 'vitest'
import { pickNext, type Box } from './spatial'

const box = (left: number, top: number, width = 100, height = 100): Box => ({ left, top, right: left + width, bottom: top + height })

describe('pickNext', () => {
  const row = [box(0, 0), box(120, 0), box(240, 0)]
  const below = [box(0, 200), box(120, 200)]

  it('moves along a row, to the nearest', () => {
    expect(pickNext(row[0]!, row, 'right')).toBe(1)
    expect(pickNext(row[2]!, row, 'left')).toBe(1)
  })

  it('stops at the end of a row instead of jumping to another', () => {
    expect(pickNext(row[2]!, [...row, ...below], 'right')).toBe(-1)
  })

  it('goes to the control underneath, not the first one', () => {
    expect(pickNext(row[1]!, below, 'down')).toBe(1)
  })

  it('prefers what is underneath over a nearer control far to the side', () => {
    expect(pickNext(row[0]!, [box(800, 110, 60, 30), box(0, 160)], 'down')).toBe(1)
  })

  it('reaches a header drawn over a large area', () => {
    expect(pickNext(box(0, 0, 1000, 600), [box(10, 10, 44, 44)], 'up')).toBe(0)
  })
})
