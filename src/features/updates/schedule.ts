export const CHECK_EVERY_MS = 30 * 60_000
const IDLE_AFTER_MS = 5 * 60_000

/**
 * Counts time the app is actually being used. Call `tick` at a fixed interval;
 * it returns true each time another CHECK_EVERY_MS of activity has built up.
 */
export function createActivityClock(tickMs: number, now: () => number = Date.now) {
  let lastInput = now()
  let active = 0

  return {
    input() {
      lastInput = now()
    },
    tick({ visible, watching }: { visible: boolean; watching: boolean }): boolean {
      // Watching counts as activity even though nobody touches anything.
      if (!visible || (!watching && now() - lastInput > IDLE_AFTER_MS)) return false
      active += tickMs
      if (active < CHECK_EVERY_MS) return false
      active = 0
      return true
    },
  }
}

/** The prompt never interrupts playback; it waits until watching stops. */
export function shouldPrompt(state: { hasUpdate: boolean; dismissed: boolean; busy: boolean; watching: boolean }): boolean {
  if (state.watching) return false
  return state.hasUpdate && (state.busy || !state.dismissed)
}
