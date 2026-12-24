import { History, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ListShelf } from '../../components/media/ListShelf'
import { PagedGrid } from '../../components/media/PagedGrid'
import { menuRef } from '../../components/menu/registry'
import { Chip } from '../../components/ui/Chip'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchField } from '../../components/ui/SearchField'
import { Select } from '../../components/ui/Select'
import { YEARS } from '../discover/filters'
import { useSearchHistory } from './history'

const SCOPES = [
  { value: 'multi', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Series' },
  { value: 'person', label: 'People' },
] as const

const DEBOUNCE_MS = 300

/** TMDB narrows film and series searches by year. It offers no other search filter, and no sorting. */
const YEAR_PARAM = { movie: 'primary_release_year', tv: 'first_air_date_year' } as const

const address = (q: string, type: string, year: string) => ({ ...(q && { q }), ...(type !== 'multi' && { type }), ...(year && { year }) })

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const scope = SCOPES.find((s) => s.value === params.get('type'))?.value ?? 'multi'
  const yearParam = scope === 'movie' || scope === 'tv' ? YEAR_PARAM[scope] : null
  const year = yearParam && /^\d{4}$/.test(params.get('year') ?? '') ? params.get('year')! : ''
  const [text, setText] = useState(query)
  const [seen, setSeen] = useState(query) // the address as last rendered
  const [mine, setMine] = useState(query) // what this field last put in the address
  const history = useSearchHistory()

  // The address can change under the field, from the right-click menu or Back. It also
  // trails the field's own writes, and those must never overwrite what is being typed.
  if (seen !== query) {
    setSeen(query)
    if (query !== mine) {
      setMine(query)
      setText(query)
    }
  }

  const go = (q: string, type: string = scope, when: string = year) => {
    setMine(q)
    setParams(address(q, type, type === 'movie' || type === 'tv' ? when : ''), { replace: true })
  }

  useEffect(() => {
    const term = text.trim()
    if (term === query) return
    const timer = setTimeout(() => {
      setMine(term)
      setParams(address(term, scope, year), { replace: true })
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [text, query, scope, year, setParams])

  // A search counts once it has been acted on: Enter, or opening a result.
  const remember = () => query && history.add(query)

  return (
    <>
      <PageHeader title="Search" />
      <form
        role="search"
        className="mt-5 max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault()
          go(text.trim())
          history.add(text)
        }}
      >
        <SearchField label="Search movies, series and people" placeholder="Movies, series, actors, directors" value={text} onValue={setText} />
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {SCOPES.map((option) => (
          <Chip key={option.value} pressed={scope === option.value} onClick={() => go(text.trim(), option.value)}>
            {option.label}
          </Chip>
        ))}
        {yearParam && (
          <Select
            label="Year"
            value={year}
            onChange={(value) => go(text.trim(), scope, value)}
            options={[{ value: '', label: 'Any year' }, ...YEARS.map((y) => ({ value: y, label: y }))]}
          />
        )}
      </div>

      {query ? (
        <div onClickCapture={(event) => (event.target as Element).closest('a') && remember()}>
          <PagedGrid
            path={`search/${scope}`}
            query={{ query, ...(yearParam && year && { [yearParam]: year }) }}
            type={scope === 'multi' ? undefined : scope}
            empty={`No results for “${query}”. Check the spelling or try fewer words.`}
          />
        </div>
      ) : (
        <>
          {history.terms.length > 0 && (
            <section className="mt-8 max-w-2xl">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Recent searches</h2>
                <button type="button" onClick={history.clear} className="min-h-10 px-2 text-sm font-medium text-lead-text">
                  Clear
                </button>
              </div>
              <ul className="mt-1">
                {history.terms.map((term) => (
                  <li
                    key={term}
                    ref={menuRef(() => [{ label: 'Remove from history', icon: X, onSelect: () => history.remove(term) }])}
                    className="flex items-center rounded-control hover:bg-sunken"
                  >
                    <button type="button" onClick={() => go(term)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3 text-left">
                      <History aria-hidden className="size-4 shrink-0 text-ink-3" />
                      <span className="truncate">{term}</span>
                    </button>
                    <button type="button" aria-label={`Remove ${term}`} onClick={() => history.remove(term)} className="inline-flex size-11 items-center justify-center text-ink-3 hover:text-ink">
                      <X aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {/* TMDB has no list of trending searches, so these are trending titles. */}
          <ListShelf title="Trending today" path="trending/all/day" type="movie" />
          <ListShelf title="Popular people" path="person/popular" type="person" />
        </>
      )}
    </>
  )
}
