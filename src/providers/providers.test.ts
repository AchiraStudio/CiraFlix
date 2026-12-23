import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PROVIDER_IDS, PROVIDERS } from '.'
import { cinelite } from './cinelite'
import { vidrift } from './vidrift'

const movie = { kind: 'movie', tmdbId: 27205 } as const
const episode = { kind: 'tv', tmdbId: 1399, season: 2, episode: 3 } as const

describe('embed addresses', () => {
  it('builds VidRift movie and episode pages', () => {
    expect(vidrift.embedUrl(movie)).toBe('https://embed.vidrift.net/embed/movie/27205?exit=1')
    expect(vidrift.embedUrl(episode, '43bdf7')).toBe('https://embed.vidrift.net/embed/tv/1399/2/3?exit=1&brandColor=43bdf7')
  })

  it('builds CineLite movie and episode pages', () => {
    expect(cinelite.embedUrl(movie)).toBe('https://embed.cinelite.st/movie/27205')
    expect(cinelite.embedUrl(episode, '43bdf7')).toBe('https://embed.cinelite.st/tv/1399/2/3?color=43bdf7')
  })

  it('leaves out anything that is not a hex color', () => {
    expect(vidrift.embedUrl(movie, '1&autoplay=0')).not.toContain('autoplay')
    expect(cinelite.embedUrl(movie, '#43bdf7')).not.toContain('color')
  })
})

describe('player messages', () => {
  it('reads progress from each source', () => {
    const expected = { type: 'progress', position: 15.5, duration: 8884 }
    expect(vidrift.parseEvent({ type: 'vidrift:progress', currentTime: 15.5, duration: 8884 })).toEqual(expected)
    expect(
      cinelite.parseEvent({ type: 'CINELITE_PLAYBACK_PROGRESS', payload: { currentTime: 15.5, duration: 8884 } }),
    ).toEqual(expected)
  })

  it('reads exit and unplayable messages', () => {
    expect(vidrift.parseEvent({ type: 'vidrift:exit' })).toEqual({ type: 'exit' })
    expect(cinelite.parseEvent({ type: 'CINELITE_EXIT_PLAYER' })).toEqual({ type: 'exit' })
    expect(vidrift.parseEvent({ type: 'vidrift:wont-play' })?.type).toBe('unplayable')
    expect(vidrift.parseEvent({ type: 'vidrift:unreleased' })?.type).toBe('unplayable')
  })

  it('ignores malformed and unrelated messages', () => {
    for (const data of [null, 'vidrift:exit', {}, { type: 'vidrift:progress' }, { type: 'CINELITE_PLAYBACK_PROGRESS' }]) {
      expect(vidrift.parseEvent(data)).toBeNull()
      expect(cinelite.parseEvent(data)).toBeNull()
    }
  })
})

it('allows every source in the content security policy', () => {
  const { csp } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).app.security as { csp: string }
  const directive = (name: string) => csp.split(';').find((part) => part.trim().startsWith(`${name} `)) ?? ''
  for (const id of PROVIDER_IDS) {
    expect(directive('frame-src')).toContain(PROVIDERS[id].origin)
    expect(directive('connect-src')).toContain(PROVIDERS[id].origin)
  }
})
