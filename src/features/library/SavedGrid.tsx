import { ListFilter } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MediaCard } from '../../components/media/MediaCard'
import { CARD_GRID } from '../../components/media/PagedGrid'
import type { MenuItem } from '../../components/menu/registry'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchField } from '../../components/ui/SearchField'
import { Select } from '../../components/ui/Select'
import { arrange, NO_FILTER, STATUS_LABEL, statusReader, type Filter, type Saved, type Sort, type Status } from '../../library/cards'
import { useLibrary } from '../../library/store'
import type { Card } from '../../metadata/normalize'
import { useGenres } from '../../metadata/queries'
import type { MediaType } from '../../metadata/types'
import { useMissingFacts } from './useMissingFacts'

const KINDS: { value: Filter['kind']; label: string }[] = [
  { value: 'all', label: 'Films and series' },
  { value: 'movie', label: 'Films' },
  { value: 'tv', label: 'Series' },
]

const STATUSES: { value: Filter['status']; label: string }[] = [
  { value: 'all', label: 'Any status' },
  ...(Object.keys(STATUS_LABEL) as Status[]).map((value) => ({ value, label: STATUS_LABEL[value] })),
]

const SORTS: { value: Sort; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Release year' },
  { value: 'rating', label: 'TMDB rating' },
  { value: 'mine', label: 'Your rating' },
  { value: 'runtime', label: 'Shortest first' },
]

/** A saved list with its filter and sort controls. `ordered` lists arrive in the viewer's own order. */
export function SavedGrid({ list, extra, ordered = false }: { list: Saved[]; extra?: (card: Card) => MenuItem[]; ordered?: boolean }) {
  const [filter, setFilter] = useState(NO_FILTER)
  const [sort, setSort] = useState<Sort>(ordered ? 'order' : 'added')
  const marks = useLibrary((s) => s.marks)
  const entries = useLibrary((s) => s.entries)
  const notes = useLibrary((s) => s.notes)
  const movieGenres = useGenres('movie').data?.genres
  const tvGenres = useGenres('tv').data?.genres
  const failed = useMissingFacts(list)
  const set = (patch: Partial<Filter>) => setFilter((current) => ({ ...current, ...patch }))

  // Only what this list actually contains is offered.
  const genreIds = new Set(list.flatMap(({ card }) => card.genres ?? []))
  const genres = new Map([...(movieGenres ?? []), ...(tvGenres ?? [])].filter((g) => genreIds.has(g.id)).map((g) => [g.id, g.name]))
  const years = [...new Set(list.flatMap(({ card }) => (card.year ? [String(card.year)] : [])))].sort().reverse()

  const status = useMemo(() => statusReader({ marks, entries }), [marks, entries])
  // The same card objects between renders, so MediaCard's memo holds.
  const cards = useMemo(
    () =>
      new Map(
        list.map(({ card }) => {
          const state = status({ type: card.type as MediaType, id: card.id })
          return [`${card.type}:${card.id}`, state === 'unwatched' ? card : { ...card, note: STATUS_LABEL[state] }]
        }),
      ),
    [list, status],
  )
  const shown = arrange(list, filter, sort, { status, notes })
  const filtered = JSON.stringify(filter) !== JSON.stringify(NO_FILTER)

  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-56 sm:max-w-sm">
          <SearchField label="Filter this list" placeholder="Filter by title" value={filter.text} onValue={(text) => set({ text })} />
        </div>
        <Select label="Type" value={filter.kind} onChange={(kind) => set({ kind })} options={KINDS} />
        <Select label="Status" value={filter.status} onChange={(value) => set({ status: value })} options={STATUSES} />
        {genres.size > 0 && (
          <Select
            label="Genre"
            value={filter.genre}
            onChange={(genre) => set({ genre })}
            options={[{ value: '', label: 'Any genre' }, ...[...genres].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ value: String(id), label: name }))]}
          />
        )}
        {years.length > 1 && (
          <Select label="Year" value={filter.year} onChange={(year) => set({ year })} options={[{ value: '', label: 'Any year' }, ...years.map((y) => ({ value: y, label: y }))]} />
        )}
        <Select label="Sort" value={sort} onChange={setSort} options={ordered ? [{ value: 'order', label: 'Your order' }, ...SORTS] : SORTS} />
        {filtered && (
          <Button variant="ghost" onClick={() => setFilter(NO_FILTER)}>
            Reset
          </Button>
        )}
      </div>
      {failed && (
        <p role="status" className="mt-3 text-sm text-ink-3">
          Some details could not be loaded, so genre and length may be missing for a few titles.
        </p>
      )}
      {shown.length ? (
        <div className={CARD_GRID}>
          {shown.map(({ card }) => (
            <MediaCard key={`${card.type}:${card.id}`} card={cards.get(`${card.type}:${card.id}`)!} extra={extra && (() => extra(card))} />
          ))}
        </div>
      ) : (
        <EmptyState icon={ListFilter} title="Nothing matches">
          No title in this list fits those filters.
        </EmptyState>
      )}
    </>
  )
}
