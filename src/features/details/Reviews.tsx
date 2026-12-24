import { Star } from 'lucide-react'
import { useState } from 'react'
import { Art, PersonIcon } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { Button } from '../../components/ui/Button'
import { LongText } from '../../components/ui/LongText'
import { useInView } from '../../hooks/useInView'
import { formatDate } from '../../metadata/normalize'
import { useReviews } from '../../metadata/queries'
import { plainText } from '../../metadata/text'
import type { MediaType, Review } from '../../metadata/types'

const FIRST = 3

function Entry({ review }: { review: Review }) {
  const { rating, avatar_path: avatar } = review.author_details ?? {}
  return (
    <li className="flex gap-3 py-5 sm:gap-4">
      {/* Old avatars are full web addresses, which the app does not load. */}
      <Art path={avatar && !avatar.startsWith('/http') ? avatar : null} size="w92" alt="" icon={PersonIcon} className="size-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-semibold">{review.author || 'Anonymous'}</h3>
          {typeof rating === 'number' && (
            <span className="inline-flex items-center gap-1 text-sm font-medium">
              <Star aria-hidden className="size-3.5 fill-current text-accent-text" />
              {rating}/10
            </span>
          )}
          <span className="text-[13px] text-ink-3">{formatDate(review.created_at.slice(0, 10))}</span>
        </div>
        <LongText text={plainText(review.content)} lines={4} className="mt-1.5 text-[15px] text-ink-2" />
      </div>
    </li>
  )
}

/** What TMDB members wrote. Fetched once the section is nearly on screen. */
export function Reviews({ type, id }: { type: MediaType; id: number }) {
  const [ref, inView] = useInView()
  const [all, setAll] = useState(false)
  const { data, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useReviews(type, id, inView)
  const reviews = data?.flatMap((page) => page.results) ?? []
  const total = data?.[0]?.total_results ?? 0
  const shown = all ? reviews : reviews.slice(0, FIRST)

  return (
    <section ref={ref} className="mt-10 max-w-4xl">
      <h2 className="text-xl font-semibold">
        Reviews {total > 0 && <span className="font-normal text-ink-3 tabular-nums">{total}</span>}
      </h2>
      {error && <ErrorNote error={error} onRetry={() => void (data ? fetchNextPage() : refetch())} />}
      {!data && !error && <div className="skeleton mt-3 h-24 rounded-control" />}
      {data && !reviews.length && <p className="mt-2 text-ink-2">No one has reviewed this on TMDB yet.</p>}
      <ul className="divide-y divide-line">
        {shown.map((review) => (
          <Entry key={review.id} review={review} />
        ))}
      </ul>
      {!all && total > FIRST && (
        <Button variant="secondary" onClick={() => setAll(true)}>
          Show more reviews
        </Button>
      )}
      {all && hasNextPage && (
        <Button variant="secondary" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? 'Loading…' : 'Load more reviews'}
        </Button>
      )}
    </section>
  )
}
