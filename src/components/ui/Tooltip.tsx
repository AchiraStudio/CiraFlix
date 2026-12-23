import { useEffect, useRef, useState } from 'react'
import { place } from './placement'

/** One bubble for every element with `data-tip`, instead of the system's title tooltip. */
export function Tooltip() {
  const [tip, setTip] = useState<{ text: string; anchor: DOMRect } | null>(null)
  const bubble = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let over: Element | null = null
    const hide = () => {
      clearTimeout(timer)
      over = null
      setTip(null)
    }
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const target = (event.target as Element).closest?.('[data-tip]') ?? null
      if (target === over) return
      hide()
      over = target
      const text = target?.getAttribute('data-tip')
      if (target && text) timer = setTimeout(() => setTip({ text, anchor: target.getBoundingClientRect() }), 500)
    }
    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('scroll', hide, true)
    document.addEventListener('keydown', hide, true)
    return () => {
      hide()
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('scroll', hide, true)
      document.removeEventListener('keydown', hide, true)
    }
  }, [])

  useEffect(() => {
    const element = bubble.current
    if (!tip || !element) return
    const size = element.getBoundingClientRect()
    const { anchor } = tip
    const centred = anchor.left + anchor.width / 2 - size.width / 2
    const { left, top } = place({ left: centred, top: anchor.top - 6, bottom: anchor.bottom + 6 }, size)
    Object.assign(element.style, { left: `${left}px`, top: `${top}px`, visibility: 'visible' })
  }, [tip])

  return tip ? (
    <div
      ref={bubble}
      role="tooltip"
      className="glass pointer-events-none fixed z-60 max-w-xs rounded-lg px-2.5 py-1.5 text-[13px] font-medium shadow-float"
      style={{ visibility: 'hidden', left: 0, top: 0 }}
    >
      {tip.text}
    </div>
  ) : null
}
