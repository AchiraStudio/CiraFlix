import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from './schema'

interface SettingsStore extends Settings {
  update: (patch: Partial<Settings>) => void
  reset: () => void
}

// localStorage for now; settings move into SQLite with the rest of persistence in M5.
export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'ciraflix.settings',
      version: 1,
      merge: (stored, current) => ({ ...current, ...sanitizeSettings(stored) }),
    },
  ),
)
