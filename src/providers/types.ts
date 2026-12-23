export type ProviderId = 'vidrift' | 'cinelite'

/** Both sources identify titles by TMDB id. */
export type Media =
  | { kind: 'movie'; tmdbId: number }
  | { kind: 'tv'; tmdbId: number; season: number; episode: number }

export type PlayerEvent =
  | { type: 'progress'; position: number; duration: number }
  | { type: 'unplayable'; reason: string }
  | { type: 'exit' }

/**
 * A source is an embedded player: there is no stream or catalog API to call, so
 * a provider builds the page address and reads what the page reports back.
 */
export interface Provider {
  id: ProviderId
  name: string
  origin: string
  summary: string
  /** How long to wait for playback before offering another source. */
  slowAfterMs: number
  /** `accent` is a six digit hex color without the `#`. */
  embedUrl(media: Media, accent?: string): string
  /** Takes the data of a message already known to come from this player. */
  parseEvent(data: unknown): PlayerEvent | null
}
