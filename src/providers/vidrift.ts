import { episodeOf, fields, isHexColor, mediaPath, progress, withQuery } from './shared'
import type { Provider, Track } from './types'

const origin = 'https://embed.vidrift.net'

const tracks = (value: unknown): Track[] =>
  (Array.isArray(value) ? value : []).map(fields).flatMap(({ value, label }) =>
    typeof value === 'string' && typeof label === 'string' ? [{ value, label }] : [],
  )

export const vidrift: Provider = {
  id: 'vidrift',
  name: 'VidRift',
  origin,
  summary: 'Usually starts in a few seconds.',
  slowAfterMs: 45_000,

  embedUrl(media, options) {
    return withQuery(`${origin}/embed/${mediaPath(media)}`, {
      // Adds a back arrow that reports to us.
      exit: '1',
      ...(isHexColor(options.accent) && { brandColor: options.accent }),
      ...(options.subtitle && { sub: options.subtitle }),
      ...(!options.autoplay && { autoplay: '0' }),
      autonext: options.autoNext ? '1' : '0',
      ...(options.skipIntro && { autoskip: '1' }),
    })
  },

  onLoad(options) {
    return [
      // Answered with the audio tracks, then again whenever they change.
      { type: 'vidrift:get-state' },
      ...(options.resumeAt ? [{ type: 'vidrift:resume', currentTime: options.resumeAt }] : []),
      ...(options.quality === 'auto' ? [] : [{ type: 'vidrift:quality-preference', label: options.quality }]),
    ]
  },

  controls: {
    toggle: (paused) => ({ type: paused ? 'vidrift:play' : 'vidrift:pause' }),
    skip: (seconds) => ({ type: 'vidrift:skip', seconds }),
    setAudio: (value) => ({ type: 'vidrift:set', audio: value }),
    nextUp: (next) => ({ type: 'vidrift:nextup-info', next }),
  },

  parseEvent(data) {
    const message = fields(data)
    switch (message.type) {
      case 'vidrift:progress':
        return progress(message)
      case 'vidrift:paused':
        return { type: 'paused', paused: true }
      case 'vidrift:unpaused':
        return { type: 'paused', paused: false }
      case 'vidrift:ended':
        return { type: 'ended' }
      case 'vidrift:episode': {
        const episode = episodeOf(message)
        return episode && { type: 'episode', episode }
      }
      case 'vidrift:nextup-play':
        return { type: 'next' }
      case 'vidrift:state':
        return { type: 'tracks', audio: tracks(message.audios), current: String(message.audio ?? '') }
      case 'vidrift:wont-play':
        return { type: 'unplayable', reason: 'VidRift has no working copy of this title right now.' }
      case 'vidrift:unreleased':
        return { type: 'unplayable', reason: 'VidRift says this title has not been released yet.' }
      case 'vidrift:exit':
        return { type: 'exit' }
      case 'vidrift:command-error':
        return message.reason === 'click-required' ? { type: 'needs-click' } : null
      default:
        return null
    }
  },
}
