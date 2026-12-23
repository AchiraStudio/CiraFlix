import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PROVIDER_IDS, PROVIDERS, type LoadOptions } from '.'
import { cinelite } from './cinelite'
import { vidrift } from './vidrift'

const movie = { kind: 'movie', tmdbId: 27205 } as const
const episode = { kind: 'tv', tmdbId: 1399, season: 2, episode: 3 } as const
const defaults: LoadOptions = {
  resumeAt: null,
  quality: 'auto',
  subtitle: '',
  autoplay: true,
  autoNext: true,
  skipIntro: false,
}

describe('embed addresses', () => {
  it('builds VidRift movie and episode pages', () => {
    expect(vidrift.embedUrl(movie, defaults)).toBe('https://embed.vidrift.net/embed/movie/27205?exit=1&autonext=1')
    expect(
      vidrift.embedUrl(episode, { ...defaults, accent: '43bdf7', subtitle: 'id', autoplay: false, autoNext: false, skipIntro: true }),
    ).toBe('https://embed.vidrift.net/embed/tv/1399/2/3?exit=1&brandColor=43bdf7&sub=id&autoplay=0&autonext=0&autoskip=1')
  })

  it('builds CineLite movie and episode pages', () => {
    expect(cinelite.embedUrl(movie, defaults)).toBe('https://embed.cinelite.st/movie/27205')
    expect(cinelite.embedUrl(episode, { ...defaults, accent: '43bdf7', resumeAt: 90.7, quality: '720p' })).toBe(
      'https://embed.cinelite.st/tv/1399/2/3?color=43bdf7&t=90&quality=720p',
    )
    expect(cinelite.embedUrl(movie, { ...defaults, resumeAt: 0 })).toContain('t=0')
  })

  it('leaves out anything that is not a hex color', () => {
    expect(vidrift.embedUrl(movie, { ...defaults, accent: '1&autoplay=0' })).not.toContain('autoplay')
    expect(cinelite.embedUrl(movie, { ...defaults, accent: '#43bdf7' })).not.toContain('color')
  })

  it('asks VidRift to resume and pin quality by message', () => {
    expect(vidrift.onLoad(defaults)).toEqual([{ type: 'vidrift:get-state' }])
    expect(vidrift.onLoad({ ...defaults, resumeAt: 120, quality: '1080p' })).toEqual([
      { type: 'vidrift:get-state' },
      { type: 'vidrift:resume', currentTime: 120 },
      { type: 'vidrift:quality-preference', label: '1080p' },
    ])
  })
})

describe('player messages', () => {
  it('reads progress from each source', () => {
    const expected = { type: 'progress', position: 15.5, duration: 8884, episode: null, finished: false }
    expect(vidrift.parseEvent({ type: 'vidrift:progress', currentTime: 15.5, duration: 8884 })).toEqual(expected)
    expect(
      cinelite.parseEvent({ type: 'CINELITE_PLAYBACK_PROGRESS', payload: { currentTime: 15.5, duration: 8884 } }),
    ).toEqual(expected)
  })

  it('follows the episode being watched', () => {
    expect(
      cinelite.parseEvent({
        type: 'CINELITE_PLAYBACK_PROGRESS',
        payload: { currentTime: 2999, duration: 3000, season: 1, episode: 4, completed: true },
      }),
    ).toMatchObject({ episode: { season: 1, episode: 4 }, finished: true })
    expect(vidrift.parseEvent({ type: 'vidrift:episode', season: 3, episode: 1 })).toEqual({
      type: 'episode',
      episode: { season: 3, episode: 1 },
    })
  })

  it('reads audio tracks and drops malformed ones', () => {
    expect(vidrift.parseEvent({ type: 'vidrift:state', audio: '0', audios: [{ value: '0', label: 'English' }, {}] })).toEqual({
      type: 'tracks',
      current: '0',
      audio: [{ value: '0', label: 'English' }],
    })
  })

  it('reads exit and unplayable messages', () => {
    expect(vidrift.parseEvent({ type: 'vidrift:exit' })).toEqual({ type: 'exit' })
    expect(cinelite.parseEvent({ type: 'CINELITE_EXIT_PLAYER' })).toEqual({ type: 'exit' })
    expect(vidrift.parseEvent({ type: 'vidrift:wont-play' })?.type).toBe('unplayable')
    expect(vidrift.parseEvent({ type: 'vidrift:command-error', reason: 'click-required' })).toEqual({ type: 'needs-click' })
    expect(vidrift.parseEvent({ type: 'vidrift:command-error', reason: 'invalid' })).toBeNull()
    expect(vidrift.parseEvent({ type: 'vidrift:unreleased' })?.type).toBe('unplayable')
  })

  it('ignores malformed and unrelated messages', () => {
    for (const data of [null, 'vidrift:exit', {}, { type: 'vidrift:progress' }, { type: 'CINELITE_PLAYBACK_PROGRESS' }]) {
      expect(vidrift.parseEvent(data)).toBeNull()
      expect(cinelite.parseEvent(data)).toBeNull()
    }
  })
})

it('covers every source in the ad blocker and the navigation guard', () => {
  const blocker = readFileSync('src-tauri/src/adblock.js', 'utf8')
  const guard = readFileSync('src-tauri/src/platform.rs', 'utf8')
  for (const id of PROVIDER_IDS) {
    const { host } = new URL(PROVIDERS[id].origin)
    expect(blocker).toContain(`'${host}'`)
    expect(guard).toContain(`"${host}"`)
  }
})

it('allows every source in the content security policy', () => {
  const { csp } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).app.security as { csp: string }
  const directive = (name: string) => csp.split(';').find((part) => part.trim().startsWith(`${name} `)) ?? ''
  for (const id of PROVIDER_IDS) {
    expect(directive('frame-src')).toContain(PROVIDERS[id].origin)
    expect(directive('connect-src')).toContain(PROVIDERS[id].origin)
  }
})
