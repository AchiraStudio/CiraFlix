import type { Episode, Media } from '../providers'

/** Seconds as 4:07 or 1:02:03. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds))
  const h = Math.floor(whole / 3600)
  const m = String(Math.floor((whole % 3600) / 60)).padStart(h ? 2 : 1, '0')
  return `${h ? `${h}:` : ''}${m}:${String(whole % 60).padStart(2, '0')}`
}

/** How far into something the viewer got. */
export interface Watched {
  type: 'movie' | 'tv'
  id: number
  season?: number
  episode?: number
  title: string
  poster: string | null
  backdrop: string | null
  /** Seconds. 0 marks an episode that is up next. */
  position: number
  duration: number
  updatedAt: number
}

export type Entries = Record<string, Watched>

/** Below this, there is nothing worth resuming. */
const MIN_RESUME = 30
/** Past this share, the title counts as finished: the rest is credits. */
const FINISHED_AT = 0.92

export const keyOf = (media: Media) =>
  media.kind === 'movie' ? `movie:${media.tmdbId}` : `tv:${media.tmdbId}:${media.season}:${media.episode}`

export const isFinished = (entry: Pick<Watched, 'position' | 'duration'>) =>
  entry.duration > 0 && entry.position >= entry.duration * FINISHED_AT

export function resumeAt(entries: Entries, media: Media): number {
  const entry = entries[keyOf(media)]
  return entry && entry.position >= MIN_RESUME && !isFinished(entry) ? Math.floor(entry.position) : 0
}

/** The newest entry for each title. */
export function latestPerTitle(entries: Entries): Watched[] {
  const seen = new Set<string>()
  return Object.values(entries)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((entry) => {
      const title = `${entry.type}:${entry.id}`
      return seen.has(title) ? false : (seen.add(title), true)
    })
}

/** `watchedAt` holds when each title was marked watched, by `type:id`. */
export const continueWatching = (entries: Entries, watchedAt: Record<string, number> = {}): Watched[] =>
  latestPerTitle(entries).filter(
    (entry) =>
      !isFinished(entry) &&
      (entry.position >= MIN_RESUME || (entry.type === 'tv' && entry.position === 0)) &&
      // Marked watched since it was last played: done with it.
      !((watchedAt[`${entry.type}:${entry.id}`] ?? 0) >= entry.updatedAt),
  )

export function lastEpisode(entries: Entries, tvId: number): Episode | null {
  const entry = latestPerTitle(entries).find((e) => e.type === 'tv' && e.id === tvId)
  return entry?.season !== undefined && entry.episode !== undefined ? { season: entry.season, episode: entry.episode } : null
}

/** Stored progress is untrusted: keep only well formed entries. */
export function sanitizeEntries(stored: unknown): Entries {
  if (!stored || typeof stored !== 'object') return {}
  return Object.fromEntries(
    Object.entries(stored as Entries).filter(
      ([, e]) =>
        (e?.type === 'movie' || e?.type === 'tv') &&
        Number.isInteger(e.id) &&
        typeof e.title === 'string' &&
        Number.isFinite(e.position) &&
        Number.isFinite(e.duration) &&
        Number.isFinite(e.updatedAt),
    ),
  )
}

export interface Artwork {
  title: string
  poster: string | null
  backdrop: string | null
}
