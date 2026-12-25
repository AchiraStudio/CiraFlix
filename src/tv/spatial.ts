/** Which control a D-pad press should move to, judged by where things are on screen. */
export type Direction = 'up' | 'down' | 'left' | 'right'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const gap = (aStart: number, aEnd: number, bStart: number, bEnd: number) => Math.max(0, bStart - aEnd, aStart - bEnd)

/** The index of the best candidate that way, or -1. */
export function pickNext(from: Box, candidates: readonly Box[], direction: Direction): number {
  const vertical = direction === 'up' || direction === 'down'
  const sign = direction === 'down' || direction === 'right' ? 1 : -1
  const centerX = (box: Box) => (box.left + box.right) / 2
  const centerY = (box: Box) => (box.top + box.bottom) / 2
  const along = vertical ? centerY : centerX
  const across = vertical ? centerX : centerY

  let best = -1
  let bestScore = Infinity
  candidates.forEach((box, index) => {
    if (sign * (along(box) - along(from)) <= 1) return
    const crossGap = vertical ? gap(from.left, from.right, box.left, box.right) : gap(from.top, from.bottom, box.top, box.bottom)
    // Left and right stay on their own row: the end of a shelf is the end.
    if (!vertical && crossGap > 0) return
    const distance = vertical ? gap(from.top, from.bottom, box.top, box.bottom) : gap(from.left, from.right, box.left, box.right)
    const score = distance + 2 * crossGap + 0.1 * Math.abs(across(box) - across(from))
    if (score < bestScore) {
      best = index
      bestScore = score
    }
  })
  return best
}
