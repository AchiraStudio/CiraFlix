import { useEffect } from 'react'
import { useSession } from '../../stores/session'
import { createActivityClock } from './schedule'
import { useUpdates } from './store'

const TICK_MS = 60_000
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

/** Checks on launch, then after every 30 minutes of use. */
export function useUpdateSchedule() {
  useEffect(() => {
    const check = () => void useUpdates.getState().checkNow()
    const clock = createActivityClock(TICK_MS)
    const onInput = () => clock.input()

    check()
    const timer = setInterval(() => {
      const visible = document.visibilityState === 'visible'
      if (clock.tick({ visible, watching: useSession.getState().watching })) check()
    }, TICK_MS)
    for (const name of INPUT_EVENTS) window.addEventListener(name, onInput, { passive: true })

    return () => {
      clearInterval(timer)
      for (const name of INPUT_EVENTS) window.removeEventListener(name, onInput)
    }
  }, [])
}
