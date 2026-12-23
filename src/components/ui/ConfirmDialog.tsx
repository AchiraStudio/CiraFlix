import { Button } from './Button'
import { Dialog } from './Dialog'

/** Asks before something that cannot be undone. */
export function ConfirmDialog({
  title,
  children,
  action,
  onConfirm,
  onClose,
}: {
  title: string
  children: string
  action: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Dialog title={title} onClose={onClose} narrow>
      <div className="px-4 pb-4">
        <p className="text-[15px] text-ink-2">{children}</p>
        <div className="mt-5 flex justify-end gap-2">
          {/* First, so the dialog opens with the safe choice focused. */}
          <Button variant="secondary" data-autofocus onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {action}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
