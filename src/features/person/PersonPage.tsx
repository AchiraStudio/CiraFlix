import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Art, PersonIcon } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { CardShelf } from '../../components/media/ListShelf'
import { Chip } from '../../components/ui/Chip'
import { formatDate, toCards, type Card } from '../../metadata/normalize'
import { usePerson } from '../../metadata/queries'
import type { Person } from '../../metadata/types'
import { BackButton } from '../details/BackButton'
import { filmography, knownFor } from './credits'

function Filmography({ cast, crew, department }: { cast: Card[]; crew: Card[]; department: string }) {
  const [role, setRole] = useState<'cast' | 'crew'>(department !== 'Acting' && crew.length ? 'crew' : 'cast')
  const [type, setType] = useState<'all' | 'movie' | 'tv'>('all')
  const list = filmography(role === 'cast' ? cast : crew).filter((card) => type === 'all' || card.type === type)

  return (
    <section className="mt-8 max-w-3xl">
      <h2 className="text-xl font-semibold">Filmography</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {cast.length > 0 && crew.length > 0 && (
          <>
            <Chip pressed={role === 'cast'} onClick={() => setRole('cast')}>
              Acting
            </Chip>
            <Chip pressed={role === 'crew'} onClick={() => setRole('crew')}>
              Behind the camera
            </Chip>
            <span aria-hidden className="mx-1 w-px bg-line" />
          </>
        )}
        {(['all', 'movie', 'tv'] as const).map((value) => (
          <Chip key={value} pressed={type === value} onClick={() => setType(value)}>
            {{ all: 'All', movie: 'Movies', tv: 'Series' }[value]}
          </Chip>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-line">
        {list.map((card) => (
          <li key={`${card.type}:${card.id}`}>
            <Link to={`/${card.type}/${card.id}`} className="flex min-h-12 items-baseline gap-4 rounded-lg px-2 py-3 hover:bg-sunken">
              <span className="w-12 shrink-0 text-sm text-ink-3 tabular-nums">{card.year ?? '—'}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{card.title}</span>
                {card.note && <span className="text-sm text-ink-3"> · {card.note}</span>}
              </span>
              <span className="text-[13px] text-ink-3">{card.type === 'tv' ? 'Series' : 'Movie'}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!list.length && <p className="py-6 text-ink-2">No credits of this kind.</p>}
    </section>
  )
}

function Profile({ person }: { person: Person }) {
  const [expanded, setExpanded] = useState(false)
  const cast = toCards(person.combined_credits?.cast)
  const crew = toCards(person.combined_credits?.crew)
  const long = person.biography.length > 600

  return (
    <>
      <BackButton />
      <div className="mt-5 flex flex-col gap-6 sm:flex-row">
        <Art path={person.profile_path} size="w342" alt={person.name} icon={PersonIcon} className="aspect-2/3 w-40 shrink-0 self-start rounded-surface sm:w-56" />
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{person.name}</h1>
          <p className="mt-2 text-sm text-ink-2">
            {[
              person.known_for_department,
              person.birthday && `Born ${formatDate(person.birthday)}`,
              person.deathday && `Died ${formatDate(person.deathday)}`,
              person.place_of_birth,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className={`mt-4 leading-relaxed whitespace-pre-line select-text ${long && !expanded ? 'line-clamp-7' : ''}`}>
            {person.biography || 'No biography yet.'}
          </p>
          {long && (
            <button type="button" onClick={() => setExpanded(!expanded)} className="min-h-10 text-sm font-medium text-lead-text">
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>
      </div>

      <CardShelf title="Known for" cards={knownFor(person.known_for_department === 'Acting' || !crew.length ? cast : crew)} />
      <Filmography cast={cast} crew={crew} department={person.known_for_department} />
    </>
  )
}

export function PersonPage() {
  const id = Number(useParams().id)
  const { data, error, refetch } = usePerson(id)

  if (data) return <Profile key={data.id} person={data} />
  return (
    <>
      <BackButton />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : <div className="skeleton mt-5 h-64 rounded-surface" />}
    </>
  )
}
