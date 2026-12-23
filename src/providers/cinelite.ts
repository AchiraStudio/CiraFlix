import { fields, isHexColor, progress, withQuery } from './shared'
import type { Provider } from './types'

const origin = 'https://embed.cinelite.st'

export const cinelite: Provider = {
  id: 'cinelite',
  name: 'CineLite',
  origin,
  summary: 'Tries several servers, which can take up to a minute.',
  slowAfterMs: 75_000,

  embedUrl(media, accent) {
    const path = media.kind === 'movie' ? `movie/${media.tmdbId}` : `tv/${media.tmdbId}/${media.season}/${media.episode}`
    return withQuery(`${origin}/${path}`, isHexColor(accent) ? { color: accent } : {})
  },

  parseEvent(data) {
    const message = fields(data)
    switch (message.type) {
      case 'CINELITE_PLAYBACK_PROGRESS':
        return progress(fields(message.payload))
      case 'CINELITE_EXIT_PLAYER':
        return { type: 'exit' }
      default:
        return null
    }
  },
}
