/** Height of the strip above the bottom safe area that summons the navigation. */
export const REVEAL_ZONE_PX = 112

interface Point {
  x: number
  y: number
}

/**
 * True once a touch that began in the bottom strip has travelled clearly upward.
 * `safeBottom` is the system gesture inset: the strip sits above it so the
 * app never competes with Android's own home gesture.
 */
export function isRevealSwipe(start: Point, now: Point, viewportHeight: number, safeBottom = 0): boolean {
  if (start.y < viewportHeight - safeBottom - REVEAL_ZONE_PX) return false
  const up = start.y - now.y
  return up >= 24 && up > Math.abs(now.x - start.x)
}

export function isInRevealZone(y: number, viewportHeight: number): boolean {
  return y >= viewportHeight - REVEAL_ZONE_PX
}
