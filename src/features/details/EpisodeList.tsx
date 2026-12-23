import { Play } from 'lucide-react'
import { Art } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { formatDate, formatRuntime, today } from '../../metadata/normalize'
import { useSeason } from '../../metadata/queries'
import { useLibrary } from '../../library/store'
import { keyOf } from '../../playback/progress'
import type { Episode } from '../../providers'

interface Props {
  tvId: number
  season: number
  current?: Episode
  onPlay: (episode: Episode, name: string) => void
  /** A narrow column, as in the player's side panel. */
  compact?: boolean
}

export function EpisodeList({ tvId, season, current, onPlay, compact = false }: Props) {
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
        return (
          <li key={episode.id}>
            <button
              type="button"
              disabled={upcoming}
              aria-current={playing || undefined}
              onClick={() => onPlay({ season, episode: number }, episode.name)}
              className={`group flex w-full gap-3 rounded-control p-2 text-left hover:bg-sunken disabled:opacity-55 ${playing ? 'bg-sunken ring-1 ring-accent' : ''}`}
            >
              <div className={`relative shrink-0 self-start overflow-hidden rounded-lg ${compact ? 'w-28' : 'w-32 sm:w-48'}`}>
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
              <div className="min-w-0 flex-1">
                <div className="font-medium">
                  {number}. {episode.name}
                </div>
                <div className="text-[13px] text-ink-3">
                  {upcoming
                    ? episode.air_date
                      ? `Airs ${formatDate(episode.air_date)}`
                      : 'Air date unknown'
                    : [formatDate(episode.air_date), formatRuntime(episode.runtime)].filter(Boolean).join(' · ')}
                </div>
                {!compact && <p className="mt-1 line-clamp-2 text-sm text-ink-2 max-sm:hidden">{episode.overview}</p>}
              </div>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
