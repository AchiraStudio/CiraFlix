import { ArrowLeft, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Art } from '../../components/media/Art'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { createCollection, deleteCollection, renameCollection, setInCollection } from '../../library/actions'
import { counted, savedIn } from '../../library/cards'
import { useLibrary } from '../../library/store'
import { NameDialog } from './NameDialog'
import { SavedGrid } from './SavedGrid'

const address = (id: string) => `/library?tab=collections&c=${id}`

function Collection({ id, name }: { id: string; name: string }) {
  const titles = useLibrary((s) => s.titles)
  const items = useLibrary((s) => s.items[id])
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const list = savedIn(titles, items)

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link
          to="/library?tab=collections"
          aria-label="All collections"
          className="inline-flex size-11 items-center justify-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink"
        >
          <ArrowLeft aria-hidden className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 basis-40 truncate text-xl font-semibold">{name}</h2>
        <Button variant="secondary" onClick={() => setDialog('rename')}>
          <Pencil aria-hidden className="size-4" />
          Rename
        </Button>
        <Button variant="secondary" onClick={() => setDialog('delete')}>
          <Trash2 aria-hidden className="size-4" />
          Delete
        </Button>
      </div>
      {list.length ? (
        <SavedGrid
          list={list}
          extra={(card) => [
            {
              label: 'Remove from this collection',
              icon: Trash2,
              onSelect: () => card.type !== 'person' && setInCollection(id, { ...card, type: card.type }, false),
            },
          ]}
        />
      ) : (
        <EmptyState icon={FolderPlus} title="This collection is empty">
          Add a film or series from its page, or from the right-click menu of any card.
        </EmptyState>
      )}
      {dialog === 'rename' && (
        <NameDialog title="Rename collection" initial={name} action="Save" onSubmit={(value) => renameCollection(id, value)} onClose={() => setDialog(null)} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`Delete “${name}”?`}
          action="Delete"
          onConfirm={() => {
            void navigate('/library?tab=collections', { replace: true })
            deleteCollection(id)
          }}
          onClose={() => setDialog(null)}
        >
          The collection is removed. The titles in it are not.
        </ConfirmDialog>
      )}
    </>
  )
}

export function Collections({ open }: { open: string | null }) {
  const collections = useLibrary((s) => s.collections)
  const items = useLibrary((s) => s.items)
  const titles = useLibrary((s) => s.titles)
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  const current = open ? collections[open] : undefined
  if (current) return <Collection key={current.id} id={current.id} name={current.name} />

  const list = Object.values(collections).sort((a, b) => a.name.localeCompare(b.name))
  const create = () => setCreating(true)

  return (
    <>
      {list.length ? (
        <>
          <div className="mt-4">
            <Button variant="secondary" onClick={create}>
              <FolderPlus aria-hidden className="size-4" />
              New collection
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
            {list.map((collection) => {
              const saved = savedIn(titles, items[collection.id])
              return (
                <Link key={collection.id} to={address(collection.id)} className="group block rounded-surface border border-line bg-raised p-3 hover:border-ink-3">
                  <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-control">
                    {[0, 1, 2].map((slot) =>
                      saved[slot] ? (
                        <Art key={slot} path={saved[slot].card.poster} size="w185" alt="" className="aspect-2/3" />
                      ) : (
                        <div key={slot} className="aspect-2/3 bg-sunken" />
                      ),
                    )}
                  </div>
                  <div className="mt-3 truncate font-medium">{collection.name}</div>
                  <div className="text-[13px] text-ink-3">
                    {counted(saved.length, 'title')}
                  </div>
                </Link>
              )
            })}
          </div>
        </>
      ) : (
        <EmptyState icon={FolderPlus} title="No collections yet" action={<Button onClick={create}>New collection</Button>}>
          Group films and series your own way.
        </EmptyState>
      )}
      {creating && (
        <NameDialog
          title="New collection"
          action="Create"
          onSubmit={(name) => {
            const id = createCollection(name)
            if (id) void navigate(address(id))
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}
