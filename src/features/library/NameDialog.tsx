import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'

/** A collection's name and what it is for. */
export function NameDialog({
  title,
  initial = '',
  about = '',
  action,
  onSubmit,
  onClose,
}: {
  title: string
  initial?: string
  about?: string
  action: string
  onSubmit: (name: string, description: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [description, setDescription] = useState(about)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    onSubmit(name, description)
    onClose()
  }

  return (
    <Dialog title={title} onClose={onClose} narrow>
      <form onSubmit={submit} className="px-4 pb-4">
        <input
          type="text"
          data-autofocus
          aria-label="Collection name"
          placeholder="Name"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full"
        />
        <textarea
          aria-label="Description"
          placeholder="Description (optional)"
          rows={3}
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="mt-2 w-full"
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
