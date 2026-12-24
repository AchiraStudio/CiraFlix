import { useState, type FormEvent } from 'react'
import { createCollection, setInCollection, type Saveable } from '../../library/actions'
import { titleKey } from '../../library/state'
import { useLibrary } from '../../library/store'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { useCollectionPicker } from './picker'

function Picker({ item, onClose }: { item: Saveable; onClose: () => void }) {
  const collections = useLibrary((s) => s.collections)
  const items = useLibrary((s) => s.items)
  const [name, setName] = useState('')
  const key = titleKey(item)

  const create = (event: FormEvent) => {
    event.preventDefault()
    const id = createCollection(name)
    if (!id) return
    setInCollection(id, item, true)
    setName('')
  }

  const list = Object.values(collections)
    .filter((c) => !c.archived || key in (items[c.id] ?? {}))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Dialog title={`Collections for ${item.title}`} onClose={onClose} narrow>
      <div className="px-4 pb-4">
        {list.length ? (
          <ul className="max-h-64 overflow-y-auto">
            {list.map((collection) => (
              <li key={collection.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-sunken">
                  <input
                    type="checkbox"
                    checked={key in (items[collection.id] ?? {})}
                    onChange={(event) => setInCollection(collection.id, item, event.target.checked)}
                  />
                  <span className="truncate">{collection.name}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">No collections yet. Name one below.</p>
        )}
        <form onSubmit={create} className="mt-3 flex gap-2">
          <input
            type="text"
            aria-label="New collection name"
            placeholder="New collection"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="flex-1"
          />
          <Button type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </form>
      </div>
    </Dialog>
  )
}

export function CollectionPicker() {
  const { item, close } = useCollectionPicker()
  return item ? <Picker item={item} onClose={close} /> : null
}
