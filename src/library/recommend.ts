/**
 * Recommendations worked out on this device. TMDB knows nothing about the viewer:
 * it only supplies, for a title, others like it. Which titles to ask about, and
 * how to order the answers, comes from the library.
 */
import { toCards, type Card } from '../metadata/normalize'
import type { Details } from '../metadata/types'
import { latestPerTitle } from '../playback/progress'
import { refOf, titleKey, type LibraryData, type Ref } from './state'

/** The parts of the library that say what the viewer is interested in. */
type Activity = Pick<LibraryData, 'titles' | 'marks' | 'entries' | 'views' | 'items' | 'collections'>

export type Reason = 'favorite' | 'watched' | 'watching' | 'watchlist' | 'viewed'

/** A title of the viewer's that says something about their taste. */
export interface Seed extends Ref {
  weight: number
  /** The strongest thing they did with it. */
  reason: Reason
  at: number
}

export interface Source {
  seed: Seed
  details: Details
}

export interface Profile {
  genres: Map<number, number>
  people: Map<number, { name: string; weight: number; titles: number }>
  decades: Map<number, number>
}

const SIGNAL: Record<Reason, number> = { favorite: 3, watched: 2, watching: 1.5, watchlist: 1, viewed: 0.4 }
/** Taste moves on: a signal counts for half after this long, but never for nothing. */
const HALF_LIFE = 60 * 24 * 60 * 60 * 1000
const FLOOR = 0.25

export function seedsFrom(library: Activity, now: number, since = 0, limit = 8): Seed[] {
  const seeds = new Map<string, Seed>()
  const note = (key: string, reason: Reason, at: number) => {
    if (at < since || key in library.marks.hidden) return
    const weight = SIGNAL[reason] * Math.max(FLOOR, 0.5 ** ((now - at) / HALF_LIFE))
    const seed = seeds.get(key)
    if (!seed) return void seeds.set(key, { ...refOf(key), weight, reason, at })
    seed.weight += weight
    seed.at = Math.max(seed.at, at)
    if (SIGNAL[reason] > SIGNAL[seed.reason]) seed.reason = reason
  }

  for (const reason of ['favorite', 'watched', 'watchlist'] as const) {
    for (const [key, at] of Object.entries(library.marks[reason])) note(key, reason, at)
  }
  for (const entry of latestPerTitle(library.entries)) {
    if (entry.position > 0) note(titleKey(entry), 'watching', entry.updatedAt)
  }
  for (const [key, at] of Object.entries(library.views)) note(key, 'viewed', at)

  return [...seeds.values()].sort((a, b) => b.weight - a.weight || b.at - a.at).slice(0, limit)
}

/** Titles the viewer already knows about, which there is no point suggesting. */
export function knownTitles(library: Activity): Set<string> {
  const { watched, watchlist, favorite, hidden } = library.marks
  return new Set([
    ...[watched, watchlist, favorite, hidden].flatMap((record) => Object.keys(record)),
    ...Object.values(library.entries).map(titleKey),
  ])
}

const add = (map: Map<number, number>, key: number, weight: number) => map.set(key, (map.get(key) ?? 0) + weight)

const decadeOf = (date: string | undefined) => (date ? Math.floor(Number(date.slice(0, 4)) / 10) * 10 : 0)

export function profileOf(sources: Source[]): Profile {
  const profile: Profile = { genres: new Map(), people: new Map(), decades: new Map() }
  for (const { seed, details } of sources) {
    for (const genre of details.genres ?? []) add(profile.genres, genre.id, seed.weight)
    const decade = decadeOf(details.release_date || details.first_air_date)
    if (decade) add(profile.decades, decade, seed.weight)

    const credits = details.aggregate_credits ?? details.credits
    const directors = (credits?.crew ?? []).filter((p) => p.job === 'Director' || p.jobs?.some((j) => j.job === 'Director'))
    const makers = seed.type === 'tv' ? (details.created_by ?? []) : directors
    const people = new Map([...(credits?.cast ?? []).slice(0, 5), ...makers].map((p) => [p.id, p.name]))
    for (const [id, name] of people) {
      const known = profile.people.get(id) ?? { name, weight: 0, titles: 0 }
      profile.people.set(id, { name, weight: known.weight + seed.weight, titles: known.titles + 1 })
    }
  }
  return profile
}

const share = (map: Map<number, number>, key: number) => (map.get(key) ?? 0) / Math.max(1e-9, ...map.values())

/** Orders what TMDB offers for these sources by how well it fits the viewer. */
export function recommend(sources: Source[], profile: Profile, exclude: Set<string>): Card[] {
  const found = new Map<string, { card: Card; score: number }>()
  for (const { seed, details } of sources) {
    for (const [list, strength] of [
      [details.recommendations, 1],
      [details.similar, 0.35],
    ] as const) {
      for (const card of toCards(list?.results, seed.type)) {
        const key = titleKey(card as Ref)
        if (card.type === 'person' || !card.poster || exclude.has(key) || (card.type === seed.type && card.id === seed.id)) continue
        const entry = found.get(key) ?? { card, score: 0 }
        entry.score += seed.weight * strength
        found.set(key, entry)
      }
    }
  }

  const rank = ({ card, score }: { card: Card; score: number }) => {
    const genres = card.genres ?? []
    const taste = genres.reduce((sum, id) => sum + share(profile.genres, id), 0) / Math.max(1, genres.length)
    const era = share(profile.decades, decadeOf(card.date))
    return score * (1 + taste) + 0.3 * era + (card.rating ?? 5) / 20
  }
  return [...found.values()].sort((a, b) => rank(b) - rank(a)).map((entry) => entry.card)
}

/** The favorite genre among those this media type has. */
export function topGenre(profile: Profile, valid: ReadonlySet<number>): number | null {
  const [best] = [...profile.genres].filter(([id]) => valid.has(id)).sort((a, b) => b[1] - a[1])
  return best?.[0] ?? null
}

/** An actor or maker who keeps turning up. Once is chance, so it takes two titles. */
export function topPerson(profile: Profile): { id: number; name: string } | null {
  const [best] = [...profile.people].filter(([, p]) => p.titles >= 2).sort((a, b) => b[1].weight - a[1].weight)
  return best ? { id: best[0], name: best[1].name } : null
}
