import { useQueries } from '@tanstack/react-query'
import { useEffect } from 'react'
import { saveTitle, type Saveable } from '../../library/actions'
import type { Saved } from '../../library/cards'
import { runtimeOf } from '../../metadata/normalize'
import type { Details } from '../../metadata/types'
import { tmdb } from '../../platform'

/** Enough per visit to fill in a library without a burst of requests. */
const AT_ONCE = 40

/**
 * Titles saved from a card, or before runtimes and genres were kept, lack what the
 * filters need. Looks them up and stores it. Returns whether any lookup failed.
 */
export function useMissingFacts(list: Saved[]): boolean {
  const missing = list.filter(({ card, runtime }) => !card.genres || runtime === null).slice(0, AT_ONCE)
  const results = useQueries({
    queries: missing.map(({ card }) => ({
      queryKey: ['tmdb', 'facts', card.type, card.id],
      queryFn: () => tmdb.get<Details>(`${card.type}/${card.id}`, {}),
      staleTime: Infinity,
    })),
  })

  useEffect(() => {
    results.forEach(({ data }, index) => {
      const card = missing[index]?.card
      if (!data || !card || card.type === 'person') return
      const item: Saveable = {
        type: card.type,
        id: card.id,
        title: card.title,
        poster: card.poster,
        backdrop: card.backdrop,
        genres: data.genres.map((g) => g.id).join(','),
        runtime: runtimeOf(data),
      }
      // Writes nothing when the library already has it.
      saveTitle(item)
    })
  })

  return results.some((result) => result.isError)
}
