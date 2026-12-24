import { Archive, ArchiveRestore, ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, Check, Copy, FolderPlus, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { saveable } from '../../components/library/menu'
import { Art } from '../../components/media/Art'
import { Button } from '../../components/ui/Button'
import { Chip } from '../../components/ui/Chip'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { LongText } from '../../components/ui/LongText'
import { copyCollection, createCollection, deleteCollection, editCollection, moveInCollection, setInCollection } from '../../library/actions'
import { counted, orderedKeys, savedIn, type Saved } from '../../library/cards'
import type { CollectionRow } from '../../library/state'
import { useLibrary } from '../../library/store'
import type { Card } from '../../metadata/normalize'
import { useToasts } from '../../stores/toast'
import { NameDialog } from './NameDialog'
import { SavedGrid } from './SavedGrid'

const address = (id: string) => `/library?tab=collections&c=${id}`

/** On phones the icons stand alone; the words stay for screen readers. */
const COMPACT = 'max-sm:!px-3.5'

/** A collection's titles in the viewer's order. */
function useOrdered(id: string): Saved[] {
  const titles = useLibrary((s) => s.titles)
  const items = useLibrary((s) => s.items[id])
  const positions = useLibrary((s) => s.positions[id])
  const saved = new Map(savedIn(titles, items).map((entry) => [`${entry.card.type}:${entry.card.id}`, entry]))
  return orderedKeys(items, positions).flatMap((key) => saved.get(key) ?? [])
}

function remove(id: string, card: Card) {
  const item = saveable(card)
  if (item) setInCollection(id, item, false)
}

function Reorder({ id, list }: { id: string; list: Saved[] }) {
  const arrow = 'inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30'
  return (
    <ol className="mt-4 max-w-2xl space-y-1">
      {list.map(({ card }, index) => {
        const key = `${card.type}:${card.id}`
        return (
          <li key={key} className="flex items-center gap-1 rounded-control border border-line bg-raised p-1.5">
            <Art path={card.poster} size="w92" alt="" className="aspect-2/3 w-10 shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1 truncate px-2 font-medium">{card.title}</span>
            <button type="button" aria-label={`Move ${card.title} up`} disabled={index === 0} onClick={() => moveInCollection(id, key, -1)} className={arrow}>
              <ArrowUp aria-hidden className="size-4" />
            </button>
            <button type="button" aria-label={`Move ${card.title} down`} disabled={index === list.length - 1} onClick={() => moveInCollection(id, key, 1)} className={arrow}>
              <ArrowDown aria-hidden className="size-4" />
            </button>
            <button type="button" aria-label={`Remove ${card.title}`} onClick={() => remove(id, card)} className={arrow}>
              <X aria-hidden className="size-4" />
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function Collection({ collection }: { collection: CollectionRow }) {
  const { id, name, description, archived } = collection
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const [reordering, setReordering] = useState(false)
  const list = useOrdered(id)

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
        {list.length > 1 && (
          <Button variant="secondary" aria-pressed={reordering} onClick={() => setReordering(!reordering)} className={COMPACT}>
            {reordering ? <Check aria-hidden className="size-4" /> : <ArrowUpDown aria-hidden className="size-4" />}
            <span className="max-sm:sr-only">{reordering ? 'Done' : 'Reorder'}</span>
          </Button>
        )}
        <Button variant="secondary" onClick={() => setDialog('edit')} className={COMPACT}>
          <Pencil aria-hidden className="size-4" />
          <span className="max-sm:sr-only">Edit</span>
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            const copy = copyCollection(id)
            if (copy) void navigate(address(copy))
          }}
          className={COMPACT}
        >
          <Copy aria-hidden className="size-4" />
          <span className="max-sm:sr-only">Duplicate</span>
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            editCollection(id, { archived: !archived })
            useToasts.getState().push(archived ? 'Restored to your collections' : 'Archived')
          }}
          className={COMPACT}
        >
          {archived ? <ArchiveRestore aria-hidden className="size-4" /> : <Archive aria-hidden className="size-4" />}
          <span className="max-sm:sr-only">{archived ? 'Unarchive' : 'Archive'}</span>
        </Button>
        <Button variant="secondary" onClick={() => setDialog('delete')} className={COMPACT}>
          <Trash2 aria-hidden className="size-4" />
          <span className="max-sm:sr-only">Delete</span>
        </Button>
      </div>
      {description && <LongText text={description} lines={3} className="mt-2 text-ink-2" />}
      {!list.length ? (
        <EmptyState icon={FolderPlus} title="This collection is empty">
          Add a film or series from its page, or from the right-click menu of any card.
        </EmptyState>
      ) : reordering ? (
        <Reorder id={id} list={list} />
      ) : (
        <SavedGrid
          list={list}
          ordered
          extra={(card) => [{ label: 'Remove from this collection', icon: Trash2, onSelect: () => remove(id, card) }]}
        />
      )}
      {dialog === 'edit' && (
        <NameDialog
          title="Edit collection"
          initial={name}
          about={description}
          action="Save"
          onSubmit={(value, about) => editCollection(id, { name: value, description: about })}
          onClose={() => setDialog(null)}
        />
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

function Tile({ collection }: { collection: CollectionRow }) {
  const list = useOrdered(collection.id)
  return (
    <Link to={address(collection.id)} className="group block rounded-surface border border-line bg-raised p-3 hover:border-ink-3">
      {/* The first three in the viewer's order are the cover. */}
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-control">
        {[0, 1, 2].map((slot) =>
          list[slot] ? <Art key={slot} path={list[slot].card.poster} size="w185" alt="" className="aspect-2/3" /> : <div key={slot} className="aspect-2/3 bg-sunken" />,
        )}
      </div>
      <div className="mt-3 truncate font-medium">{collection.name}</div>
      <div className="truncate text-[13px] text-ink-3">
        {counted(list.length, 'title')}
        {collection.description && ` · ${collection.description}`}
      </div>
    </Link>
  )
}

export function Collections({ open }: { open: string | null }) {
  const collections = useLibrary((s) => s.collections)
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [archive, setArchive] = useState(false)

  const current = open ? collections[open] : undefined
  if (current) return <Collection key={current.id} collection={current} />

  const all = Object.values(collections).sort((a, b) => a.name.localeCompare(b.name))
  const archived = all.filter((c) => c.archived).length
  const showArchived = archive && archived > 0
  const list = all.filter((c) => c.archived === showArchived)
  const create = () => setCreating(true)

  return (
    <>
      {all.length ? (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={create}>
              <FolderPlus aria-hidden className="size-4" />
              New collection
            </Button>
            {archived > 0 && (
              <Chip pressed={showArchived} onClick={() => setArchive(!showArchived)}>
                Archived ({archived})
              </Chip>
            )}
          </div>
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
            {list.map((collection) => (
              <Tile key={collection.id} collection={collection} />
            ))}
          </div>
          {!list.length && <p className="py-10 text-center text-ink-2">Every collection is archived.</p>}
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
          onSubmit={(name, description) => {
            const id = createCollection(name, description)
            if (id) void navigate(address(id))
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}
