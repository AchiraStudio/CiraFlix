import { CircleCheckBig, Eye, EyeOff, Play } from 'lucide-react'
import { Art } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { menuRef } from '../../components/menu/registry'
import { formatDate, formatRuntime, today } from '../../metadata/normalize'
import { useSeason } from '../../metadata/queries'
import { useLibrary } from '../../library/store'
import { isFinished, keyOf } from '../../playback/progress'
import type { Episode } from '../../providers'

interface Props {
  tvId: number
  season: number
  current?: Episode
  onPlay: (episode: Episode, name: string) => void
  /** A narrow column, as in the player's side panel. */
  compact?: boolean
  /** Offers to mark episodes watched or not. `seconds` is the episode's length, 0 if unknown. */
  onMark?: (episode: Episode, seconds: number, watched: boolean) => void
}

export function EpisodeList({ tvId, season, current, onPlay, compact = false, onMark }: Props) {
  const { data, error, refetch } = useSeason(tvId, season)
  const entries = useLibrary((s) => s.entries)
  const now = today()

  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data)
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-20 rounded-control" />
        ))}
      </div>
    )

  return (
    <ol className="space-y-1">
      {data.episodes.map((episode) => {
        const number = episode.episode_number
        const upcoming = !episode.air_date || episode.air_date > now
        const watched = entries[keyOf({ kind: 'tv', tmdbId: tvId, season, episode: number })]
        const playing = current?.season === season && current.episode === number
        const done = !!watched && isFinished(watched)
        const mark = !upcoming && onMark ? () => onMark({ season, episode: number }, (episode.runtime ?? 0) * 60, !done) : undefined
        const markLabel = done ? 'Mark as not watched' : 'Mark as watched'
        return (
          <li
            key={episode.id}
            className="flex items-center gap-1"
            ref={
              mark &&
              menuRef(() => [
                { label: 'Play', icon: Play, onSelect: () => onPlay({ season, episode: number }, episode.name) },
                { label: markLabel, icon: done ? EyeOff : Eye, onSelect: mark },
              ])
            }
          >
            <button
              type="button"
              disabled={upcoming}
              aria-current={playing || undefined}
              onClick={() => onPlay({ season, episode: number }, episode.name)}
              className={`group grid min-w-0 flex-1 grid-cols-[auto_1fr] grid-rows-[auto_1fr] content-start gap-x-3 rounded-control p-2 text-left hover:bg-sunken disabled:opacity-55 ${playing ? 'bg-sunken ring-1 ring-accent' : ''}`}
            >
              <div className={`relative self-start overflow-hidden rounded-lg ${compact ? 'w-28' : 'w-32 sm:row-span-2 sm:w-48'}`}>
                <Art path={episode.still_path} size="w342" alt="" className="aspect-video" />
                {!upcoming && (
                  <Play aria-hidden className="absolute inset-0 m-auto size-8 fill-white text-white opacity-0 drop-shadow group-hover:opacity-100" />
                )}
                {watched && watched.duration > 0 && (
                  <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                    <span className="block h-full bg-accent" style={{ width: `${(100 * watched.position) / watched.duration}%` }} />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="font-medium">
                  {number}. {episode.name}
                </div>
                <div className="text-[13px] text-ink-3">
                  {upcoming
                    ? episode.air_date
                      ? `Airs ${formatDate(episode.air_date)}`
                      : 'Air date unknown'
                    : [done && 'Watched', formatDate(episode.air_date), formatRuntime(episode.runtime)].filter(Boolean).join(' · ')}
                </div>
              </div>
              {/* Under the thumbnail on a phone, beside it where there is room. */}
              {!compact && episode.overview && <p className="col-span-2 mt-1.5 line-clamp-2 text-sm text-ink-2 sm:col-span-1">{episode.overview}</p>}
            </button>
            {mark && (
              <button
                type="button"
                aria-label={`Episode ${number} watched`}
                aria-pressed={done}
                data-tip={markLabel}
                onClick={mark}
                className={`inline-flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-sunken ${done ? 'text-accent-text' : 'text-ink-3 hover:text-ink'}`}
              >
                {done ? <CircleCheckBig aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}
