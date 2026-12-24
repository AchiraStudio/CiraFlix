import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from './schema'

interface SettingsStore extends Settings {
  update: (patch: Partial<Settings>) => void
  resetAppearance: () => void
}

// localStorage, not SQLite: the theme has to be read before the first paint.
export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      resetAppearance: () => {
        const { theme, lead, motion, glass, pinNav } = DEFAULT_SETTINGS
        set({ theme, lead, motion, glass, pinNav })
      },
    }),
    {
      name: 'ciraflix.settings',
      version: 1,
      merge: (stored, current) => ({ ...current, ...sanitizeSettings(stored) }),
    },
  ),
)
