import { ArrowLeft, ListVideo, Maximize, RotateCw, SkipBack, SkipForward, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Art } from '../../components/media/Art'
import { Button } from '../../components/ui/Button'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Select } from '../../components/ui/Select'
import { useOnline } from '../../hooks/useOnline'
import { useDetails } from '../../metadata/queries'
import { nextEpisode, previousEpisode } from '../../playback/episodes'
import { queueEpisode, recordProgress, setMark } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { keyOf } from '../../playback/progress'
import { PROVIDER_IDS, PROVIDER_OPTIONS, PROVIDERS, type Episode, type Media, type PlayerEvent, type ProviderId } from '../../providers'
import { useSettings } from '../../settings/store'
import { useSession } from '../../stores/session'
import { useTvMode } from '../../tv/mode'
import { tapPlayer } from '../../platform'
import { useCloseOnBack } from '../../platform/back'
import { useToasts } from '../../stores/toast'
import { EpisodeList } from '../details/EpisodeList'
import { createLoad } from './load'
import { NextCountdown } from './NextCountdown'
import { PlayerFrame } from './PlayerFrame'
import type { PlayRequest } from './request'

/** The player takes the app's main color. */
const accentColor = () => getComputedStyle(document.documentElement).getPropertyValue('--lead').trim().replace('#', '')

const englishName = new Intl.DisplayNames(['en'], { type: 'language' })

