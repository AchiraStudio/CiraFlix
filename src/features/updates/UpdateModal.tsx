import { ArrowDownToLine, ChevronDown, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { isAndroid, type UpdateProgress } from '../../platform'
import { useCloseOnBack } from '../../platform/back'
import { useUpdates } from './store'
import { formatVersion } from './version'

function progressLabel(progress: UpdateProgress | null): string {
  if (progress?.stage === 'install') return 'Installing…'
  if (progress?.stage === 'confirm') return 'Confirm in the Android dialog'
  if (progress?.total) return `Downloading ${Math.floor((100 * progress.downloaded) / progress.total)}%`
  return 'Downloading…'
}

function Card() {
  const { update, busy, progress, installError, install, dismiss } = useUpdates()
  const [showNotes, setShowNotes] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  // Back never cancels an install part way; it just does nothing then.
  useCloseOnBack(() => !busy && dismiss())

  // Take focus while open and hand it back on close.
  useEffect(() => {
    const previous = document.activeElement
    card.current?.querySelector<HTMLButtonElement>('[data-primary]')?.focus()
    return () => {
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])

  if (!update) return null

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !busy) dismiss()
  }
  const percent = progress?.stage === 'download' && progress.total ? (100 * progress.downloaded) / progress.total : null

  return (
    <motion.div
      ref={card}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-title"
      aria-describedby="update-body"
      onKeyDown={onKeyDown}
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="glass w-full max-w-[19rem] rounded-surface p-4 shadow-float"
    >
      <div className="flex items-start justify-between">
        <ArrowDownToLine aria-hidden className="size-6 text-lead-text" strokeWidth={1.75} />
        {!busy && (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Not now"
            className="-mt-2 -mr-2 inline-flex size-10 items-center justify-center rounded-control text-ink-3 hover:text-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h2 id="update-title" className="text-[17px] font-semibold">
          Update available
        </h2>
        <span className="rounded-md bg-lead/15 px-1.5 py-0.5 text-xs font-semibold text-lead-text tabular-nums">
          {formatVersion(update.version)}
        </span>
      </div>
      <p id="update-body" className="mt-1 text-sm leading-snug text-ink-2">
        {isAndroid
          ? 'Installs in the background. Open CiraFlix again when it closes.'
          : 'Installs quietly, then CiraFlix reopens by itself.'}
      </p>

      <div aria-hidden className="mt-3 border-t-2 border-dotted border-line" />

      {update.notes && (
        <>
          <button
            type="button"
            aria-expanded={showNotes}
            onClick={() => setShowNotes(!showNotes)}
            className="flex min-h-10 w-full items-center justify-between text-sm font-medium"
          >
            What&apos;s new
            <ChevronDown aria-hidden className={`size-4 text-ink-3 transition-transform ${showNotes ? 'rotate-180' : ''}`} />
          </button>
          {showNotes && (
            <p className="mb-1 max-h-32 overflow-y-auto text-[13px] leading-relaxed whitespace-pre-line text-ink-2 select-text">
              {update.notes}
            </p>
          )}
        </>
      )}

      {installError && (
        <p role="alert" className="mt-2 text-[13px] leading-snug text-danger">
          {installError}
        </p>
      )}

      <Button data-primary className="relative mt-2 w-full overflow-hidden" aria-disabled={busy} onClick={() => void install()}>
        {percent !== null && (
          <span aria-hidden className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${percent}%` }} />
        )}
        <span className="relative">{busy ? progressLabel(progress) : installError ? 'Try again' : 'Update now'}</span>
      </Button>
    </motion.div>
  )
}

export function UpdateModal({ open }: { open: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="update"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          // Below the title bar's z-index, so the window can still be moved and closed.
          className="fixed inset-0 z-45 flex items-center justify-center bg-black/45 p-4"
        >
          <Card />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
