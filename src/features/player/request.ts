import type { Media, ProviderId } from '../../providers'
import { lastEpisode, type Artwork, type Entries } from '../../playback/progress'

/** Carried in the navigation state of the `/play` screen. */
export interface PlayRequest extends Artwork {
  media: Media
  /** Overrides the default source for this viewing. */
  source?: ProviderId
  /** Plays from the beginning, whatever was watched before. */
  startOver?: boolean
  /** A source test: leaves no trace in Continue Watching. */
  untracked?: boolean
  year?: number | null
  rating?: number | null
}

/** A series continues from the last episode touched, else starts at the first. */
export function requestFor(
  item: Artwork & { type: 'movie' | 'tv'; id: number; year?: number | null; rating?: number | null },
  entries: Entries,
): PlayRequest {
  const media: Media =
    item.type === 'movie'
      ? { kind: 'movie', tmdbId: item.id }
      : { kind: 'tv', tmdbId: item.id, ...(lastEpisode(entries, item.id) ?? { season: 1, episode: 1 }) }
  return { media, title: item.title, poster: item.poster, backdrop: item.backdrop, year: item.year, rating: item.rating }
}

/** For trying a source out. A widely carried title, so a failure points at the source. */
export const SAMPLE: PlayRequest = {
  title: 'Inception',
  media: { kind: 'movie', tmdbId: 27205 },
  poster: null,
  backdrop: null,
  untracked: true,
}
