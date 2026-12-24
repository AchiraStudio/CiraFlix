import { useMemo } from 'react'
import { Link } from 'react-router'
import { useInView } from '../../hooks/useInView'
import { toCards, type Card } from '../../metadata/normalize'
import { useList, type Query } from '../../metadata/queries'
import type { CardType } from '../../metadata/types'
import { ErrorNote } from './ErrorNote'
import { MediaCard } from './MediaCard'
import { Shelf, ShelfItem, ShelfSkeleton } from './Shelf'

export function CardShelf({ title, cards, recommended }: { title: string; cards: Card[]; recommended?: boolean }) {
  if (!cards.length) return null
  return (
    <Shelf title={title}>
      {cards.map((card) => (
        <ShelfItem key={`${card.type}:${card.id}`}>
          <MediaCard card={card} recommended={recommended} />
        </ShelfItem>
      ))}
    </Shelf>
  )
}

interface Props {
  title: string
  path: string
  query?: Query
  type: CardType
  /** Where "See all" leads. */
  to?: string
  filter?: (card: Card) => boolean
  recommended?: boolean
}

/** A row filled from TMDB. It only asks for its list once it is nearly on screen. */
export function ListShelf({ title, path, query, type, to, filter, recommended }: Props) {
  const [ref, inView] = useInView()
  const { data, error, refetch } = useList(path, query, inView)
  const all = useMemo(() => toCards(data?.results, type), [data, type])
  const cards = filter ? all.filter(filter) : all

  if (data && !cards.length) return null
  return (
    <div ref={ref}>
      <Shelf
        title={title}
        action={
          to && (
            <Link to={to} className="rounded-control px-2 py-2 text-sm font-medium text-lead-text">
              See all
            </Link>
          )
        }
      >
        {error ? (
          <ErrorNote error={error} onRetry={() => void refetch()} />
        ) : data ? (
          cards.map((card) => (
            <ShelfItem key={card.id}>
              <MediaCard card={card} recommended={recommended} />
            </ShelfItem>
          ))
        ) : (
          <ShelfSkeleton />
        )}
      </Shelf>
    </div>
  )
}
