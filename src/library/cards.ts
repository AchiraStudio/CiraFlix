import type { Card } from '../metadata/normalize'
import { titleKey, type LibraryData, type Ref, type TitleRow } from './state'

/** A saved title in the shape every card uses. */
export const cardOf = (title: TitleRow): Card => ({
  type: title.type,
  id: title.id,
  title: title.title,
  year: title.year,
  date: title.year ? String(title.year) : '',
  rating: title.rating,
  poster: title.poster,
  backdrop: title.backdrop,
  overview: '',
  popularity: 0,
  votes: 0,
  ...(title.genres && { genres: title.genres.split(',').map(Number) }),
})

export interface Saved {
  card: Card
  at: number
  /** Minutes, when known. */
  runtime: number | null
}

/** The titles in a set of marks or a collection, newest first. */
export function savedIn(titles: LibraryData['titles'], record: Record<string, number> = {}): Saved[] {
  return Object.entries(record)
    .flatMap(([key, at]) => (titles[key] ? [{ card: cardOf(titles[key]), at, runtime: titles[key].runtime }] : []))
    .sort((a, b) => b.at - a.at)
}

/** A collection in the viewer's order. Titles they have not moved come first, newest first. */
export function orderedKeys(added: Record<string, number> = {}, places: Record<string, number> = {}): string[] {
  return Object.keys(added).sort((a, b) => (places[a] ?? -1) - (places[b] ?? -1) || added[b]! - added[a]!)
}

export type Status = 'unwatched' | 'started' | 'completed'

export const STATUS_LABEL: Record<Status, string> = { unwatched: 'Unwatched', started: 'In progress', completed: 'Completed' }

/** Where the viewer is with each title. */
export function statusReader({ marks, entries }: Pick<LibraryData, 'marks' | 'entries'>): (title: Ref) => Status {
  // An entry at 0 is only the episode waiting next, not one that was played.
  const started = new Set(Object.values(entries).filter((e) => e.position > 0).map((e) => titleKey(e)))
  return (title) => {
    const key = titleKey(title)
    return key in marks.watched ? 'completed' : started.has(key) ? 'started' : 'unwatched'
  }
}

export type Sort = 'order' | 'added' | 'title' | 'year' | 'rating' | 'runtime' | 'mine'

export interface Filter {
  kind: 'all' | 'movie' | 'tv'
  status: 'all' | Status
  genre: string
  year: string
  text: string
}

export const NO_FILTER: Filter = { kind: 'all', status: 'all', genre: '', year: '', text: '' }

interface Facts {
  status: (title: Ref) => Status
  /** The viewer's own ratings, by `type:id`. */
  notes: LibraryData['notes']
}

/** Filters and orders a list. `added` and `order` keep the order it came in. */
export function arrange(list: Saved[], filter: Filter, sort: Sort, { status, notes }: Facts): Saved[] {
  const wanted = filter.text.trim().toLocaleLowerCase()
  const ref = (card: Card) => ({ type: card.type as Ref['type'], id: card.id })
  const kept = list.filter(
    ({ card }) =>
      (filter.kind === 'all' || card.type === filter.kind) &&
      (filter.status === 'all' || status(ref(card)) === filter.status) &&
      (!filter.genre || card.genres?.includes(Number(filter.genre))) &&
      (!filter.year || String(card.year) === filter.year) &&
      card.title.toLocaleLowerCase().includes(wanted),
  )
  if (sort === 'added' || sort === 'order') return kept
  const mine = ({ card }: Saved) => notes[titleKey(ref(card))]?.rating ?? 0
  return [...kept].sort((a, b) => {
    if (sort === 'title') return a.card.title.localeCompare(b.card.title)
    if (sort === 'year') return (b.card.year ?? 0) - (a.card.year ?? 0)
    // Shortest first, for "what fits tonight"; unknown lengths go last.
    if (sort === 'runtime') return (a.runtime ?? Infinity) - (b.runtime ?? Infinity) || 0
    if (sort === 'mine') return mine(b) - mine(a)
    return (b.card.rating ?? 0) - (a.card.rating ?? 0)
  })
}

/** "1 title", "3 titles". */
export const counted = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
