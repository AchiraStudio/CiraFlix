import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ErrorNote } from '../../components/media/ErrorNote'
import { MediaCard } from '../../components/media/MediaCard'
import { CARD_GRID } from '../../components/media/PagedGrid'
import { SubHeader } from '../../components/media/SubHeader'
import { Chip } from '../../components/ui/Chip'
import { SearchField } from '../../components/ui/SearchField'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Select } from '../../components/ui/Select'
import { usePerson } from '../../metadata/queries'
import type { Person } from '../../metadata/types'
import { BackButton } from '../details/BackButton'
import { arrange, ORDERS, personCredits } from './credits'

const TYPES = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Series' },
] as const

function Titles({ person }: { person: Person }) {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState('')
  const cast = personCredits(person.combined_credits?.cast)
  const crew = personCredits(person.combined_credits?.crew)
  // Only offer a side of the camera they have actually been on.
  const standard = (person.known_for_department === 'Acting' && cast.length) || !crew.length ? 'cast' : 'crew'
  const role = cast.length && crew.length ? (params.get('role') ?? standard) === 'crew' ? 'crew' : 'cast' : standard
  const type = TYPES.find((t) => t.value === params.get('type'))?.value ?? 'all'
  const order = ORDERS.find((o) => o.value === params.get('sort'))?.value ?? 'newest'

  // Filters live in the address, so going back restores them.
  const set = (patch: { role?: string; type?: string; sort?: string }) => {
    const next = { role, type, sort: order, ...patch }
    setParams(
      Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== { role: standard, type: 'all', sort: 'newest' }[key])),
      { replace: true },
    )
  }
  const shown = arrange(role === 'cast' ? cast : crew, { type, order, text })

  return (
    <>
      <SubHeader title="Movies and series" owner={person.name} to={`/person/${person.id}`} image={person.profile_path} person />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {cast.length > 0 && crew.length > 0 && (
          <SegmentedControl
            label="Credited for"
            value={role}
            onChange={(value) => set({ role: value })}
            options={[
              { value: 'cast', label: 'Acting' },
              { value: 'crew', label: 'Behind the camera' },
            ]}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {TYPES.map((option) => (
            <Chip key={option.value} pressed={type === option.value} onClick={() => set({ type: option.value })}>
              {option.label}
            </Chip>
          ))}
          <Select label="Sort" value={order} onChange={(value) => set({ sort: value })} options={ORDERS} />
        </div>
        <div className="w-full max-w-sm">
          <SearchField label="Find a title or role" placeholder="Find a title or role" value={text} onValue={setText} />
        </div>
      </div>
      <p role="status" className="mt-4 text-sm text-ink-3">
        {shown.length} title{shown.length === 1 ? '' : 's'}
      </p>
      <div className={CARD_GRID}>
        {shown.map((card) => (
          <MediaCard key={`${card.type}:${card.id}`} card={card} />
        ))}
      </div>
      {!shown.length && <p className="py-6 text-center text-ink-2">Nothing matches. Try another filter.</p>}
    </>
  )
}

export function CreditsPage() {
  const id = Number(useParams().id)
  const { data, error, refetch } = usePerson(id)

  if (data) return <Titles key={data.id} person={data} />
  return (
    <>
      <BackButton />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : <div className="skeleton mt-5 h-64 rounded-surface" />}
    </>
  )
}
