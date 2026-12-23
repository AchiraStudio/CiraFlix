import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** Built on the native dialog, which traps focus and closes on Escape by itself. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element?.open) element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // A click on the dialog itself, not its content, is a click on the backdrop.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="m-auto w-[min(60rem,calc(100vw-2rem))] max-w-none rounded-surface border border-line bg-raised p-0 shadow-float"
    >
      <div className="flex items-center justify-between gap-4 py-2 pr-2 pl-4">
        <h2 className="truncate font-semibold">{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="inline-flex size-11 items-center justify-center text-ink-2 hover:text-ink">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
