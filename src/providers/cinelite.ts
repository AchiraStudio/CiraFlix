import { fields, isHexColor, mediaPath, progress, withQuery } from './shared'
import type { Provider } from './types'

const origin = 'https://embed.cinelite.st'

export const cinelite: Provider = {
  id: 'cinelite',
  name: 'CineLite',
  origin,
  summary: 'Tries several servers, which can take up to a minute.',
  slowAfterMs: 75_000,

  // Subtitles, autoplay and intro skipping have no option here; its own menus handle them.
  embedUrl(media, options) {
    return withQuery(`${origin}/${mediaPath(media)}`, {
      ...(isHexColor(options.accent) && { color: options.accent }),
      // Without `t` it resumes from its own memory; `t=0` clears that.
      ...(options.resumeAt !== null && { t: String(Math.floor(options.resumeAt)) }),
      ...(options.quality !== 'auto' && { quality: options.quality }),
    })
  },

  onLoad: () => [],

  parseEvent(data) {
    const message = fields(data)
    switch (message.type) {
      case 'CINELITE_PLAYBACK_PROGRESS': {
        const payload = fields(message.payload)
        return progress(payload, payload.completed === true)
      }
      case 'CINELITE_EXIT_PLAYER':
        return { type: 'exit' }
      default:
        return null
    }
  },
}
