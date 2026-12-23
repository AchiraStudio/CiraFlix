/** Keeps a floating panel of `size` inside the window, preferring to open below `anchor`. */
export function place(anchor: { left: number; top: number; bottom: number }, size: { width: number; height: number }) {
  const margin = 8
  const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - size.width - margin))
  const fitsBelow = anchor.bottom + size.height + margin <= window.innerHeight
  const top = fitsBelow ? anchor.bottom : Math.max(margin, anchor.top - size.height)
  return { left, top }
}
