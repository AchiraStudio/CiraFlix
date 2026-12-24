/** The signed-in account as the app sees it, and when it syncs. */
import { useEffect } from 'react'
import { create } from 'zustand'
import { useLibrary } from '../library/store'
import { account, hasNativeShell, type AccountStatus } from '../platform'
import { useSettings } from '../settings/store'
import { useToasts } from '../stores/toast'
import { changedPreferences, pulledPreferences } from './preferences'

/** How long a change waits before it is sent, so a burst goes together. */
const SEND_AFTER = 15_000
const CHECK_EVERY = 5 * 60_000
/** Coming back to the window syncs, but not more often than this. */
const QUIET_FOR = 60_000

interface AccountStore {
  /** Null until it has been read. */
  status: AccountStatus | null
  syncing: boolean
  /** Why the last sync, or reading the account, failed. */
  error: string | null
  /** Reads where things stand. */
  check: () => Promise<void>
  /** Follows up on signing in, joining or leaving: shows the library as it now is, then syncs. */
  update: (status?: AccountStatus) => Promise<void>
  sync: () => Promise<void>
}

/** Set while pulled preferences are applied, so they are not sent straight back. */
let applying = false

async function reread() {
  const snapshot = await useLibrary.getState().refresh()
  if (!snapshot) return
  applying = true
  useSettings.getState().update(pulledPreferences(snapshot.settings, useSettings.getState()))
  applying = false
}

let running: Promise<void> | null = null
let lastTry = 0

export const useAccount = create<AccountStore>()((set, get) => ({
  status: null,
  syncing: false,
  error: null,
  check: async () => {
    try {
      set({ status: await account.status(), error: null })
    } catch (error) {
      set({ error: String(error) })
    }
  },
  update: async (status) => {
    if (status) set({ status, error: null })
    else await get().check()
    await reread()
    await get().sync()
  },
  sync: () => {
    if (running) return running
    if (!get().status?.ready) return Promise.resolve()
    lastTry = Date.now()
    set({ syncing: true })
    running = (async () => {
      try {
        const result = await account.sync()
        if (result.changed) await reread()
        set({ status: result.status, error: null })
      } catch (error) {
        // Part of it may have arrived before the failure.
        await reread()
        await get().check()
        set({ error: String(error) })
        // The session can end from elsewhere; that should not go unnoticed.
        if (get().status?.email === null) useToasts.getState().push(String(error), 'error')
      } finally {
        set({ syncing: false })
        running = null
      }
    })()
    return running
  },
}))

/** Keeps the account up to date for as long as the app is open. */
export function useAccountSync() {
  const ready = useLibrary((s) => s.ready)

  // Noted signed in or not, so joining an account later keeps whichever choice is newer.
  useEffect(
    () =>
      useSettings.subscribe((now, before) => {
        if (!applying) useLibrary.getState().commit(...changedPreferences(now, before, Date.now()))
      }),
    [],
  )

  useEffect(() => {
    if (!ready || !hasNativeShell) return
    const sync = () => void useAccount.getState().sync()
    void useAccount.getState().check().then(sync)

    let timer: number | undefined
    const unsubscribe = useLibrary.subscribe(() => {
      timer ??= window.setTimeout(() => {
        timer = undefined
        sync()
      }, SEND_AFTER)
    })
    const back = () => {
      if (Date.now() - lastTry > QUIET_FOR) sync()
    }
    const every = window.setInterval(sync, CHECK_EVERY)
    window.addEventListener('focus', back)
    window.addEventListener('online', sync)
    return () => {
      unsubscribe()
      clearTimeout(timer)
      clearInterval(every)
      window.removeEventListener('focus', back)
      window.removeEventListener('online', sync)
    }
  }, [ready])
}
