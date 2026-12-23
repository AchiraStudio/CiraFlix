import { Info, Play, Search, Star } from 'lucide-react'
import { memo } from 'react'
import { Link, useNavigate } from 'react-router'
import { usePlayCard } from '../../features/player/usePlay'
import type { Card } from '../../metadata/normalize'
import { menuRef, type MenuItem } from '../menu/registry'
import { Art, PersonIcon } from './Art'

const KIND = { movie: 'Movie', tv: 'Series', person: 'Person' }

export const linkTo = (card: Pick<Card, 'type' | 'id'>) => `/${card.type}/${card.id}`

export const MediaCard = memo(function MediaCard({ card }: { card: Card }) {
  const navigate = useNavigate()
  const playCard = usePlayCard()
  const person = card.type === 'person'

  const menu = (): MenuItem[] => [
    { label: 'Open details', icon: Info, onSelect: () => void navigate(linkTo(card)) },
    ...(person ? [] : [{ label: 'Play', icon: Play, onSelect: () => playCard(card) }]),
    { label: 'Find similar titles', icon: Search, onSelect: () => void navigate(`/search?q=${encodeURIComponent(card.title)}`) },
  ]

  return (
    <Link to={linkTo(card)} ref={menuRef(menu)} className="group block min-w-0 rounded-control [content-visibility:auto]">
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
  )
})
