import { create } from 'zustand'
import { checkForUpdate, installUpdate, type UpdateInfo, type UpdateProgress } from '../../platform'

interface UpdateStore {
  update: UpdateInfo | null
  /** Result of the latest check, for the Settings screen. */
  check: 'idle' | 'checking' | 'current' | 'available' | 'failed'
  checkError: string | null
  dismissed: boolean
  busy: boolean
  progress: UpdateProgress | null
  installError: string | null
  checkNow: () => Promise<void>
  install: () => Promise<void>
  dismiss: () => void
}

export const useUpdates = create<UpdateStore>((set, get) => ({
  update: null,
  check: 'idle',
  checkError: null,
  dismissed: false,
  busy: false,
  progress: null,
  installError: null,

  async checkNow() {
    if (get().busy || get().check === 'checking') return
    set({ check: 'checking', checkError: null })
    try {
      const update = await checkForUpdate()
      // A fresh check brings a dismissed prompt back.
      set({ update, check: update ? 'available' : 'current', dismissed: false, installError: null })
    } catch (error) {
      console.warn('Update check failed', error)
      set({ check: 'failed', checkError: String(error) })
    }
  },

  async install() {
    if (get().busy) return
    set({ busy: true, installError: null, progress: null })
    try {
      await installUpdate((progress) => set({ progress }))
      // Windows and Android replace the process before this line is reached.
      set({ busy: false, update: null, check: 'current' })
    } catch (error) {
      console.error('Update failed', error)
      set({ busy: false, progress: null, installError: String(error) })
    }
  },

  dismiss: () => set({ dismissed: true }),
}))
