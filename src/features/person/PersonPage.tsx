import { Film } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Art, PersonIcon } from '../../components/media/Art'
import { Backdrop } from '../../components/media/Backdrop'
import { ErrorNote } from '../../components/media/ErrorNote'
import { ABOUT_GRID, Facts } from '../../components/media/Facts'
import { CardShelf } from '../../components/media/ListShelf'
import { LongText } from '../../components/ui/LongText'
import { formatDate, today } from '../../metadata/normalize'
import { usePerson } from '../../metadata/queries'
import type { Person } from '../../metadata/types'
import { BackButton } from '../details/BackButton'
import { age, knownFor, latest, personCredits } from './credits'

function Profile({ person }: { person: Person }) {
  const cast = personCredits(person.combined_credits?.cast)
  const crew = personCredits(person.combined_credits?.crew)
  // Whichever side of the camera they are known for leads the page.
  const main = person.known_for_department === 'Acting' || !crew.length ? cast : crew
  const best = knownFor(main)
  const titles = new Set([...cast, ...crew].map((card) => `${card.type}:${card.id}`)).size
  const years = person.birthday ? age(person.birthday, person.deathday ?? today()) : null

  return (
    <>
      <Backdrop path={best.find((card) => card.backdrop)?.backdrop} className="min-h-[min(52vh,28rem)]">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <Art path={person.profile_path} size="w342" alt={person.name} icon={PersonIcon} className="aspect-2/3 w-32 shrink-0 rounded-surface shadow-float sm:w-48" />
          <div className="min-w-0 flex-1 basis-56">
            <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">{person.name}</h1>
            <p className="mt-2 text-sm font-medium text-ink-2">
              {[person.known_for_department, years !== null && (person.deathday ? `Died at ${years}` : `${years} years old`), person.place_of_birth]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {titles > 0 && (
              <Link
                to={`/person/${person.id}/credits`}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-control bg-lead px-5 text-[15px] font-semibold text-lead-ink transition hover:brightness-110 active:scale-[0.97]"
              >
                <Film aria-hidden className="size-4" />
                All movies and series ({titles})
              </Link>
            )}
          </div>
        </div>
      </Backdrop>

      <div className={ABOUT_GRID}>
        <section className="min-w-0">
          <h2 className="mb-2 text-xl font-semibold">Biography</h2>
          <LongText text={person.biography || 'TMDB has no biography for them yet.'} lines={8} />
        </section>
        <Facts
          rows={[
            ['Born', formatDate(person.birthday)],
            ['Died', formatDate(person.deathday)],
            ['Place of birth', person.place_of_birth ?? ''],
            ['Also known as', (person.also_known_as ?? []).slice(0, 3).join(', ')],
            ['Acting credits', cast.length ? String(cast.length) : ''],
            ['Behind the camera', crew.length ? String(crew.length) : ''],
          ]}
        />
      </div>

      <CardShelf title="Known for" cards={best} />
      <CardShelf title="Latest" cards={latest(main, today())} />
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
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : <div className="skeleton mt-5 h-[40vh] rounded-surface" />}
    </>
  )
}
