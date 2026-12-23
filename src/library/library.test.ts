import { describe, expect, it } from 'vitest'
import type { Details } from '../metadata/types'
import { continueWatching } from '../playback/progress'
import { arrange, savedIn } from './cards'
import { knownTitles, profileOf, recommend, seedsFrom, topGenre, topPerson, type Seed } from './recommend'
import { apply, emptyLibrary, fromSnapshot, type Change, type LibraryData } from './state'

const DAY = 86_400_000
const NOW = 1_000 * DAY

const title = (id: number, name = `Film ${id}`, extra: Partial<Change & { op: 'title' }> = {}): Change => ({
  op: 'title', type: 'movie', id, title: name, poster: `/${id}.jpg`, backdrop: null, year: 2000 + id, rating: null, ...extra,
})
const mark = (kind: 'watchlist' | 'favorite' | 'watched' | 'hidden', id: number, at = NOW, on = true): Change => ({
  op: 'mark', kind, type: 'movie', id, at, on,
})
const progress = (id: number, position: number, at = NOW): Change => ({
  op: 'progress', type: 'movie', id, season: 0, episode: 0, position, duration: 100 * 60, at,
})
const build = (...changes: Change[]): LibraryData => changes.reduce(apply, emptyLibrary())

describe('library state', () => {
  it('keeps what a sparser title update lacks, and renames progress with it', () => {
    const data = build(title(1, 'Old name'), progress(1, 600), title(1, 'New name', { poster: null, year: null }))
    expect(data.titles['movie:1']).toMatchObject({ title: 'New name', poster: '/1.jpg', year: 2001 })
    expect(data.entries['movie:1']).toMatchObject({ title: 'New name', position: 600 })
  })

  it('forgets history but keeps lists and collections', () => {
    const data = build(
      title(1), progress(1, 600), mark('watched', 1), mark('watchlist', 1),
      { op: 'collection', id: 'c', name: 'Later', at: 1 },
      { op: 'item', collection: 'c', type: 'movie', id: 1, at: 2, on: true },
      { op: 'view', type: 'movie', id: 1, at: 3 },
      { op: 'clearHistory' },
    )
    expect([data.entries, data.views, data.marks.watched]).toEqual([{}, {}, {}])
    expect(Object.keys(data.marks.watchlist)).toEqual(['movie:1'])
    expect(data.items.c).toEqual({ 'movie:1': 2 })
    const gone = apply(data, { op: 'deleteCollection', id: 'c' })
    expect([gone.collections, gone.items]).toEqual([{}, {}])
  })

  it('reads a saved snapshot the same way as the changes that made it', () => {
    const saved = fromSnapshot({
      titles: [{ type: 'movie', id: 1, title: 'Film 1', poster: '/1.jpg', backdrop: null, year: 2001, rating: null }],
      marks: [{ kind: 'watchlist', type: 'movie', id: 1, at: NOW }],
      progress: [{ type: 'movie', id: 1, season: 0, episode: 0, position: 600, duration: 6000, at: NOW }],
      views: [], collections: [], items: [],
    })
    expect(saved).toEqual(build(title(1), mark('watchlist', 1), progress(1, 600)))
  })

  it('drops a title marked watched from Continue Watching until it is played again', () => {
    const data = build(title(1), progress(1, 600, 10), mark('watched', 1, 20))
    expect(continueWatching(data.entries, data.marks.watched)).toEqual([])
    const again = apply(data, progress(1, 700, 30))
    expect(continueWatching(again.entries, again.marks.watched)).toHaveLength(1)
  })

  it('filters and sorts a list', () => {
    const data = build(title(1, 'Zed'), title(2, 'Alpha'), mark('watchlist', 1, 2), mark('watchlist', 2, 1))
    const list = savedIn(data.titles, data.marks.watchlist)
    expect(list.map((s) => s.card.title)).toEqual(['Zed', 'Alpha'])
    expect(arrange(list, 'all', 'title').map((s) => s.card.title)).toEqual(['Alpha', 'Zed'])
    expect(arrange(list, 'all', 'year').map((s) => s.card.id)).toEqual([2, 1])
    expect(arrange(list, 'tv', 'added')).toEqual([])
    expect(arrange(list, 'all', 'added', 'alp')).toHaveLength(1)
  })
})

describe('recommendations', () => {
  it('weighs favorites over views, recent over old, and skips hidden or reset activity', () => {
    const data = build(
      mark('favorite', 1), { op: 'view', type: 'movie', id: 2, at: NOW },
      mark('watched', 3, NOW - 600 * DAY), mark('watched', 4), mark('hidden', 4),
    )
    expect(seedsFrom(data, NOW).map((s) => [s.id, s.reason])).toEqual([[1, 'favorite'], [3, 'watched'], [2, 'viewed']])
    expect(seedsFrom(data, NOW, NOW - DAY).map((s) => s.id)).toEqual([1, 2])
    expect(seedsFrom(emptyLibrary(), NOW)).toEqual([])
    expect(knownTitles(data)).toEqual(new Set(['movie:1', 'movie:3', 'movie:4']))
  })

  const seed = (id: number, weight: number): Seed => ({ type: 'movie', id, weight, reason: 'watched', at: NOW })
  const item = (id: number, genres: number[]) => ({ id, title: `R${id}`, poster_path: '/p', genre_ids: genres })
  const details = (genres: number[], cast: number[], recommended: ReturnType<typeof item>[]): Details =>
    ({
      id: 0,
      genres: genres.map((id) => ({ id, name: `g${id}` })),
      production_companies: [],
      release_date: '2011-01-01',
      credits: { cast: cast.map((id) => ({ id, name: `p${id}`, profile_path: null })), crew: [] },
      recommendations: { page: 1, total_pages: 1, total_results: recommended.length, results: recommended },
    }) as Details

  const sources = [
    { seed: seed(1, 2), details: details([28], [7, 8], [item(10, [18]), item(11, [28]), item(12, [28])]) },
    { seed: seed(2, 2), details: details([28, 18], [7], [item(12, [28]), item(13, [99])]) },
  ]

  it('ranks what several titles agree on, then what fits the viewer’s genres', () => {
    const profile = profileOf(sources)
    expect(recommend(sources, profile, new Set(['movie:13'])).map((c) => c.id)).toEqual([12, 11, 10])
  })

  it('names a favorite genre the media type has, and a person seen twice', () => {
    const profile = profileOf(sources)
    expect(topGenre(profile, new Set([28, 18]))).toBe(28)
    expect(topGenre(profile, new Set([10759]))).toBeNull()
    expect(topPerson(profile)).toEqual({ id: 7, name: 'p7' })
    expect(topPerson(profileOf(sources.slice(0, 1)))).toBeNull()
  })
})