function IconButton({ label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-35 ${className}`}
      {...props}
    />
  )
}

function Player(request: PlayRequest) {
  const navigate = useNavigate()
  const online = useOnline()
  const frame = useRef<HTMLIFrameElement>(null)
  const tv = useTvMode()
  // The stand-in for the player that a remote can focus.
  const surface = useRef<HTMLButtonElement>(null)
  const [watchingFrame, setWatchingFrame] = useState(false)

  const freshLoad = (media: Media, source: ProviderId, attempt: number, startOver = false) =>
    createLoad(media, source, attempt, {
      settings: useSettings.getState(),
      entries: useLibrary.getState().entries,
      accent: accentColor(),
      startOver,
    })

  // What is playing now. The player can change episode on its own, so this can run ahead of the load.
  const [media, setMedia] = useState(request.media)
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState(() =>
    freshLoad(request.media, request.source ?? useSettings.getState().source, 0, request.startOver),
  )
  const [problem, setProblem] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(0)
  const [panel, setPanel] = useState(false)
  useCloseOnBack(() => setPanel(false), panel)
  // Which iframe has loaded its page; until then we cover the black.
  const [shown, setShown] = useState('')
  const [countdown, setCountdown] = useState(false)
  const [tracks, setTracks] = useState<{ value: string; label: string }[]>([])
  const [track, setTrack] = useState('')

  const provider = PROVIDERS[load.source]
  const tvId = media.kind === 'tv' ? media.tmdbId : 0
  const show = useDetails('tv', tvId, media.kind === 'tv').data
  const current: Episode | null = media.kind === 'tv' ? { season: media.season, episode: media.episode } : null
  const last = show?.last_episode_to_air
  const next = current && show?.seasons
    ? nextEpisode(show.seasons, current, last && { season: last.season_number, episode: last.episode_number })
    : null
  const previous = current && show?.seasons ? previousEpisode(show.seasons, current) : null
  const other = PROVIDER_IDS.find((id) => id !== load.source)!

  const send = useCallback(
    (message: object | undefined) => message && frame.current?.contentWindow?.postMessage(message, provider.origin),
    [provider],
  )

  // Per-video bookkeeping that must not trigger renders.
  const state = useRef({ started: false, ended: '', resumed: false, paused: false, audioSet: false })

  const reset = () => {
    state.current = { started: false, ended: '', resumed: false, paused: false, audioSet: false }
    setProblem(null)
    setCountdown(false)
    setTracks([])
  }

  const playEpisode = (episode: Episode) => {
    const target: Media = { kind: 'tv', tmdbId: tvId, ...episode }
    reset()
    setMedia(target)
    setPanel(false)
    setLoad(freshLoad(target, load.source, attempt))
  }

  const reload = (source: ProviderId = load.source) => {
    reset()
    setAttempt(attempt + 1)
    setLoad(freshLoad(media, source, attempt + 1))
  }

  // Coming back online reloads the player, which gave up while there was no network.
  useEffect(() => {
    const back = () => reload()
    window.addEventListener('online', back)
    return () => window.removeEventListener('online', back)
  })

  const record = (target: Media, position: number, duration: number) => {
    if (request.untracked) return
    const { title, poster, backdrop, year, rating } = request
    recordProgress(target, { title, poster, backdrop, year, rating }, position, duration)
  }

  const finish = (duration: number) => {
    const key = keyOf(media)
    if (state.current.ended === key) return
    state.current.ended = key
    record(media, duration, duration)
    // The last episode aired: the series is watched, until there is more of it.
    if (current && show && !next && !request.untracked) {
      setMark('watched', { type: 'tv', id: tvId, title: request.title, poster: request.poster, backdrop: request.backdrop }, true)
    }
    if (!current || !next) return
    // Leaves the next episode waiting in Continue Watching.
    if (!request.untracked) {
      const { title, poster, backdrop, year, rating } = request
      queueEpisode({ type: 'tv', id: tvId, title, poster, backdrop, year, rating }, next)
    }
    // VidRift shows its own countdown, having been told what is next.
    if (!provider.controls && useSettings.getState().autoNext) setCountdown(true)
  }

  const onEvent = (event: PlayerEvent) => {
    switch (event.type) {
      case 'exit':
        return void navigate(-1)
      case 'needs-click': {
        // A remote cannot click inside the player, so the app taps it.
        if (tv) return tap()
        const hint = 'Click inside the player once, then keyboard shortcuts work.'
        const { toasts, push } = useToasts.getState()
        return toasts.some((t) => t.message === hint) ? undefined : push(hint)
      }
      case 'unplayable':
        return setProblem(event.reason)
      case 'paused':
        state.current.paused = event.paused
        return
      case 'next':
        return next ? playEpisode(next) : undefined
      case 'episode':
        reset()
        return setMedia({ kind: 'tv', tmdbId: tvId, ...event.episode })
      case 'ended': {
        const entry = useLibrary.getState().entries[keyOf(media)]
        return entry ? finish(entry.duration) : undefined
      }
      case 'tracks': {
        setTracks(event.audio)
        setTrack(event.current)
        const wanted = useSettings.getState().audioLanguage
        if (!wanted || state.current.audioSet || !event.audio.length) return
        const match = event.audio.find((t) => t.label.toLowerCase().includes((englishName.of(wanted) ?? wanted).toLowerCase()))
        state.current.audioSet = true
        if (match && match.value !== event.current) send(provider.controls?.setAudio(match.value))
        return
      }
      case 'progress': {
        if (event.position <= 0) return
        state.current.started = true
        if (problem) setProblem(null)
        // The player may have moved to another episode through its own menu.
        const playing: Media = current && event.episode ? { kind: 'tv', tmdbId: tvId, ...event.episode } : media
        if (keyOf(playing) !== keyOf(media)) {
          reset()
          state.current.started = true
          setMedia(playing)
        }
        // VidRift ignores a resume sent before the first click on some visits, so ask once more.
        const wanted = load.options.resumeAt
        if (keyOf(playing) === keyOf(media) && wanted && !state.current.resumed) {
          state.current.resumed = true
          if (event.position < wanted - 30) {
            provider.onLoad(load.options).forEach(send)
            return
          }
        }
        record(playing, event.position, event.duration)
        if (event.finished) finish(event.duration)
      }
    }
  }

  const tap = () => {
    const box = frame.current?.getBoundingClientRect()
    if (!box) return
    void tapPlayer(box.left + box.width / 2, box.top + box.height / 2).then(() => {
      // The tap hands the keys to the other page; take them back.
      setTimeout(() => {
        window.focus()
        surface.current?.focus()
      }, 200)
    })
  }

  /** OK or play/pause on the remote. */
  const press = () => {
    const controls = provider.controls
    if (controls && state.current.started) send(controls.toggle(state.current.paused))
    else tap()
  }

  useEffect(() => {
    if (tv) surface.current?.focus()
  }, [tv, load.frame])

  const onLoad = () => {
    setShown(load.frame)
    setLoaded((n) => n + 1)
    provider.onLoad(load.options).forEach(send)
  }

  // Tell the player what comes next, once it is up and the series is known.
  const nextKey = next ? `${next.season}:${next.episode}` : ''
  useEffect(() => {
    if (!loaded || !show) return
    const upcoming = nextKey ? { season: Number(nextKey.split(':')[0]), episode: Number(nextKey.split(':')[1]) } : null
    send(provider.controls?.nextUp(upcoming))
  }, [loaded, show, nextKey, provider, send])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!state.current.started) setProblem((now) => now ?? 'Nothing has played yet. Press play in the player, reload, or try the other source.')
    }, provider.slowAfterMs)
    return () => clearTimeout(timer)
  }, [load.url, load.frame, provider])

  // Keeps the update prompt away until the viewer leaves.
  useEffect(() => {
    useSession.setState({ watching: true })
    return () => {
      useSession.setState({ watching: false })
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [])

  const fullscreen = () => void frame.current?.requestFullscreen()

  // Shortcuts for when focus is on the app; inside the player it has its own.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const target = event.target as Element
      if (target.closest('input, textarea, [role=listbox], [role=menu], [role=radiogroup]')) return
      const key = event.key.toLowerCase()
      const controls = provider.controls
      if (key === 'mediaplaypause' || (key === 'mediaplay' && state.current.paused) || (key === 'mediapause' && !state.current.paused)) press()
      else if (controls && (key === 'mediafastforward' || key === 'mediarewind')) send(controls.skip(key === 'mediarewind' ? -10 : 10))
      else if (key === 'mediatracknext' && next) playEpisode(next)
      else if (key === 'f') fullscreen()
      else if (key === 'escape') {
        if (panel) setPanel(false)
        else void navigate(-1)
      } else if (key === 'n' && next) playEpisode(next)
      else if (controls && (key === 'k' || (key === ' ' && !target.closest('button')))) {
        send(controls.toggle(state.current.paused))
      } else if (controls && (key === 'arrowleft' || key === 'arrowright')) send(controls.skip(key === 'arrowleft' ? -10 : 10))
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const episodeName = current ? `S${current.season} · E${current.episode}` : ''

  return (
    <main className="relative flex h-full flex-col bg-bg pt-[calc(var(--safe-top)+var(--titlebar))] pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left)">
      <div
        className={`flex flex-wrap items-center gap-2 px-3 py-2 ${tv ? 'absolute inset-x-0 top-0 z-20 bg-bg/90' : ''} ${tv && watchingFrame ? 'opacity-0' : ''}`}
      >
        <IconButton label="Back" onClick={() => void navigate(-1)}>
          <ArrowLeft aria-hidden className="size-5" />
        </IconButton>
        <div className="min-w-0 flex-1 basis-32">
          <h1 className="truncate font-semibold">{request.title}</h1>
          {episodeName && <p className="truncate text-[13px] text-ink-3">{episodeName}</p>}
        </div>
        {current && (
          <div className="flex">
            <IconButton label="Previous episode" disabled={!previous} onClick={() => previous && playEpisode(previous)}>
              <SkipBack aria-hidden className="size-5" />
            </IconButton>
            <IconButton label="Next episode" disabled={!next} onClick={() => next && playEpisode(next)}>
              <SkipForward aria-hidden className="size-5" />
            </IconButton>
            <IconButton label="Episodes" aria-expanded={panel} onClick={() => setPanel(!panel)}>
              <ListVideo aria-hidden className="size-5" />
            </IconButton>
          </div>
        )}
        {tracks.length > 1 && (
          <Select
            label="Audio"
            value={track}
            options={tracks}
            onChange={(value) => {
              setTrack(value)
              send(provider.controls?.setAudio(value))
            }}
            className="max-w-40"
          />
        )}
        <SegmentedControl label="Source" value={load.source} onChange={(source) => source !== load.source && reload(source)} options={PROVIDER_OPTIONS} />
        <IconButton label="Reload" onClick={() => reload()}>
          <RotateCw aria-hidden className="size-5" />
        </IconButton>
        {/* The player already fills a TV, and full screen would take the remote's keys with it. */}
        {!tv && (
          <IconButton label="Full screen (F)" onClick={fullscreen}>
            <Maximize aria-hidden className="size-5" />
          </IconButton>
        )}
      </div>

      {(!online || problem) && (
        <div role="alert" className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-2 ${tv ? 'pt-16' : ''}`}>
          <p className="min-w-0 flex-1 basis-60 text-sm text-danger">
            {online ? problem : 'You are offline. Playback reloads when the connection returns.'}
          </p>
          {online && (
            <>
              <Button variant="secondary" onClick={() => reload(other)}>
                Try {PROVIDERS[other].name}
              </Button>
              <Button variant="ghost" onClick={() => reload()}>
                Reload
              </Button>
            </>
          )}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col">
        <PlayerFrame key={load.frame} provider={provider} url={load.url} frame={frame} onLoad={onLoad} onEvent={onEvent} />

        {tv && !panel && (
          <button
            ref={surface}
            type="button"
            aria-label="Player: OK plays or pauses, left and right skip"
            data-tv-arrows={provider.controls ? 'horizontal' : undefined}
            onClick={press}
            onFocus={() => setWatchingFrame(true)}
            onBlur={() => setWatchingFrame(false)}
            // The ring would frame the whole video.
            className="pointer-events-none absolute inset-0 !outline-none"
          />
        )}

        {/* Never takes a click: if the page's load event is late, the player underneath still works. */}
        <AnimatePresence>
          {shown !== load.frame && online && (
            <motion.div
              key="loading"
              role="status"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black text-white"
            >
              {request.backdrop && <Art path={request.backdrop} size="w1280" alt="" className="!absolute inset-0 !bg-black opacity-35" />}
              <p className="relative px-4 text-center font-medium">Loading {provider.name}…</p>
            </motion.div>
          )}
        </AnimatePresence>

        {countdown && next && (
          <NextCountdown next={next} onPlay={() => playEpisode(next)} onCancel={() => setCountdown(false)} />
        )}

        {panel && current && show?.seasons && (
          <EpisodePanel
            tvId={tvId}
            current={current}
            seasons={show.seasons.filter((s) => s.episode_count > 0)}
            onPlay={playEpisode}
            onClose={() => setPanel(false)}
          />
        )}
      </div>
    </main>
  )
}

function EpisodePanel({
  tvId,
  current,
  seasons,
  onPlay,
  onClose,
}: {
  tvId: number
  current: Episode
  seasons: { season_number: number; name: string }[]
  onPlay: (episode: Episode) => void
  onClose: () => void
}) {
  const [season, setSeason] = useState(current.season)
  return (
    <aside aria-label="Episodes" className="panel-in absolute inset-y-0 right-0 z-10 flex w-full max-w-sm flex-col border-l border-line bg-raised shadow-float">
      <div className="flex items-center gap-2 p-2">
        <Select
          label="Season"
          value={String(season)}
          onChange={(value) => setSeason(Number(value))}
          options={seasons.map((s) => ({ value: String(s.season_number), label: s.name }))}
        />
        <IconButton label="Close episodes" className="ml-auto" onClick={onClose}>
          <X aria-hidden className="size-5" />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-0.5 pb-2">
        <EpisodeList tvId={tvId} season={season} current={current} onPlay={onPlay} compact />
      </div>
    </aside>
  )
}

export function PlayerPage() {
  const request = useLocation().state as PlayRequest | null
  if (!request?.media) return <Navigate to="/" replace />
  return <Player {...request} />
}
