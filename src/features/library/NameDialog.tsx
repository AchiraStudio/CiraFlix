import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'

export function NameDialog({
  title,
  initial = '',
  action,
  onSubmit,
  onClose,
}: {
  title: string
  initial?: string
  action: string
  onSubmit: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    onSubmit(name)
    onClose()
  }

  return (
    <Dialog title={title} onClose={onClose} narrow>
      <form onSubmit={submit} className="px-4 pb-4">
        <input
          type="text"
          data-autofocus
          aria-label="Collection name"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim()}>
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
