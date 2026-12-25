import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

/** A titled, horizontally scrolling row. */
export function Shelf({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const step = (direction: 1 | -1) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <section className="group/shelf mt-8">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
        <div className="flex items-center gap-1">
          {action}
          <div data-tv-skip className="hidden opacity-0 transition-opacity group-focus-within/shelf:opacity-100 group-hover/shelf:opacity-100 [@media(hover:hover)]:flex">
            {([-1, 1] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                aria-label={direction < 0 ? `Scroll ${title} back` : `Scroll ${title} forward`}
                onClick={() => step(direction)}
                className="inline-flex size-10 items-center justify-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink"
              >
                {direction < 0 ? <ChevronLeft aria-hidden className="size-5" /> : <ChevronRight aria-hidden className="size-5" />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* The vertical padding leaves room for cards to grow on hover. */}
      <div ref={track} className="-mx-2 flex snap-x scroll-px-2 gap-3 overflow-x-auto overscroll-x-contain px-2 py-2 sm:gap-4">
        {children}
      </div>
    </section>
  )
}

export const ShelfItem = ({ children, wide = false }: { children: ReactNode; wide?: boolean }) => (
  <div className={`shrink-0 snap-start ${wide ? 'w-64 sm:w-72' : 'w-32 sm:w-40'}`}>{children}</div>
)

export const ShelfSkeleton = () =>
  Array.from({ length: 8 }, (_, index) => (
    <ShelfItem key={index}>
      <div className="skeleton aspect-2/3 rounded-control" />
      <div className="skeleton mt-2 h-4 w-3/4 rounded" />
    </ShelfItem>
  ))
