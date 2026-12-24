import { describe, expect, it } from 'vitest'
import type { RawItem } from '../../metadata/types'
import { age, arrange, latest, personCredits } from './credits'

const film = (id: number, patch: Partial<RawItem> = {}): RawItem => ({ id, media_type: 'movie', title: `Film ${id}`, poster_path: '/p.jpg', vote_count: 100, ...patch })

describe('person credits', () => {
  it('keeps one card per title and names every job on it', () => {
    const cards = personCredits([film(1, { job: 'Director' }), film(1, { job: 'Writer' }), film(1, { job: 'Writer' }), film(2)])
    expect(cards.map((c) => [c.id, c.note])).toEqual([[1, 'Director, Writer'], [2, undefined]])
  })

  it('filters by kind and text, and sorts with undated work where it belongs', () => {
    const cards = personCredits([
      film(1, { release_date: '2001-01-01', vote_average: 5 }),
      film(2, { release_date: '', character: 'The Pilot' }),
      film(3, { release_date: '2020-06-01', vote_average: 9 }),
      film(4, { media_type: 'tv', first_air_date: '2010-01-01', vote_average: 7 }),
    ])
    const ids = (order: 'newest' | 'oldest' | 'rating', type: 'all' | 'movie' = 'all', text = '') => arrange(cards, { type, order, text }).map((c) => c.id)
    expect(ids('newest')).toEqual([2, 3, 4, 1])
    expect(ids('oldest')).toEqual([1, 4, 3, 2])
    expect(ids('rating', 'movie')).toEqual([3, 1, 2])
    expect(ids('newest', 'all', 'pilot')).toEqual([2])
    expect(latest(cards, '2015-01-01').map((c) => c.id)).toEqual([4, 1])
  })

  it('counts age by birthdays passed', () => {
    expect(age('1970-07-30', '2026-07-29')).toBe(55)
    expect(age('1970-07-30', '2026-07-30')).toBe(56)
  })
})
