import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Episode, Media } from '../providers'

/** How far into something the viewer got. Moves into SQLite with the rest of the library in M5. */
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
const LIMIT = 300

export const keyOf = (media: Media) =>
  media.kind === 'movie' ? `movie:${media.tmdbId}` : `tv:${media.tmdbId}:${media.season}:${media.episode}`

export const isFinished = (entry: Pick<Watched, 'position' | 'duration'>) =>
  entry.duration > 0 && entry.position >= entry.duration * FINISHED_AT

export function resumeAt(entries: Entries, media: Media): number {
  const entry = entries[keyOf(media)]
  return entry && entry.position >= MIN_RESUME && !isFinished(entry) ? Math.floor(entry.position) : 0
}

/** The newest entry for each title. */
function latestPerTitle(entries: Entries): Watched[] {
  const seen = new Set<string>()
  return Object.values(entries)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((entry) => {
      const title = `${entry.type}:${entry.id}`
      return seen.has(title) ? false : (seen.add(title), true)
    })
}

export const continueWatching = (entries: Entries): Watched[] =>
  latestPerTitle(entries).filter(
    (entry) => !isFinished(entry) && (entry.position >= MIN_RESUME || (entry.type === 'tv' && entry.position === 0)),
  )

export function lastEpisode(entries: Entries, tvId: number): Episode | null {
  const entry = latestPerTitle(entries).find((e) => e.type === 'tv' && e.id === tvId)
  return entry?.season !== undefined && entry.episode !== undefined ? { season: entry.season, episode: entry.episode } : null
}

export function withEntry(entries: Entries, media: Media, entry: Watched): Entries {
  const next = { ...entries, [keyOf(media)]: entry }
  const keys = Object.keys(next)
  if (keys.length <= LIMIT) return next
  keys.sort((a, b) => next[a]!.updatedAt - next[b]!.updatedAt)
  for (const key of keys.slice(0, keys.length - LIMIT)) delete next[key]
  return next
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

interface ProgressStore {
  entries: Entries
  record: (media: Media, art: Artwork, position: number, duration: number) => void
  forget: (type: Watched['type'], id: number) => void
  clear: () => void
}

export const useProgress = create<ProgressStore>()(
  persist(
    (set) => ({
      entries: {},
      record: (media, art, position, duration) =>
        set(({ entries }) => ({
          entries: withEntry(entries, media, {
            type: media.kind,
            id: media.tmdbId,
            ...(media.kind === 'tv' && { season: media.season, episode: media.episode }),
            ...art,
            position,
            duration,
            updatedAt: Date.now(),
          }),
        })),
      forget: (type, id) =>
        set(({ entries }) => ({
          entries: Object.fromEntries(Object.entries(entries).filter(([, e]) => e.type !== type || e.id !== id)),
        })),
      clear: () => set({ entries: {} }),
    }),
    {
      name: 'ciraflix.progress',
      version: 1,
      merge: (stored, current) => ({ ...current, entries: sanitizeEntries((stored as { entries?: unknown })?.entries) }),
    },
  ),
)
