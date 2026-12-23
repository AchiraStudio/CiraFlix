import { create } from 'zustand'
import type { Saveable } from '../../library/actions'

/** Which title the "Add to collection" dialog is open for. */
export const useCollectionPicker = create<{ item: Saveable | null; open: (item: Saveable) => void; close: () => void }>()((set) => ({
  item: null,
  open: (item) => set({ item }),
  close: () => set({ item: null }),
}))
