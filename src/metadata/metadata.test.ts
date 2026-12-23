import { describe, expect, it } from 'vitest'
import { discoverQuery, listPath, readFilters } from '../features/discover/filters'
import { filmography, knownFor } from '../features/person/credits'
import { addTerm } from '../features/search/history'
import { formatRuntime, toCard, toCards, trailerOf } from './normalize'
import type { Details, Video } from './types'

describe('cards', () => {
  it('reads films, series and people into one shape', () => {
    expect(toCard({ id: 1, title: 'Film', release_date: '2010-07-15', vote_average: 8.36, vote_count: 100 }, 'movie')).toMatchObject({
      type: 'movie',
      year: 2010,
      rating: 8.4,
    })
    expect(toCard({ id: 2, name: 'Show', media_type: 'tv', vote_average: 9, vote_count: 2 })).toMatchObject({ type: 'tv', rating: null })
    expect(toCard({ id: 3, name: 'Actor', profile_path: '/p.jpg', known_for_department: 'Acting' }, 'person')).toMatchObject({
      poster: '/p.jpg',
      note: 'Acting',
    })
  })

  it('drops unusable and repeated entries', () => {
    expect(toCards([{ id: 1, title: 'A' }, { id: 1, title: 'A' }, { id: 2 }, { id: 3, title: 'C', media_type: 'collection' }], 'movie')).toHaveLength(1)
  })

  it('prefers an official YouTube trailer and rejects odd keys', () => {
    const video = (over: Partial<Video>): Video => ({ id: 'x', key: 'abcdef123', site: 'YouTube', type: 'Trailer', name: 'n', official: false, ...over })
    const of = (results: Video[]) => trailerOf({ videos: { results } } as Details)
    expect(of([video({ type: 'Teaser', key: 'teaser1' }), video({ key: 'fan1234' }), video({ key: 'real123', official: true })])?.key).toBe('real123')
    expect(of([video({ type: 'Featurette' })])).toBeNull()
    expect(of([video({ key: 'x?autoplay=1&a' }), video({ site: 'Vimeo' })])).toBeNull()
  })

  it('formats runtimes', () => {
    expect([formatRuntime(148), formatRuntime(45), formatRuntime(0)]).toEqual(['2h 28m', '45m', ''])
  })
})

describe('discover filters', () => {
  const read = (query: string) => readFilters(new URLSearchParams(query))

  it('ignores anything in the address that is not a real filter', () => {
    expect(read('view=nope&year=19x9&genres=28,abc&language=English&sort=drop')).toMatchObject({
      view: 'browse',
      year: '',
      genres: ['28'],
      language: '',
      sort: 'popular',
    })
  })

  it('uses the right TMDB parameters for films and series', () => {
    expect(discoverQuery(read('genres=28,12&year=1999&rating=7'), '2026-12-23')).toEqual({
      sort_by: 'popularity.desc',
      with_genres: '28,12',
      primary_release_year: '1999',
      'vote_average.gte': '7',
      'vote_count.gte': '100',
    })
    expect(discoverQuery(read('type=tv&sort=newest&year=2020'), '2026-12-23')).toEqual({
      sort_by: 'first_air_date.desc',
      first_air_date_year: '2020',
      'vote_count.gte': '20',
      'first_air_date.lte': '2026-12-23',
    })
    expect(listPath('now_playing', 'tv')).toBe('tv/on_the_air')
  })
})

it('keeps recent searches unique and newest first', () => {
  expect(addTerm(['dune', 'alien'], ' Alien ')).toEqual(['Alien', 'dune'])
  expect(addTerm(['dune'], '   ')).toEqual(['dune'])
})

it('orders a filmography and leaves talk shows out of "known for"', () => {
  const cards = toCards(
    [
      { id: 1, title: 'Old', release_date: '1999-01-01', poster_path: '/a', vote_count: 900 },
      { id: 2, title: 'Unreleased', poster_path: '/b', vote_count: 100 },
      { id: 3, title: 'Chat show', poster_path: '/c', vote_count: 9000, character: 'Self - Guest' },
      { id: 4, title: 'One guest spot', release_date: '1990-01-01', poster_path: '/d', vote_count: 9000, episode_count: 1 },
    ],
    'movie',
  )
  expect(filmography(cards).map((c) => c.id)).toEqual([2, 3, 1, 4])
  expect(knownFor(cards).map((c) => c.id)).toEqual([1, 4, 2])
})
