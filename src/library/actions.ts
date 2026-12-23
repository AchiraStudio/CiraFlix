/** What the screens do to the library. */
import { isFinished, type Artwork } from '../playback/progress'
import type { Media } from '../providers'
import { titleKey, type Change, type MarkKind, type Ref, type TitleRow } from './state'
import { useLibrary } from './store'

/** A film or series as a screen knows it. */
export interface Saveable extends Ref {
  title: string
  poster: string | null
  backdrop: string | null
  year?: number | null
  rating?: number | null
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
  }
  const same = known && (Object.keys(row) as (keyof TitleRow)[]).every((key) => known[key] === row[key])
  return same ? [] : [{ op: 'title', ...row }]
}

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

export function recordView(item: Saveable): void {
  commit(...titleChanges(item), { op: 'view', type: item.type, id: item.id, at: Date.now() })
}

export const collectionName = (name: string) => name.trim().slice(0, 60)

export function createCollection(name: string): string | null {
  const clean = collectionName(name)
  if (!clean) return null
  const id = crypto.randomUUID()
  commit({ op: 'collection', id, name: clean, at: Date.now() })
  return id
}

export function renameCollection(id: string, name: string): void {
  const clean = collectionName(name)
  const known = useLibrary.getState().collections[id]
  if (clean && known) commit({ op: 'collection', id, name: clean, at: known.at })
}

export const deleteCollection = (id: string) => commit({ op: 'deleteCollection', id })

export function setInCollection(collection: string, item: Saveable, on: boolean): void {
  commit(...titleChanges(item), { op: 'item', collection, type: item.type, id: item.id, at: Date.now(), on })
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
