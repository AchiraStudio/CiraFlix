import { create } from 'zustand'
import { library } from '../platform'
import { sanitizeEntries } from '../playback/progress'
import { useToasts } from '../stores/toast'
import { apply, emptyLibrary, fromSnapshot, type Change, type LibraryData, type Snapshot } from './state'

interface LibraryStore extends LibraryData {
  /** The saved library has been read, or reading it has failed. */
  ready: boolean
  failed: boolean
  commit: (...changes: Change[]) => void
  load: () => Promise<void>
  /** Reads the database again, after a sync altered it. Null if it could not. */
  refresh: () => Promise<Snapshot | null>
}

/** Where progress was kept before the database. */
const OLD_PROGRESS = 'ciraflix.progress'

// One save at a time, so changes reach the database in the order they were made.
let queue: Promise<unknown> = Promise.resolve()
let pending: Change[] = []
/** Counts saves, so a reload can tell that it missed one. */
let revision = 0

function save(changes: Change[]): Promise<boolean> {
  revision++
  const next = queue.then(() =>
    library.apply(changes).then(
      () => true,
      (error: unknown) => {
        console.error('Could not save to the library', error)
        useToasts.getState().push('Could not save to your library.', 'error')
        return false
      },
    ),
  )
  queue = next
  return next
}

async function moveOldProgress(commit: (changes: Change[]) => Promise<boolean>) {
  const stored = localStorage.getItem(OLD_PROGRESS)
  if (!stored) return
  let entries
  try {
    entries = sanitizeEntries((JSON.parse(stored) as { state?: { entries?: unknown } }).state?.entries)
  } catch {
    entries = {}
  }
  const changes = Object.values(entries).flatMap((e): Change[] => [
    { op: 'title', type: e.type, id: e.id, title: e.title, poster: e.poster, backdrop: e.backdrop, year: null, rating: null, genres: null, runtime: null },
    { op: 'progress', type: e.type, id: e.id, season: e.season ?? 0, episode: e.episode ?? 0, position: e.position, duration: e.duration, at: e.updatedAt },
  ])
  // Removed only once the database has it.
  if (await commit(changes)) localStorage.removeItem(OLD_PROGRESS)
}

export const useLibrary = create<LibraryStore>()((set, get) => {
  const commitAndSave = (changes: Change[]) => {
    set((data) => changes.reduce(apply, data as LibraryData))
    return save(changes)
  }

  return {
    ...emptyLibrary(),
    ready: false,
    failed: false,
    commit: (...changes) => {
      if (!changes.length) return
      if (get().ready && !get().failed) return void commitAndSave(changes)
      set((data) => changes.reduce(apply, data as LibraryData))
      if (!get().ready) pending.push(...changes)
    },
    refresh: async () => {
      if (!get().ready || get().failed) return null
      try {
        for (;;) {
          const seen = revision
          await queue
          const snapshot = await library.load()
          // Something was saved meanwhile, and this copy may not have it.
          if (seen !== revision) continue
          set(fromSnapshot(snapshot))
          return snapshot
        }
      } catch (error) {
        console.error('Could not read the library again', error)
        useToasts.getState().push('Could not read your library again. Restart CiraFlix to see the latest.', 'error')
        return null
      }
    },
    load: async () => {
      if (get().ready) return
      try {
        const saved = fromSnapshot(await library.load())
        set({ ...pending.reduce(apply, saved), ready: true })
        if (pending.length) void save(pending)
        pending = []
        await moveOldProgress(commitAndSave)
      } catch (error) {
        console.error('Could not open the library', error)
        useToasts.getState().push(`Your library could not be opened: ${String(error)}`, 'error')
        set({ ready: true, failed: true })
      }
    },
  }
})
