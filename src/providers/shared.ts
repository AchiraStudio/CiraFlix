import type { Episode, Media, PlayerEvent } from './types'

export type Fields = Record<string, unknown>

export const fields = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {})

export function episodeOf(from: Fields): Episode | null {
  const { season, episode } = from
  return Number.isInteger(season) && Number.isInteger(episode) ? { season: season as number, episode: episode as number } : null
}

export function progress(from: Fields, finished = false): PlayerEvent | null {
  const { currentTime, duration } = from
  if (typeof currentTime !== 'number' || typeof duration !== 'number') return null
  return { type: 'progress', position: currentTime, duration, episode: episodeOf(from), finished }
}

export const mediaPath = (media: Media) =>
  media.kind === 'movie' ? `movie/${media.tmdbId}` : `tv/${media.tmdbId}/${media.season}/${media.episode}`

export function withQuery(url: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString()
  return query ? `${url}?${query}` : url
}

export const isHexColor = (value: string | undefined): value is string => /^[0-9a-f]{6}$/i.test(value ?? '')
