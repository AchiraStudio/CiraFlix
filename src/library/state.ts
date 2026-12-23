/** The library as the app holds it. SQLite keeps the copy that survives restarts. */
import type { Entries, Watched } from '../playback/progress'
import { keyOf } from '../playback/progress'

export type MediaType = 'movie' | 'tv'
export type MarkKind = 'watchlist' | 'favorite' | 'watched' | 'hidden'

export interface Ref {
  type: MediaType
  id: number
}

export interface TitleRow extends Ref {
  title: string
  poster: string | null
  backdrop: string | null
  year: number | null
  rating: number | null
}

export interface MarkRow extends Ref {
  kind: MarkKind
  at: number
}

/** Films use season and episode 0. */
export interface ProgressRow extends Ref {
  season: number
  episode: number
  position: number
  duration: number
  at: number
}

export interface ViewRow extends Ref {
  at: number
}

export interface CollectionRow {
  id: string
  name: string
  at: number
}

export interface ItemRow extends Ref {
  collection: string
  at: number
}

export interface Snapshot {
  titles: TitleRow[]
  marks: MarkRow[]
  progress: ProgressRow[]
  views: ViewRow[]
  collections: CollectionRow[]
  items: ItemRow[]
}

/** Mirrors `Change` in src-tauri/src/library.rs. */
export type Change =
  | ({ op: 'title' } & TitleRow)
  | ({ op: 'mark'; on: boolean } & MarkRow)
  | ({ op: 'progress' } & ProgressRow)
  | ({ op: 'forget' } & Ref)
  | ({ op: 'view' } & ViewRow)
  | ({ op: 'collection' } & CollectionRow)
  | { op: 'deleteCollection'; id: string }
  | ({ op: 'item'; on: boolean } & ItemRow)
  | { op: 'clearHistory' }
  | { op: 'clearAll' }

export interface LibraryData {
  titles: Record<string, TitleRow>
  /** For each kind of mark, when each title got it. */
  marks: Record<MarkKind, Record<string, number>>
  entries: Entries
  views: Record<string, number>
  collections: Record<string, CollectionRow>
  /** Collection id to the titles in it and when they were added. */
  items: Record<string, Record<string, number>>
}

export const VIEW_LIMIT = 200

export const titleKey = (ref: Ref) => `${ref.type}:${ref.id}`

export const refOf = (key: string): Ref => {
  const [type, id] = key.split(':')
  return { type: type as MediaType, id: Number(id) }
}

export const emptyLibrary = (): LibraryData => ({
  titles: {},
  marks: { watchlist: {}, favorite: {}, watched: {}, hidden: {} },
  entries: {},
  views: {},
  collections: {},
  items: {},
})

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record }
  delete next[key]
  return next
}

const filtered = <T>(record: Record<string, T>, keep: (value: T) => boolean): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => keep(value)))

/** A sparser update never erases what is already known about a title. */
function merged(known: TitleRow | undefined, row: TitleRow): TitleRow {
  return {
    type: row.type,
    id: row.id,
    title: row.title,
    poster: row.poster ?? known?.poster ?? null,
    backdrop: row.backdrop ?? known?.backdrop ?? null,
    year: row.year ?? known?.year ?? null,
    rating: row.rating ?? known?.rating ?? null,
  }
}

function watched(row: ProgressRow, title: TitleRow | undefined): [string, Watched] {
  const media =
    row.type === 'movie'
      ? { kind: 'movie' as const, tmdbId: row.id }
      : { kind: 'tv' as const, tmdbId: row.id, season: row.season, episode: row.episode }
  return [
    keyOf(media),
    {
      type: row.type,
      id: row.id,
      ...(row.type === 'tv' && { season: row.season, episode: row.episode }),
      title: title?.title ?? '',
      poster: title?.poster ?? null,
      backdrop: title?.backdrop ?? null,
      position: row.position,
      duration: row.duration,
      updatedAt: row.at,
    },
  ]
}

export function apply(data: LibraryData, change: Change): LibraryData {
  switch (change.op) {
    case 'title': {
      const key = titleKey(change)
      const title = merged(data.titles[key], change)
      const art = { title: title.title, poster: title.poster, backdrop: title.backdrop }
      return {
        ...data,
        titles: { ...data.titles, [key]: title },
        entries: Object.fromEntries(
          Object.entries(data.entries).map(([k, e]) => [k, e.type === change.type && e.id === change.id ? { ...e, ...art } : e]),
        ),
      }
    }
    case 'mark': {
      const key = titleKey(change)
      const of = change.on ? { ...data.marks[change.kind], [key]: change.at } : without(data.marks[change.kind], key)
      return { ...data, marks: { ...data.marks, [change.kind]: of } }
    }
    case 'progress': {
      const [key, entry] = watched(change, data.titles[titleKey(change)])
      return { ...data, entries: { ...data.entries, [key]: entry } }
    }
    case 'forget':
      return { ...data, entries: filtered(data.entries, (e) => e.type !== change.type || e.id !== change.id) }
    case 'view': {
      const views = Object.entries({ ...data.views, [titleKey(change)]: change.at })
      return { ...data, views: Object.fromEntries(views.sort((a, b) => b[1] - a[1]).slice(0, VIEW_LIMIT)) }
    }
    case 'collection': {
      const known = data.collections[change.id]
      const row = { id: change.id, name: change.name, at: known?.at ?? change.at }
      return { ...data, collections: { ...data.collections, [change.id]: row } }
    }
    case 'deleteCollection':
      return { ...data, collections: without(data.collections, change.id), items: without(data.items, change.id) }
    case 'item': {
      const of = data.items[change.collection] ?? {}
      const key = titleKey(change)
      const next = change.on ? { ...of, [key]: change.at } : without(of, key)
      return { ...data, items: { ...data.items, [change.collection]: next } }
    }
    case 'clearHistory':
      return { ...data, entries: {}, views: {}, marks: { ...data.marks, watched: {} } }
    case 'clearAll':
      return emptyLibrary()
  }
}

export function fromSnapshot(snapshot: Snapshot): LibraryData {
  const data = emptyLibrary()
  for (const row of snapshot.titles) data.titles[titleKey(row)] = row
  for (const row of snapshot.marks) data.marks[row.kind][titleKey(row)] = row.at
  for (const row of snapshot.progress) {
    const [key, entry] = watched(row, data.titles[titleKey(row)])
    data.entries[key] = entry
  }
  for (const row of snapshot.views) data.views[titleKey(row)] = row.at
  for (const row of snapshot.collections) data.collections[row.id] = row
  for (const row of snapshot.items) (data.items[row.collection] ??= {})[titleKey(row)] = row.at
  return data
}
