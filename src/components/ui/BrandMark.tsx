/** An open "C" orbit with a single orange point where the ring breaks. Same geometry as app-icon.svg. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path d="M22.4 8.4A10 10 0 1 0 22.4 23.6" fill="none" stroke="var(--sky)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="25.5" cy="16" r="3.5" fill="var(--tangerine)" />
    </svg>
  )
}
