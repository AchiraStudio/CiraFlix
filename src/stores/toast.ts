import { create } from 'zustand'

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'error'
}

interface ToastStore {
  toasts: Toast[]
  push: (message: string, tone?: Toast['tone']) => void
  dismiss: (id: number) => void
}

let nextId = 0

export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, tone = 'info') => set((s) => ({ toasts: [...s.toasts.slice(-2), { id: ++nextId, message, tone }] })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
