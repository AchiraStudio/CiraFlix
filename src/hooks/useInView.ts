import { useCallback, useState } from 'react'

/** True from the first time the element comes near the viewport (or while it is, with `once` off). */
export function useInView({ once = true, margin = '300px' } = {}) {
  const [inView, setInView] = useState(false)
  const ref = useCallback(
    (element: Element | null) => {
      if (!element) return
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry!.isIntersecting) {
            setInView(true)
            if (once) observer.disconnect()
          } else if (!once) setInView(false)
        },
        { rootMargin: margin },
      )
      observer.observe(element)
      return () => observer.disconnect()
    },
    [once, margin],
  )
  return [ref, inView] as const
}
