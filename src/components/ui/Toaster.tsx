import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useToasts, type Toast } from '../../stores/toast'

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((s) => s.dismiss)

  useEffect(() => {
    // Errors stay until dismissed so they cannot be missed.
    if (toast.tone === 'error') return
    const timer = setTimeout(() => dismiss(toast.id), 4000)
    return () => clearTimeout(timer)
  }, [toast, dismiss])

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className="glass pointer-events-auto flex items-center gap-3 rounded-surface py-1 pr-1 pl-4 shadow-float"
    >
      <span className={`text-sm font-medium ${toast.tone === 'error' ? 'text-danger' : ''}`}>{toast.message}</span>
      <button
        type="button"
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss"
        className="inline-flex size-11 items-center justify-center rounded-control text-ink-3 hover:text-ink"
      >
        <X aria-hidden className="size-4" />
      </button>
    </motion.li>
  )
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts)
  return (
    <ul
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+var(--titlebar)+0.75rem)] z-50 flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
    </ul>
  )
}
