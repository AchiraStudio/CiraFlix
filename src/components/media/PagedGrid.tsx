import { useEffect, useMemo } from 'react'
import { useInView } from '../../hooks/useInView'
import { toCards } from '../../metadata/normalize'
import { usePages, type Query } from '../../metadata/queries'
import type { CardType } from '../../metadata/types'
import { ErrorNote } from './ErrorNote'
import { MediaCard } from './MediaCard'

export const CARD_GRID = 'mt-5 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-x-4'

/** A grid that fetches the next page as its end comes into view. */
export function PagedGrid({ path, query, type, empty }: { path: string; query?: Query; type?: CardType; empty: string }) {
  const { data, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = usePages(path, query)
  const [sentinel, atEnd] = useInView({ once: false, margin: '600px' })
  // The same card objects between renders, so MediaCard's memo holds as pages arrive.
  const cards = useMemo(() => toCards(data?.flatMap((page) => page.results), type), [data, type])

  useEffect(() => {
    if (atEnd && hasNextPage && !isFetchingNextPage && !error) void fetchNextPage()
  }, [atEnd, hasNextPage, isFetchingNextPage, error, fetchNextPage])

  if (data && !cards.length && !hasNextPage) return <p className="py-10 text-center text-ink-2">{empty}</p>

  return (
    <>
      <div className={CARD_GRID}>
        {cards.map((card) => (
          <MediaCard key={`${card.type}:${card.id}`} card={card} />
        ))}
        {(!data && !error) || isFetchingNextPage
          ? Array.from({ length: 12 }, (_, index) => <div key={index} className="skeleton aspect-2/3 rounded-control" />)
          : null}
      </div>
      {error && <ErrorNote error={error} onRetry={() => void (data ? fetchNextPage() : refetch())} />}
      <div ref={sentinel} className="h-px" />
    </>
  )
}
