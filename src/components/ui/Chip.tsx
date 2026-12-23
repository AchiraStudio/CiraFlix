import type { ButtonHTMLAttributes } from 'react'

/** A toggle in a row of filters. */
export function Chip({ pressed, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={`min-h-10 shrink-0 rounded-control border px-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
        pressed ? 'border-transparent bg-accent text-accent-ink' : 'border-line bg-raised text-ink-2 hover:text-ink'
      } ${className}`}
      {...props}
    />
  )
}
