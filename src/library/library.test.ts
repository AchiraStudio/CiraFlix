import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Details } from '../metadata/types'
import { continueWatching } from '../playback/progress'
import {
  clearHistory, copyCollection, correctProgress, createCollection, editCollection, moveInCollection, queueEpisode, recordProgress, saveNote,
  setEpisodeWatched, setInCollection, setMark,
} from './actions'
import { arrange, NO_FILTER, orderedKeys, savedIn, statusReader, type Filter, type Sort } from './cards'
import { knownTitles, profileOf, recommend, seedsFrom, topGenre, topPerson, type Seed } from './recommend'
import { apply, emptyLibrary, fromSnapshot, type Change, type LibraryData } from './state'
import { useLibrary } from './store'

const DAY = 86_400_000
const NOW = 1_000 * DAY

const title = (id: number, name = `Film ${id}`, extra: Partial<Change & { op: 'title' }> = {}): Change => ({
  op: 'title', type: 'movie', id, title: name, poster: `/${id}.jpg`, backdrop: null, year: 2000 + id, rating: null, genres: null, runtime: null, ...extra,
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
      { op: 'collection', id: 'c', name: 'Later', description: '', archived: false, at: 1 },
      { op: 'item', collection: 'c', type: 'movie', id: 1, at: 2, on: true, position: null },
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
      titles: [{ type: 'movie', id: 1, title: 'Film 1', poster: '/1.jpg', backdrop: null, year: 2001, rating: null, genres: null, runtime: null }],
      marks: [{ kind: 'watchlist', type: 'movie', id: 1, at: NOW }],
      progress: [{ type: 'movie', id: 1, season: 0, episode: 0, position: 600, duration: 6000, at: NOW }],
      views: [], collections: [], items: [], notes: [], settings: [],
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
    const data = build(
      title(1, 'Zed', { genres: '28,35', runtime: 150 }), title(2, 'Alpha', { genres: '18' }), title(3, 'Mid', { runtime: 80 }),
      mark('watchlist', 1, 3), mark('watchlist', 2, 2), mark('watchlist', 3, 1), mark('watched', 2), progress(1, 600), progress(3, 0),
      { op: 'note', type: 'movie', id: 3, rating: 9, body: '', spoiler: false, at: 1 },
    )
    const list = savedIn(data.titles, data.marks.watchlist)
    const facts = { status: statusReader(data), notes: data.notes }
    const ids = (filter: Partial<Filter>, sort: Sort = 'added') => arrange(list, { ...NO_FILTER, ...filter }, sort, facts).map((s) => s.card.id)

    expect(ids({})).toEqual([1, 2, 3])
    expect(ids({}, 'title')).toEqual([2, 3, 1])
    expect(ids({}, 'year')).toEqual([3, 2, 1])
    expect(ids({}, 'runtime')).toEqual([3, 1, 2])
    expect(ids({}, 'mine')).toEqual([3, 1, 2])
    expect(ids({ kind: 'tv' })).toEqual([])
    expect(ids({ text: 'alp' })).toEqual([2])
    expect(ids({ genre: '35' })).toEqual([1])
    expect(ids({ year: '2002' })).toEqual([2])
    expect([ids({ status: 'started' }), ids({ status: 'completed' }), ids({ status: 'unwatched' })]).toEqual([[1], [2], [3]])
  })
})

