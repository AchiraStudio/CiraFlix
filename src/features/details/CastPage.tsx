import { Link, useParams, useSearchParams } from 'react-router'
import { useState } from 'react'
import { Art, PersonIcon } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { SubHeader } from '../../components/media/SubHeader'
import { SearchField } from '../../components/ui/SearchField'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { useDetails } from '../../metadata/queries'
import type { Details, MediaType } from '../../metadata/types'
import { BackButton } from './BackButton'
import { castOf, crewOf, type Credit } from './credits'

function People({ people }: { people: Credit[] }) {
  return (
    <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-x-4">
      {people.map((person) => (
        <li key={person.id} className="[contain-intrinsic-size:auto_6rem] [content-visibility:auto]">
          <Link to={`/person/${person.id}`} className="flex items-center gap-3 rounded-control p-2 hover:bg-sunken focus-visible:-outline-offset-2">
            <Art path={person.profile} size="w185" alt="" icon={PersonIcon} className="aspect-2/3 w-14 shrink-0 rounded-lg" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{person.name}</span>
              {person.role && <span className="line-clamp-2 text-sm text-ink-2">{person.role}</span>}
              {person.episodes ? (
                <span className="block text-[13px] text-ink-3">
                  {person.episodes} episode{person.episodes > 1 ? 's' : ''}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Credits({ type, details }: { type: MediaType; details: Details }) {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState('')
  const tab = params.get('tab') === 'crew' ? 'crew' : 'cast'
  const title = details.title ?? details.name ?? ''

  const needle = filter.trim().toLocaleLowerCase()
  const matches = (person: Credit) => !needle || `${person.name} ${person.role}`.toLocaleLowerCase().includes(needle)
  const cast = castOf(details)
  const crew = crewOf(details)
  const groups = tab === 'cast' ? [{ department: '', people: cast }] : crew
  const shown = groups.map((group) => ({ ...group, people: group.people.filter(matches) })).filter((group) => group.people.length)

  return (
    <>
      <SubHeader title="Cast and crew" owner={title} to={`/${type}/${details.id}`} image={details.poster_path ?? null} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Show"
          value={tab}
          onChange={(value) => setParams(value === 'crew' ? { tab: value } : {}, { replace: true })}
          options={[
            { value: 'cast', label: `Cast ${cast.length}` },
            { value: 'crew', label: `Crew ${crew.reduce((sum, group) => sum + group.people.length, 0)}` },
          ]}
        />
        <div className="w-full max-w-sm">
          <SearchField label="Find a person or role" placeholder="Find a person or role" value={filter} onValue={setFilter} />
        </div>
      </div>
      {shown.map((group) => (
        <section key={group.department} className="mt-6">
          {group.department && <h2 className="text-lg font-semibold">{group.department}</h2>}
          <People people={group.people} />
        </section>
      ))}
      {!shown.length && <p className="py-10 text-center text-ink-2">{needle ? `No one matches “${filter.trim()}”.` : 'TMDB lists no one here yet.'}</p>}
    </>
  )
}

export function CastPage({ type }: { type: MediaType }) {
  const id = Number(useParams().id)
  const { data, error, refetch } = useDetails(type, id)

  if (data) return <Credits key={data.id} type={type} details={data} />
  return (
    <>
      <BackButton />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : <div className="skeleton mt-5 h-64 rounded-surface" />}
    </>
  )
}
