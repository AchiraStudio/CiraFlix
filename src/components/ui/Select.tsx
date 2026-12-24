import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useCloseOnBack } from '../../platform/back'
import { place } from './placement'

interface Props<T extends string> {
  label: string
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
  className?: string
}

/** A themed dropdown with the keyboard behaviour of a native select. */
export function Select<T extends string>({ label, value, options, onChange, className = '' }: Props<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const id = useId()
  const selected = options.findIndex((o) => o.value === value)
  useCloseOnBack(() => setOpen(false), open)

  const show = () => {
    setActive(Math.max(0, selected))
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }
  const choose = (index: number) => {
    const option = options[index]
    if (option) onChange(option.value)
    close()
  }

  useLayoutEffect(() => {
    const panel = list.current
    if (!open || !panel || !button.current) return
    const anchor = button.current.getBoundingClientRect()
    panel.style.minWidth = `${anchor.width}px`
    const { left, top } = place(anchor, panel.getBoundingClientRect())
    Object.assign(panel.style, { left: `${left}px`, top: `${top}px`, visibility: 'visible' })
    panel.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id])

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      const target = event.target as Node
      if (!list.current?.contains(target) && !button.current?.contains(target)) setOpen(false)
    }
    const away = () => setOpen(false)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', away)
    }
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    const last = options.length - 1
    const move: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    }
    if (event.key in move) setActive(move[event.key]!)
    else if (event.key === 'Enter' || event.key === ' ') choose(active)
    else if (event.key === 'Escape') close()
    else if (event.key === 'Tab') return close()
    else if (event.key.length === 1) {
      const now = event.timeStamp
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + event.key.toLowerCase(), at: now }
      const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text))
      if (found >= 0) setActive(found)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${options[selected]?.label ?? ''}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          show()
        }}
        className={`inline-flex min-h-11 max-w-full items-center justify-between gap-3 rounded-control border border-line bg-sunken px-3.5 text-[15px] font-medium hover:border-ink-3 ${className}`}
      >
        <span className="truncate">{options[selected]?.label ?? label}</span>
        <ChevronDown aria-hidden className={`size-4 shrink-0 text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        createPortal(
          <ul
            ref={list}
            role="listbox"
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            className="glass fixed z-60 max-h-72 overflow-y-auto rounded-control p-1 shadow-float outline-none"
            style={{ visibility: 'hidden', left: 0, top: 0 }}
          >
            {options.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
                className={`flex min-h-10 cursor-pointer items-center justify-between gap-6 rounded-lg px-3 text-[15px] whitespace-nowrap ${index === active ? 'bg-ink/10' : ''}`}
              >
                {option.label}
                <Check aria-hidden className={`size-4 text-accent-text ${option.value === value ? '' : 'invisible'}`} />
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  )
}
