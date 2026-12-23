import { useEffect, useState } from 'react'
import { createAutoHide } from './autoHide'
import { isInRevealZone, isRevealSwipe } from './reveal'

const HIDE_AFTER_MS = 5000

/** Binds the hide timer to the window-level gestures that bring the bar back. */
export function useAutoHideNav(pinned: boolean, route: string) {
  const [visible, setVisible] = useState(true)
  const [controller] = useState(() => createAutoHide(HIDE_AFTER_MS, (next) => setVisible(next)))

  useEffect(() => () => controller.dispose(), [controller])

  useEffect(() => {
    if (pinned) controller.hold('pinned')
    else controller.release('pinned')
  }, [controller, pinned])

  // Shows the bar on launch and again after every navigation.
  useEffect(() => {
    controller.show()
  }, [controller, route])

  useEffect(() => {
    let start: { x: number; y: number } | null = null

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && isInRevealZone(event.clientY, window.innerHeight)) controller.show()
    }
    // Touch events, not pointer events: the browser cancels pointers once it starts scrolling.
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      start = touch ? { x: touch.clientX, y: touch.clientY } : null
    }
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch) return
      const safeBottom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0
      if (isRevealSwipe(start, { x: touch.clientX, y: touch.clientY }, window.innerHeight, safeBottom)) {
        controller.show()
        start = null
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
    }
  }, [controller])

  return { visible, controller }
}
