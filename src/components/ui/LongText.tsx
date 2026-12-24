import { useEffect, useRef, useState } from 'react'

/** Prose that is cut to a few lines, with "Read more" only when something was cut. */
export function LongText({ text, lines = 5, className = '' }: { text: string; lines?: number; className?: string }) {
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  const body = useRef<HTMLParagraphElement>(null)

  // Measured, because how much fits depends on the window.
  useEffect(() => {
    const element = body.current
    if (!element || open) return
    const observer = new ResizeObserver(() => setCut(element.scrollHeight > element.clientHeight + 1))
    observer.observe(element)
    return () => observer.disconnect()
  }, [text, open])

  return (
    <div className={`max-w-[70ch] ${className}`}>
      <p
        ref={body}
        className="leading-relaxed whitespace-pre-line break-words select-text"
        style={open ? undefined : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }}
      >
        {text}
      </p>
      {(cut || open) && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-10 text-sm font-medium text-lead-text">
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  )
}
