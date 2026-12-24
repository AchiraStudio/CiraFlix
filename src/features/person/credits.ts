import { toCard, type Card } from '../../metadata/normalize'
import type { RawItem } from '../../metadata/types'

/** One card per title, naming every part played or job done on it. */
export function personCredits(items: RawItem[] | undefined): Card[] {
  const titles = new Map<string, Card>()
  for (const item of items ?? []) {
    const card = toCard(item)
    if (!card || card.type === 'person') continue
    const key = `${card.type}:${card.id}`
    const seen = titles.get(key)
    if (!seen) titles.set(key, card)
    else if (card.note && !seen.note?.split(', ').includes(card.note)) seen.note = seen.note ? `${seen.note}, ${card.note}` : card.note
  }
  return [...titles.values()]
}

/** Talk show appearances would otherwise crowd out the films. */
const appearance = (card: Card) => /^(self|himself|herself)\b/i.test(card.note ?? '')

/** By how many people have rated it, with one-off guest spots pushed down. */
const weight = (card: Card) => (card.episodes && card.episodes < 5 ? card.votes / 20 : card.votes)

export const knownFor = (credits: Card[]): Card[] =>
  credits
    .filter((card) => !appearance(card) && card.poster)
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, 15)

/** Newest first, with undated (usually unreleased) work on top. */
export const filmography = (credits: Card[]): Card[] =>
  [...credits].sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'))

export const ORDERS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'popular', label: 'Best known' },
] as const

export type Order = (typeof ORDERS)[number]['value']

export function arrange(credits: Card[], { type, order, text }: { type: 'all' | 'movie' | 'tv'; order: Order; text: string }): Card[] {
  const needle = text.trim().toLocaleLowerCase()
  const kept = credits.filter(
    (card) => (type === 'all' || card.type === type) && (!needle || `${card.title} ${card.note ?? ''}`.toLocaleLowerCase().includes(needle)),
  )
  if (order === 'newest') return filmography(kept)
  // Undated work goes last here: it is not the oldest.
  if (order === 'oldest') return kept.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  if (order === 'rating') return kept.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.votes - a.votes)
  return kept.sort((a, b) => weight(b) - weight(a))
}

/** The newest work that is already out. */
export const latest = (credits: Card[], today: string): Card[] =>
  filmography(credits.filter((card) => card.date && card.date <= today && card.poster && !appearance(card))).slice(0, 15)

export function age(birthday: string, until: string): number {
  const years = Number(until.slice(0, 4)) - Number(birthday.slice(0, 4))
  return until.slice(5) < birthday.slice(5) ? years - 1 : years
}
