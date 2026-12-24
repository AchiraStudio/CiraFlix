/** What the screens do to the library. */
import { isFinished, keyOf, latestPerTitle, type Artwork, type Watched } from '../playback/progress'
import type { Episode, Media } from '../providers'
import { orderedKeys } from './cards'
import { titleKey, type Change, type CollectionRow, type MarkKind, type NoteRow, type Ref, type TitleRow } from './state'
import { useLibrary } from './store'

/** A film or series as a screen knows it. */
export interface Saveable extends Ref {
  title: string
  poster: string | null
  backdrop: string | null
  year?: number | null
  rating?: number | null
  genres?: string | null
  runtime?: number | null
}

const commit = (...changes: Change[]) => useLibrary.getState().commit(...changes)

/** Records what the title looks like, unless the library already has exactly that. */
function titleChanges(item: Saveable): Change[] {
  const known = useLibrary.getState().titles[titleKey(item)]
  const row: TitleRow = {
    type: item.type,
    id: item.id,
    title: item.title,
    poster: item.poster ?? known?.poster ?? null,
    backdrop: item.backdrop ?? known?.backdrop ?? null,
    year: item.year ?? known?.year ?? null,
    rating: item.rating ?? known?.rating ?? null,
    genres: item.genres || (known?.genres ?? null),
    runtime: item.runtime || (known?.runtime ?? null),
  }
  const same = known && (Object.keys(row) as (keyof TitleRow)[]).every((key) => known[key] === row[key])
  return same ? [] : [{ op: 'title', ...row }]
}

/** Brings the stored copy of a title up to date, without marking it in any way. */
export const saveTitle = (item: Saveable) => commit(...titleChanges(item))

export const hasMark = (kind: MarkKind, ref: Ref) => titleKey(ref) in useLibrary.getState().marks[kind]

export function setMark(kind: MarkKind, item: Saveable, on: boolean): void {
  commit(...titleChanges(item), { op: 'mark', kind, type: item.type, id: item.id, at: Date.now(), on })
}

export const toggleMark = (kind: MarkKind, item: Saveable) => setMark(kind, item, !hasMark(kind, item))

export function recordProgress(media: Media, art: Artwork & Pick<Saveable, 'year' | 'rating'>, position: number, duration: number): void {
  const item: Saveable = { type: media.kind, id: media.tmdbId, ...art }
  const at = Date.now()
  const finishedFilm = media.kind === 'movie' && isFinished({ position, duration }) && !hasMark('watched', item)
  commit(
    ...titleChanges(item),
    {
      op: 'progress',
      type: item.type,
      id: item.id,
      season: media.kind === 'tv' ? media.season : 0,
      episode: media.kind === 'tv' ? media.episode : 0,
      position,
      duration,
      at,
    },
    ...(finishedFilm ? [{ op: 'mark' as const, kind: 'watched' as const, type: item.type, id: item.id, at, on: true }] : []),
  )
}

export const forgetProgress = ({ type, id }: Ref) => commit({ op: 'forget', type, id })

/** One film or one episode, leaving the rest of a series as it is. */
export const forgetEntry = ({ type, id, season, episode }: Ref & Pick<Watched, 'season' | 'episode'>) =>
  commit({ op: 'forget', type, id, ...(type === 'tv' && { season, episode }) })

/** Keeps an episode waiting in Continue Watching, without losing a place already reached in it. */
function waiting(tvId: number, episode: Episode, at: number): Change {
  const known = useLibrary.getState().entries[keyOf({ kind: 'tv', tmdbId: tvId, ...episode })]
  const resume = known && !isFinished(known) ? known : undefined
  return { op: 'progress', type: 'tv', id: tvId, ...episode, position: resume?.position ?? 0, duration: resume?.duration ?? 0, at }
}

/** Called after an episode finishes. A millisecond later, so it sorts ahead of that episode. */
export function queueEpisode(show: Saveable, episode: Episode): void {
  commit(...titleChanges(show), waiting(show.id, episode, Date.now() + 1))
}

/**
 * Marks one episode watched or not. The viewer's place stays put: something part
 * watched or up next keeps the head of Continue Watching.
 */
export function setEpisodeWatched(show: Saveable, episode: Episode, on: boolean, { seconds, next }: { seconds: number; next: Episode | null }): void {
  const { entries, marks } = useLibrary.getState()
  const at = Date.now()
  if (!on) {
    const unmark: Change[] =
      titleKey(show) in marks.watched ? [{ op: 'mark', kind: 'watched', type: 'tv', id: show.id, at, on: false }] : []
    return commit({ op: 'forget', type: 'tv', id: show.id, ...episode }, ...unmark)
  }

  const head = latestPerTitle(entries).find((e) => e.type === 'tv' && e.id === show.id)
  const elsewhere = head && !isFinished(head) && !(head.season === episode.season && head.episode === episode.episode)
  const following = next && entries[keyOf({ kind: 'tv', tmdbId: show.id, ...next })]
  const duration = seconds > 0 ? seconds : 1
  commit(
    ...titleChanges(show),
    { op: 'progress', type: 'tv', id: show.id, ...episode, position: duration, duration, at },
    ...(elsewhere
      ? [waiting(show.id, { season: head.season!, episode: head.episode! }, at + 1)]
      : next && !(following && isFinished(following))
        ? [waiting(show.id, next, at + 1)]
        : []),
  )
}

