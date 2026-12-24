import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useCloseOnBack } from '../../platform/back'

/** Built on the native dialog, which traps focus and closes on Escape by itself. */
export function Dialog({
  title,
  onClose,
  children,
  narrow = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  /** For questions and short forms. */
  narrow?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useCloseOnBack(onClose)

  useEffect(() => {
    const element = dialog.current
    if (!element?.open) element?.showModal()
    // Opening focuses the first control, the close button. Forms and questions say which they want.
    element?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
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
      // On a phone it rises from the bottom edge, within reach of a thumb.
      className={`m-auto max-w-none rounded-surface border border-line bg-raised p-0 text-ink shadow-float max-sm:mb-0 max-sm:!w-full max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-(--safe-bottom) ${narrow ? 'w-[min(26rem,calc(100vw-2rem))]' : 'w-[min(60rem,calc(100vw-2rem))]'}`}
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
