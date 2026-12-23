import { create } from 'zustand'

/** The player (M4) sets `watching`, so nothing interrupts playback. */
export const useSession = create<{ watching: boolean }>(() => ({ watching: false }))
