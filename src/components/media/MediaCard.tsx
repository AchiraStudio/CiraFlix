import { Bookmark, BookmarkCheck, Info, Play, Search, Star } from 'lucide-react'
import { memo } from 'react'
import { Link, useNavigate } from 'react-router'
import { usePlayCard } from '../../features/player/usePlay'
import { toggleMark } from '../../library/actions'
import { useLibrary } from '../../library/store'
import type { Card } from '../../metadata/normalize'
import { libraryItems, saveable } from '../library/menu'
import { menuRef, type MenuItem } from '../menu/registry'
import { Art, PersonIcon } from './Art'

const KIND = { movie: 'Movie', tv: 'Series', person: 'Person' }

export const linkTo = (card: Pick<Card, 'type' | 'id'>) => `/${card.type}/${card.id}`

interface Props {
  card: Card
  /** Suggested to the viewer, so the menu offers "Not interested". */
  recommended?: boolean
  /** Extra menu entries for where the card is shown. */
  extra?: () => MenuItem[]
}

export const MediaCard = memo(function MediaCard({ card, recommended, extra }: Props) {
  const navigate = useNavigate()
  const playCard = usePlayCard()
  const person = card.type === 'person'
  const listed = useLibrary((s) => `${card.type}:${card.id}` in s.marks.watchlist)
  const item = saveable(card)

  const menu = (): MenuItem[] => [
    { label: 'Open details', icon: Info, onSelect: () => void navigate(linkTo(card)) },
    ...(person ? [] : [{ label: 'Play', icon: Play, onSelect: () => playCard(card) }]),
    ...libraryItems(card, recommended),
    ...(extra?.() ?? []),
    { label: 'Find similar titles', icon: Search, onSelect: () => void navigate(`/search?q=${encodeURIComponent(card.title)}`) },
  ]

  return (
    // The bookmark sits beside the link, not inside it: a button may not be nested in a link.
    // `content-visibility` skips off-screen cards but clips to the box: the padding leaves the focus ring room.
    <div ref={menuRef(menu)} className="group relative -m-1 min-w-0 p-1 [contain-intrinsic-size:auto_18rem] [content-visibility:auto]">
    <Link to={linkTo(card)} className="block rounded-control">
      <div className="overflow-hidden rounded-control">
        <Art
          path={card.poster}
          size="w342"
          alt=""
          icon={person ? PersonIcon : undefined}
          className="aspect-2/3 transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="mt-2 truncate text-[15px] font-medium">{card.title}</div>
      <div className="flex items-center gap-1.5 truncate text-[13px] text-ink-3">
        {person ? (
          <span className="truncate">{card.note ?? KIND.person}</span>
        ) : (
          <>
            {card.year && <span>{card.year}</span>}
            {card.rating !== null && (
              <span className="inline-flex items-center gap-0.5">
                <Star aria-hidden className="size-3 fill-current text-accent-text" />
                {card.rating.toFixed(1)}
              </span>
            )}
            <span className="truncate">{card.note ?? KIND[card.type]}</span>
          </>
        )}
      </div>
    </Link>
      {item && (
        <button
          type="button"
          aria-label={listed ? `Remove ${card.title} from watchlist` : `Add ${card.title} to watchlist`}
          aria-pressed={listed}
          // On a remote this is in the card's menu (hold OK).
          data-tv-skip
          data-tip={listed ? 'In your watchlist' : 'Add to watchlist'}
          onClick={() => toggleMark('watchlist', item)}
          className={`absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-full bg-black/65 text-white transition-opacity hover:bg-black/85 ${
            listed ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden'
          }`}
        >
          {listed ? <BookmarkCheck aria-hidden className="size-4 text-accent" /> : <Bookmark aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  )
})
