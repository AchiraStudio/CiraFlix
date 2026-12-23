import type { Card } from '../metadata/normalize'
import type { LibraryData, TitleRow } from './state'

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
})

export interface Saved {
  card: Card
  at: number
}

/** The titles in a set of marks or a collection, newest first. */
export function savedIn(titles: LibraryData['titles'], record: Record<string, number> = {}): Saved[] {
  return Object.entries(record)
    .flatMap(([key, at]) => (titles[key] ? [{ card: cardOf(titles[key]), at }] : []))
    .sort((a, b) => b.at - a.at)
}

export type Sort = 'added' | 'title' | 'year' | 'rating'
export type Kind = 'all' | 'movie' | 'tv'

/** Filters and orders a list. `added` keeps the order it came in. */
export function arrange(list: Saved[], kind: Kind, sort: Sort, text = ''): Saved[] {
  const wanted = text.trim().toLowerCase()
  const kept = list.filter(({ card }) => (kind === 'all' || card.type === kind) && card.title.toLowerCase().includes(wanted))
  if (sort === 'added') return kept
  return [...kept].sort((a, b) => {
    if (sort === 'title') return a.card.title.localeCompare(b.card.title)
    if (sort === 'year') return (b.card.year ?? 0) - (a.card.year ?? 0)
    return (b.card.rating ?? 0) - (a.card.rating ?? 0)
  })
}

/** "1 title", "3 titles". */
export const counted = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
