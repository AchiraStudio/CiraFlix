import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const LIMIT = 10

export const addTerm = (terms: string[], term: string) =>
  [term.trim(), ...terms.filter((t) => t.toLowerCase() !== term.trim().toLowerCase())].filter(Boolean).slice(0, LIMIT)

export const useSearchHistory = create<{
  terms: string[]
  add: (term: string) => void
  remove: (term: string) => void
  clear: () => void
}>()(
  persist(
    (set) => ({
      terms: [],
      add: (term) => set(({ terms }) => ({ terms: addTerm(terms, term) })),
      remove: (term) => set(({ terms }) => ({ terms: terms.filter((t) => t !== term) })),
      clear: () => set({ terms: [] }),
    }),
    {
      name: 'ciraflix.searches',
      version: 1,
      merge: (stored, current) => {
        const terms = (stored as { terms?: unknown } | undefined)?.terms
        return { ...current, terms: Array.isArray(terms) ? terms.filter((t) => typeof t === 'string').slice(0, LIMIT) : [] }
      },
    },
  ),
)
