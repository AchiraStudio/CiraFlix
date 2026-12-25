import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Info, Play, Star } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Art } from '../../components/media/Art'
import { linkTo } from '../../components/media/MediaCard'
import { libraryItems, saveable } from '../../components/library/menu'
import { menuRef } from '../../components/menu/registry'
import { toggleMark } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { formatRuntime, type Card } from '../../metadata/normalize'
import { useDetails } from '../../metadata/queries'
import { usePlayCard } from '../player/usePlay'

const ROTATE_MS = 9000

export function Hero({ cards }: { cards: Card[] }) {
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const reduced = useReducedMotionConfig()
  const navigate = useNavigate()
  const playCard = usePlayCard()
  const card = cards[index % cards.length]!
  const details = useDetails(card.type === 'tv' ? 'tv' : 'movie', card.id).data
  const seasons = details?.number_of_seasons
  const listed = useLibrary((s) => `${card.type}:${card.id}` in s.marks.watchlist)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const step = (by: 1 | -1) => setIndex((i) => (i + by + cards.length) % cards.length)

  useEffect(() => {
    // Rotation is motion too: leave it off when motion is reduced.
    if (held || reduced || cards.length < 2) return
    const timer = setTimeout(() => document.visibilityState === 'visible' && setIndex((i) => (i + 1) % cards.length), ROTATE_MS)
    return () => clearTimeout(timer)
  }, [index, held, reduced, cards.length])

  const meta = [
    card.year,
    details?.genres.slice(0, 2).map((g) => g.name).join(', '),
    card.type === 'tv' ? seasons && `${seasons} season${seasons > 1 ? 's' : ''}` : formatRuntime(details?.runtime),
  ].filter(Boolean)

  return (
    <section
      aria-label="Featured"
      className="bleed relative flex min-h-[min(72vh,40rem)] flex-col justify-end"
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      // A sideways swipe turns the banner; anything mostly vertical is scrolling.
      onTouchStart={(event) => (touch.current = { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY })}
      onTouchEnd={(event) => {
        const from = touch.current
        const to = event.changedTouches[0]
        if (!from || !to || cards.length < 2) return
        const across = to.clientX - from.x
        if (Math.abs(across) > 48 && Math.abs(across) > Math.abs(to.clientY - from.y) * 1.5) step(across < 0 ? 1 : -1)
      }}
      ref={menuRef(() => [
        { label: 'Play', icon: Play, onSelect: () => playCard(card) },
        { label: 'Open details', icon: Info, onSelect: () => void navigate(linkTo(card)) },
        ...libraryItems(card),
      ])}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={card.id}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
        >
          <Art path={card.backdrop} size="w1280" alt="" className="size-full" />
        </motion.div>
      </AnimatePresence>
      <div aria-hidden className="absolute inset-0 bg-linear-to-t from-bg via-bg/55 to-transparent" />
      <div aria-hidden className="absolute inset-0 bg-linear-to-r from-bg/80 to-transparent to-70%" />

      <motion.div key={card.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative max-w-2xl pb-4">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-6xl">{card.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-ink-2">
          {card.rating !== null && (
            <span className="inline-flex items-center gap-1">
              <Star aria-hidden className="size-4 fill-current text-accent-text" />
              {card.rating.toFixed(1)}
            </span>
          )}
          {meta.map((part) => (
            <span key={String(part)}>{part}</span>
          ))}
        </div>
        <p className="mt-3 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-ink-2 sm:text-base">{card.overview}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button data-tv-first onClick={() => playCard(card)}>
            <Play aria-hidden className="size-4 fill-current" />
            Play
          </Button>
          <Button variant="secondary" onClick={() => void navigate(linkTo(card))}>
            <Info aria-hidden className="size-4" />
            Details
          </Button>
          <Button
            variant="secondary"
            aria-pressed={listed}
            onClick={() => {
              const item = saveable(card)
              if (item) toggleMark('watchlist', item)
            }}
          >
            {listed ? <BookmarkCheck aria-hidden className="size-4 text-accent-text" /> : <Bookmark aria-hidden className="size-4" />}
            {listed ? 'In watchlist' : 'Watchlist'}
          </Button>
        </div>
      </motion.div>

      {cards.length > 1 && (
        <div data-tv-skip className="relative flex items-center justify-end gap-1 pb-1">
          <button
            type="button"
            aria-label="Previous featured title"
            onClick={() => step(-1)}
            className="inline-flex size-10 items-center justify-center text-ink-2 hover:text-ink"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          {cards.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show ${item.title}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className="inline-flex h-10 min-w-6 items-center justify-center"
            >
              <span className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-accent' : 'w-1.5 bg-ink-3/60'}`} />
            </button>
          ))}
          <button
            type="button"
            aria-label="Next featured title"
            onClick={() => step(1)}
            className="inline-flex size-10 items-center justify-center text-ink-2 hover:text-ink"
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      )}
    </section>
  )
}
