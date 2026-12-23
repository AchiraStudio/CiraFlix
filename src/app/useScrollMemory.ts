import { useCallback } from 'react'
import { useNavigationType } from 'react-router'

const positions = new Map<string, number>()

/** A ref for a screen's scroll container: going back returns to where you were. */
export function useScrollMemory(key: string) {
  const action = useNavigationType()

  return useCallback(
    (element: HTMLElement | null) => {
      if (!element) return
      const saved = action === 'POP' ? positions.get(key) : undefined
      if (saved) element.scrollTop = saved
      const remember = () => positions.set(key, element.scrollTop)
      element.addEventListener('scroll', remember, { passive: true })
      return () => element.removeEventListener('scroll', remember)
    },
    // Only a new address needs a new ref; `action` is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )
}