describe('collections and notes', () => {
  const film = (id: number) => ({ type: 'movie' as const, id, title: `Film ${id}`, poster: null, backdrop: null })
  const keys = (id: string) => orderedKeys(useLibrary.getState().items[id], useLibrary.getState().positions[id])

  beforeEach(() => {
    vi.useFakeTimers()
    useLibrary.setState({ ...emptyLibrary(), ready: false })
  })
  afterEach(() => vi.useRealTimers())

  const filled = () => {
    const id = createCollection('Weekend', 'Short ones')!
    for (const n of [1, 2, 3]) {
      vi.advanceTimersByTime(1000)
      setInCollection(id, film(n), true)
    }
    return id
  }

  it('keeps the viewer’s order, with titles added later on top', () => {
    const id = filled()
    expect(keys(id)).toEqual(['movie:3', 'movie:2', 'movie:1'])
    moveInCollection(id, 'movie:1', -1)
    expect(keys(id)).toEqual(['movie:3', 'movie:1', 'movie:2'])
    moveInCollection(id, 'movie:3', -1) // already first
    setInCollection(id, film(4), true)
    expect(keys(id)).toEqual(['movie:4', 'movie:3', 'movie:1', 'movie:2'])
  })

  it('copies a collection with its order and description, and archives without deleting', () => {
    const id = filled()
    moveInCollection(id, 'movie:1', -1)
    const copy = copyCollection(id)!
    expect(useLibrary.getState().collections[copy]).toMatchObject({ name: 'Weekend copy', description: 'Short ones' })
    expect(keys(copy)).toEqual(keys(id))
    editCollection(id, { archived: true })
    expect(useLibrary.getState().collections[id]).toMatchObject({ name: 'Weekend', archived: true })
    expect(keys(id)).toHaveLength(3)
  })

  it('keeps a rating and note until both are cleared, and through clearing history', () => {
    saveNote(film(1), { rating: 8, body: '  Loved the end  ', spoiler: true })
    expect(useLibrary.getState().notes['movie:1']).toMatchObject({ rating: 8, body: 'Loved the end', spoiler: true })
    clearHistory()
    saveNote(film(1), { rating: 7, body: '', spoiler: true })
    expect(useLibrary.getState().notes['movie:1']).toMatchObject({ rating: 7, spoiler: false })
    saveNote(film(1), { rating: null, body: '', spoiler: false })
    expect(useLibrary.getState().notes).toEqual({})
  })

  it('corrects a position without moving the entry, and finishing a film marks it watched', () => {
    recordProgress({ kind: 'movie', tmdbId: 1 }, film(1), 600, 6000)
    const entry = useLibrary.getState().entries['movie:1']!
    vi.advanceTimersByTime(5000)
    correctProgress(entry, 9000)
    expect(useLibrary.getState().entries['movie:1']).toMatchObject({ position: 6000, updatedAt: entry.updatedAt })
    expect(useLibrary.getState().marks.watched).toHaveProperty('movie:1')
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

describe('marking episodes', () => {
  const show = { type: 'tv' as const, id: 9, title: 'Show', poster: null, backdrop: null }
  const at = (season: number, episode: number) => ({ season, episode })
  const head = () => continueWatching(useLibrary.getState().entries, useLibrary.getState().marks.watched)[0]
  const mark = (episode: number, on = true) => setEpisodeWatched(show, at(1, episode), on, { seconds: 60, next: at(1, episode + 1) })

  // Viewers act seconds apart, so give each action its own moment.
  const later = () => vi.advanceTimersByTime(1000)

  beforeEach(() => {
    vi.useFakeTimers()
    useLibrary.setState({ ...emptyLibrary(), ready: false })
  })
  afterEach(() => vi.useRealTimers())

  it('offers the following episode, and keeps a part watched one in front', () => {
    mark(1)
    expect(head()).toMatchObject({ episode: 2, position: 0 })
    later()
    recordProgress({ kind: 'tv', tmdbId: 9, season: 1, episode: 5 }, show, 40, 100)
    later()
    mark(2)
    expect(head()).toMatchObject({ episode: 5, position: 40 })
  })

  it('does not wipe a place already reached in the next episode', () => {
    recordProgress({ kind: 'tv', tmdbId: 9, season: 1, episode: 2 }, show, 40, 100)
    queueEpisode(show, at(1, 2))
    expect(head()).toMatchObject({ episode: 2, position: 40 })
  })

  it('unmarks just that episode, and the series with it', () => {
    mark(1)
    mark(2)
    setMark('watched', show, true)
    mark(1, false)
    const { entries, marks } = useLibrary.getState()
    expect(Object.keys(entries)).toEqual(['tv:9:1:2', 'tv:9:1:3'])
    expect(marks.watched).toEqual({})
  })
})
