/**
 * Visibility timer for the floating navigation. Anything that should keep the
 * bar on screen (hover, keyboard focus, the "always visible" setting) takes a
 * named hold; the countdown only runs while no holds are active.
 */
export interface AutoHide {
  show: () => void
  hold: (reason: string) => void
  release: (reason: string) => void
  dispose: () => void
}

export function createAutoHide(delayMs: number, onChange: (visible: boolean) => void): AutoHide {
  const holds = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let visible = false

  const set = (next: boolean) => {
    if (next === visible) return
    visible = next
    onChange(next)
  }

  const restart = () => {
    clearTimeout(timer)
    if (holds.size === 0) timer = setTimeout(() => set(false), delayMs)
  }

  return {
    show() {
      set(true)
      restart()
    },
    hold(reason) {
      holds.add(reason)
      set(true)
      clearTimeout(timer)
    },
    release(reason) {
      if (holds.delete(reason) && visible) restart()
    },
    dispose() {
      clearTimeout(timer)
    },
  }
}