export function recordView(item: Saveable): void {
  commit(...titleChanges(item), { op: 'view', type: item.type, id: item.id, at: Date.now() })
}

export const collectionName = (name: string) => name.trim().slice(0, 60)
export const collectionAbout = (description: string) => description.trim().slice(0, 500)

export function createCollection(name: string, description = ''): string | null {
  const clean = collectionName(name)
  if (!clean) return null
  const id = crypto.randomUUID()
  commit({ op: 'collection', id, name: clean, description: collectionAbout(description), archived: false, at: Date.now() })
  return id
}

export function editCollection(id: string, patch: Partial<Pick<CollectionRow, 'name' | 'description' | 'archived'>>): void {
  const known = useLibrary.getState().collections[id]
  if (!known) return
  const name = collectionName(patch.name ?? known.name) || known.name
  const description = collectionAbout(patch.description ?? known.description)
  commit({ op: 'collection', id, name, description, archived: patch.archived ?? known.archived, at: known.at })
}

export const deleteCollection = (id: string) => commit({ op: 'deleteCollection', id })

export function setInCollection(collection: string, item: Saveable, on: boolean): void {
  commit(...titleChanges(item), { op: 'item', collection, type: item.type, id: item.id, at: Date.now(), on, position: null })
}

/** A collection's titles as they are ordered on screen, with where each one now sits. */
function placed(collection: string, keys: string[]): Change[] {
  const { items, titles } = useLibrary.getState()
  return keys.flatMap((key, position): Change[] => {
    const title = titles[key]
    const at = items[collection]?.[key]
    return title && at !== undefined ? [{ op: 'item', collection, type: title.type, id: title.id, at, on: true, position }] : []
  })
}

export function copyCollection(id: string): string | null {
  const { collections, items, positions, titles } = useLibrary.getState()
  const known = collections[id]
  if (!known) return null
  const copy = createCollection(`${known.name.slice(0, 55)} copy`, known.description)
  if (!copy) return null
  commit(
    ...orderedKeys(items[id], positions[id]).flatMap((key, position): Change[] => {
      const title = titles[key]
      return title ? [{ op: 'item', collection: copy, type: title.type, id: title.id, at: items[id]![key]!, on: true, position }] : []
    }),
  )
  return copy
}

/** Moves a title one place up (-1) or down (1). */
export function moveInCollection(collection: string, key: string, by: -1 | 1): void {
  const { items, positions } = useLibrary.getState()
  const keys = orderedKeys(items[collection], positions[collection])
  const from = keys.indexOf(key)
  const to = from + by
  if (from < 0 || to < 0 || to >= keys.length) return
  keys.splice(to, 0, ...keys.splice(from, 1))
  commit(...placed(collection, keys))
}

export type NoteDraft = Pick<NoteRow, 'rating' | 'body' | 'spoiler'>

/** A rating and a note are private to the viewer. Clearing both removes the record. */
export function saveNote(item: Saveable, draft: NoteDraft): void {
  const body = draft.body.trim().slice(0, 4000)
  commit(...titleChanges(item), { op: 'note', type: item.type, id: item.id, rating: draft.rating, body, spoiler: draft.spoiler && body !== '', at: Date.now() })
}

/** Corrects where playback got to, leaving its place in history as it was. */
export function correctProgress(entry: Pick<Watched, 'type' | 'id' | 'season' | 'episode' | 'duration' | 'updatedAt'>, position: number): void {
  const at = Math.min(Math.max(position, 0), entry.duration)
  const ref = { type: entry.type, id: entry.id }
  // A film finished this way is a watched film, as if it had played out.
  const finished = entry.type === 'movie' && isFinished({ position: at, duration: entry.duration })
  commit(
    { op: 'progress', ...ref, season: entry.season ?? 0, episode: entry.episode ?? 0, position: at, duration: entry.duration, at: entry.updatedAt },
    ...(finished ? [{ op: 'mark' as const, kind: 'watched' as const, ...ref, at: Date.now(), on: true }] : []),
  )
}

export const clearHistory = () => commit({ op: 'clearHistory' })

export const eraseLibrary = () => commit({ op: 'clearAll' })

export const showHiddenAgain = () => {
  const { marks, titles } = useLibrary.getState()
  commit(
    ...Object.keys(marks.hidden).flatMap((key): Change[] => {
      const title = titles[key]
      return title ? [{ op: 'mark', kind: 'hidden', type: title.type, id: title.id, at: 0, on: false }] : []
    }),
  )
}
