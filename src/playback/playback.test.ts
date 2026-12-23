import { describe, expect, it } from 'vitest'
import type { Media } from '../providers'
import { nextEpisode, previousEpisode } from './episodes'
import { continueWatching, lastEpisode, resumeAt, sanitizeEntries, withEntry, type Entries, type Watched } from './progress'

const movie: Media = { kind: 'movie', tmdbId: 1 }
const episode = (season: number, number: number): Media => ({ kind: 'tv', tmdbId: 2, season, episode: number })

function watched(media: Media, position: number, updatedAt: number, duration = 1000): Watched {
  return {
    type: media.kind,
    id: media.tmdbId,
    ...(media.kind === 'tv' && { season: media.season, episode: media.episode }),
    title: 't',
    poster: null,
    backdrop: null,
    position,
    duration,
    updatedAt,
  }
}

const store = (...items: [Media, number, number][]): Entries =>
  items.reduce((all, [media, position, at]) => withEntry(all, media, watched(media, position, at)), {} as Entries)

describe('progress', () => {
  it('resumes only something started and not finished', () => {
    expect(resumeAt(store([movie, 400, 1]), movie)).toBe(400)
    expect(resumeAt(store([movie, 10, 1]), movie)).toBe(0)
    expect(resumeAt(store([movie, 950, 1]), movie)).toBe(0)
    expect(resumeAt({}, movie)).toBe(0)
  })

  it('lists each title once, newest first, with what is up next', () => {
    const entries = store([movie, 400, 1], [episode(1, 1), 990, 2], [episode(1, 2), 0, 3])
    expect(continueWatching(entries).map((e) => [e.id, e.episode])).toEqual([
      [2, 2],
      [1, undefined],
    ])
    expect(lastEpisode(entries, 2)).toEqual({ season: 1, episode: 2 })
    expect(continueWatching(store([movie, 990, 1]))).toEqual([])
  })

  it('keeps the store bounded and rejects junk', () => {
    let entries: Entries = {}
    for (let i = 0; i < 320; i++) entries = withEntry(entries, { kind: 'movie', tmdbId: i }, watched({ kind: 'movie', tmdbId: i }, 50, i))
    expect(Object.keys(entries)).toHaveLength(300)
    expect(entries['movie:0']).toBeUndefined()
    expect(sanitizeEntries({ a: null, b: { type: 'x' }, 'movie:1': watched(movie, 5, 1) })).toHaveProperty('movie:1')
    expect(Object.keys(sanitizeEntries({ a: null, b: { type: 'x' } }))).toEqual([])
  })
})

describe('episodes', () => {
  const seasons = [
    { season_number: 0, episode_count: 3 },
    { season_number: 1, episode_count: 2 },
    { season_number: 2, episode_count: 2 },
  ]

  it('steps across seasons and skips specials', () => {
    expect(nextEpisode(seasons, { season: 1, episode: 1 })).toEqual({ season: 1, episode: 2 })
    expect(nextEpisode(seasons, { season: 1, episode: 2 })).toEqual({ season: 2, episode: 1 })
    expect(nextEpisode(seasons, { season: 2, episode: 2 })).toBeNull()
    expect(previousEpisode(seasons, { season: 2, episode: 1 })).toEqual({ season: 1, episode: 2 })
    expect(previousEpisode(seasons, { season: 1, episode: 1 })).toBeNull()
  })

  it('stops at the last episode broadcast', () => {
    expect(nextEpisode(seasons, { season: 2, episode: 1 }, { season: 2, episode: 1 })).toBeNull()
  })
})
