import { ListFilter } from 'lucide-react'
import { useState } from 'react'
import { MediaCard } from '../../components/media/MediaCard'
import { CARD_GRID } from '../../components/media/PagedGrid'
import type { MenuItem } from '../../components/menu/registry'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchField } from '../../components/ui/SearchField'
import { Select } from '../../components/ui/Select'
import { arrange, type Kind, type Saved, type Sort } from '../../library/cards'
import type { Card } from '../../metadata/normalize'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'Films and series' },
  { value: 'movie', label: 'Films' },
  { value: 'tv', label: 'Series' },
]

const SORTS: { value: Sort; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Release year' },
  { value: 'rating', label: 'Rating' },
]

/** A saved list with its filter and sort controls. */
export function SavedGrid({ list, extra }: { list: Saved[]; extra?: (card: Card) => MenuItem[] }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [sort, setSort] = useState<Sort>('added')
  const shown = arrange(list, kind, sort, text)

  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-56 sm:max-w-sm">
          <SearchField label="Filter this list" placeholder="Filter by title" value={text} onValue={setText} />
        </div>
        <Select label="Type" value={kind} onChange={setKind} options={KINDS} />
        <Select label="Sort" value={sort} onChange={setSort} options={SORTS} />
      </div>
      {shown.length ? (
        <div className={CARD_GRID}>
          {shown.map(({ card }) => (
            <MediaCard key={`${card.type}:${card.id}`} card={card} extra={extra && (() => extra(card))} />
          ))}
        </div>
      ) : (
        <EmptyState icon={ListFilter} title="Nothing matches">
          No title in this list fits that filter.
        </EmptyState>
      )}
    </>
  )
}
