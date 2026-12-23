import type { Card } from '../../metadata/normalize'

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
