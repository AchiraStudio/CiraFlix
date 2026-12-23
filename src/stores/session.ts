import { create } from 'zustand'

/** The player sets `watching`, so nothing interrupts playback. */
export const useSession = create<{ watching: boolean }>(() => ({ watching: false }))
