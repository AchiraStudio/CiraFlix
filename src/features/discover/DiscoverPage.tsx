import { useSearchParams } from 'react-router'
import { PagedGrid } from '../../components/media/PagedGrid'
import { Chip } from '../../components/ui/Chip'
import { PageHeader } from '../../components/ui/PageHeader'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Select } from '../../components/ui/Select'
import { languageName, today } from '../../metadata/normalize'
import { useGenres } from '../../metadata/queries'
import { LANGUAGES } from '../../settings/schema'
import { discoverQuery, listPath, readFilters, SORTS, VIEWS, type Filters } from './filters'

const years = Array.from({ length: new Date().getFullYear() - 1919 }, (_, i) => String(new Date().getFullYear() - i))

export function DiscoverPage() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const genres = useGenres(filters.type).data?.genres ?? []
  const browsing = filters.view === 'browse'
  const people = filters.view === 'people'

  const set = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch }
    // Movie and series genre ids differ, so changing type drops them.
    if (patch.type && patch.type !== filters.type) next.genres = []
    const entries = Object.entries(next).flatMap(([key, value]) => {
      const text = Array.isArray(value) ? value.join(',') : value
      const standard = (key === 'view' && text === 'browse') || (key === 'type' && text === 'movie') || (key === 'sort' && text === 'popular')
      return text && !standard ? [[key, text]] : []
    })
    setParams(Object.fromEntries(entries), { replace: true })
  }

  return (
    <>
      <PageHeader title="Discover" />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!people && (
          <SegmentedControl
            label="Type"
            value={filters.type}
            onChange={(type) => set({ type })}
            options={[
              { value: 'movie', label: 'Movies' },
              { value: 'tv', label: 'Series' },
            ]}
          />
        )}
        <div className="shelf flex max-w-full gap-2 overflow-x-auto">
          {VIEWS.map((view) => (
            <Chip key={view.value} pressed={filters.view === view.value} onClick={() => set({ view: view.value })}>
              {view.label}
            </Chip>
          ))}
        </div>
      </div>

      {browsing && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Select label="Sort" value={filters.sort} onChange={(sort) => set({ sort })} options={SORTS} />
            <Select
              label="Year"
              value={filters.year}
              onChange={(year) => set({ year })}
              options={[{ value: '', label: 'Any year' }, ...years.map((y) => ({ value: y, label: y }))]}
            />
            <Select
              label="Rating"
              value={filters.rating}
              onChange={(rating) => set({ rating })}
              options={[{ value: '', label: 'Any rating' }, ...['8', '7', '6', '5'].map((r) => ({ value: r, label: `${r}+ rating` }))]}
            />
            <Select
              label="Original language"
              value={filters.language}
              onChange={(language) => set({ language })}
              options={[{ value: '', label: 'Any language' }, ...LANGUAGES.map((code) => ({ value: code, label: languageName(code) }))]}
            />
          </div>
          <div role="group" aria-label="Genres" className="shelf mt-3 flex gap-2 overflow-x-auto sm:flex-wrap">
            {genres.map((genre) => {
              const id = String(genre.id)
              const on = filters.genres.includes(id)
              return (
                <Chip key={id} pressed={on} onClick={() => set({ genres: on ? filters.genres.filter((g) => g !== id) : [...filters.genres, id] })}>
                  {genre.name}
                </Chip>
              )
            })}
          </div>
        </>
      )}

      <PagedGrid
        path={filters.view === 'browse' ? `discover/${filters.type}` : listPath(filters.view, filters.type)}
        query={browsing ? discoverQuery(filters, today()) : {}}
        type={people ? 'person' : filters.type}
        empty="Nothing matches these filters. Try removing one."
      />
    </>
  )
}
