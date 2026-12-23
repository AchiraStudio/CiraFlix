import type { Media, ProviderId } from '../../providers'

/** Carried in the navigation state of the `/play` screen. */
export interface PlayRequest {
  media: Media
  title: string
  /** Overrides the default source for this viewing. */
  source?: ProviderId
}

/** For trying a source out before browsing exists. A widely carried title, so a failure points at the source. */
export const SAMPLE: PlayRequest = { title: 'Inception', media: { kind: 'movie', tmdbId: 27205 } }
