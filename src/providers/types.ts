export type ProviderId = 'vidrift' | 'cinelite'

export interface Episode {
  season: number
  episode: number
}

/** Both sources identify titles by TMDB id. */
export type Media = { kind: 'movie'; tmdbId: number } | ({ kind: 'tv'; tmdbId: number } & Episode)

export type Quality = 'auto' | '1080p' | '720p' | '480p'

export interface LoadOptions {
  /** A six digit hex color without the `#`. */
  accent?: string
  /** Seconds to start from. 0 starts over; null leaves it to the player. */
  resumeAt: number | null
  quality: Quality
  /** ISO 639-1 code, or '' for the player's own choice. */
  subtitle: string
  autoplay: boolean
  autoNext: boolean
  skipIntro: boolean
}

export interface Track {
  value: string
  label: string
}

export type PlayerEvent =
  | { type: 'progress'; position: number; duration: number; episode: Episode | null; finished: boolean }
  | { type: 'paused'; paused: boolean }
  | { type: 'ended' }
  /** The viewer picked another episode inside the player. */
  | { type: 'episode'; episode: Episode }
  /** The player asks us to move to the next episode. */
  | { type: 'next' }
  | { type: 'tracks'; audio: Track[]; current: string }
  | { type: 'unplayable'; reason: string }
  | { type: 'exit' }
  /** A command was refused until the viewer clicks inside the player. */
  | { type: 'needs-click' }

export interface NextEpisode extends Episode {
  name?: string
  still?: string
}

/** Playback commands. Only some sources take them; a missing method means "not supported". */
export interface Controls {
  toggle(paused: boolean): object
  skip(seconds: number): object
  setAudio(value: string): object
  /** Hands the player's own "Up next" card and button to us. */
  nextUp(next: NextEpisode | null): object
}

/**
 * A source is an embedded player: there is no stream or catalog API to call, so
 * a provider builds the page address and speaks the page's messages.
 */
export interface Provider {
  id: ProviderId
  name: string
  origin: string
  summary: string
  /** How long to wait for playback before offering another source. */
  slowAfterMs: number
  embedUrl(media: Media, options: LoadOptions): string
  /** Messages to post once the page has loaded. */
  onLoad(options: LoadOptions): object[]
  controls?: Controls
  /** Takes the data of a message already known to come from this player. */
  parseEvent(data: unknown): PlayerEvent | null
}
