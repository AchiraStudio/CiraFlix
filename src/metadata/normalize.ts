import type { CardType, Details, RawItem, Video } from './types'

/** One shape for everything shown as a card, whatever endpoint it came from. */
export interface Card {
  type: CardType
  id: number
  title: string
  year: number | null
  /** ISO date, '' when unknown. */
  date: string
  rating: number | null
  /** TMDB image paths. A person's profile picture is their poster. */
  poster: string | null
  backdrop: string | null
  overview: string
  popularity: number
  votes: number
  /** How many episodes of a series a person's credit covers. */
  episodes?: number
  genres?: number[]
  /** Department for people, role for credits. */
  note?: string
}

export function toCard(item: RawItem, fallback?: CardType): Card | null {
  const type = (item.media_type ?? fallback) as CardType | undefined
  const title = item.title ?? item.name
  if (!item.id || !title || (type !== 'movie' && type !== 'tv' && type !== 'person')) return null
  const date = item.release_date || item.first_air_date || ''
  const note = type === 'person' ? item.known_for_department : item.character || item.job
  return {
    type,
    id: item.id,
    title,
    year: Number(date.slice(0, 4)) || null,
    date,
    // A score from a handful of votes says nothing.
    rating: item.vote_average && (item.vote_count ?? 0) >= 10 ? Math.round(item.vote_average * 10) / 10 : null,
    poster: (type === 'person' ? item.profile_path : item.poster_path) ?? null,
    backdrop: item.backdrop_path ?? null,
    overview: item.overview ?? '',
    popularity: item.popularity ?? 0,
    votes: item.vote_count ?? 0,
    ...(item.episode_count && { episodes: item.episode_count }),
    ...(item.genre_ids?.length && { genres: item.genre_ids }),
    ...(note && { note }),
  }
}

/** Converts a list, dropping unusable and repeated entries. */
export function toCards(items: RawItem[] | undefined, fallback?: CardType): Card[] {
  const seen = new Set<string>()
  return (items ?? []).flatMap((item) => {
    const card = toCard(item, fallback)
    const key = card && `${card.type}:${card.id}`
    if (!card || !key || seen.has(key)) return []
    seen.add(key)
    return [card]
  })
}

export function trailerOf(details: Details): Video | null {
  const videos = (details.videos?.results ?? []).filter((v) => v.site === 'YouTube' && /^[\w-]{6,}$/.test(v.key))
  const rank = (v: Video) => (v.type === 'Trailer' ? 2 : v.type === 'Teaser' ? 1 : 0) * 2 + (v.official ? 1 : 0)
  return videos.filter((v) => rank(v) >= 2).sort((a, b) => rank(b) - rank(a))[0] ?? null
}

/** Minutes for a film, or for one episode of a series. TMDB often leaves the latter's list empty. */
export const runtimeOf = (details: Details): number | null =>
  details.runtime || details.episode_run_time?.[0] || details.last_episode_to_air?.runtime || null

export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes) return ''
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(`${iso}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export const today = () => new Date().toLocaleDateString('en-CA')

const languageNames = new Intl.DisplayNames(undefined, { type: 'language' })
export const languageName = (code: string) => languageNames.of(code) ?? code
