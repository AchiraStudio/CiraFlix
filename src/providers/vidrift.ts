import { fields, isHexColor, progress, withQuery } from './shared'
import type { Provider } from './types'

const origin = 'https://embed.vidrift.net'

export const vidrift: Provider = {
  id: 'vidrift',
  name: 'VidRift',
  origin,
  summary: 'Usually starts in a few seconds.',
  slowAfterMs: 45_000,

  embedUrl(media, accent) {
    const path = media.kind === 'movie' ? `movie/${media.tmdbId}` : `tv/${media.tmdbId}/${media.season}/${media.episode}`
    // `exit` adds a back arrow that reports to us.
    return withQuery(`${origin}/embed/${path}`, { exit: '1', ...(isHexColor(accent) && { brandColor: accent }) })
  },

  parseEvent(data) {
    const message = fields(data)
    switch (message.type) {
      case 'vidrift:progress':
        return progress(message)
      case 'vidrift:wont-play':
        return { type: 'unplayable', reason: 'VidRift has no working copy of this title right now.' }
      case 'vidrift:unreleased':
        return { type: 'unplayable', reason: 'VidRift says this title has not been released yet.' }
      case 'vidrift:exit':
        return { type: 'exit' }
      default:
        return null
    }
  },
}
