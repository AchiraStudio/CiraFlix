import { Clapperboard, Play, RotateCcw, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Art, PersonIcon } from '../../components/media/Art'
import { ErrorNote } from '../../components/media/ErrorNote'
import { CardShelf } from '../../components/media/ListShelf'
import { Shelf, ShelfItem } from '../../components/media/Shelf'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Select } from '../../components/ui/Select'
import { formatDate, formatRuntime, languageName, toCard, toCards, trailerOf } from '../../metadata/normalize'
import { useDetails } from '../../metadata/queries'
import type { CastMember, CrewMember, Details, MediaType } from '../../metadata/types'
import { recordView } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { keyOf, resumeAt } from '../../playback/progress'
import { requestFor } from '../player/request'
import { usePlay } from '../player/usePlay'
import { BackButton } from './BackButton'
import { EpisodeList } from './EpisodeList'
import { LibraryActions } from './LibraryActions'

const clock = (seconds: number) => {
  const h = Math.floor(seconds / 3600)
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(h ? 2 : 1, '0')
  return `${h ? `${h}:` : ''}${m}:${String(seconds % 60).padStart(2, '0')}`
}

function PeopleShelf({ title, people }: { title: string; people: { person: CastMember | CrewMember; role: string }[] }) {
  if (!people.length) return null
  return (
    <Shelf title={title}>
      {people.map(({ person, role }) => (
        <ShelfItem key={`${person.id}:${role}`}>
          <Link to={`/person/${person.id}`} className="group block rounded-control">
            <div className="overflow-hidden rounded-control">
              <Art path={person.profile_path} size="w185" alt="" icon={PersonIcon} className="aspect-2/3 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="mt-2 truncate text-[15px] font-medium">{person.name}</div>
            <div className="truncate text-[13px] text-ink-3">{role}</div>
          </Link>
        </ShelfItem>
      ))}
    </Shelf>
  )
}

const CREW_JOBS = ['Director', 'Screenplay', 'Writer', 'Story', 'Producer', 'Executive Producer', 'Original Music Composer', 'Director of Photography']

function creditsOf(details: Details) {
  const credits = details.aggregate_credits ?? details.credits
  const cast = (credits?.cast ?? []).slice(0, 24).map((person) => ({
    person,
    role: person.character || person.roles?.map((r) => r.character).filter(Boolean)[0] || '',
  }))
  const jobsOf = (member: CrewMember) => member.jobs?.map((j) => j.job) ?? (member.job ? [member.job] : [])
  const crew = (credits?.crew ?? [])
    .flatMap((person) => {
      const job = CREW_JOBS.find((j) => jobsOf(person).includes(j))
      return job ? [{ person, role: job }] : []
    })
    .sort((a, b) => CREW_JOBS.indexOf(a.role) - CREW_JOBS.indexOf(b.role))
    .filter((entry, index, all) => all.findIndex((other) => other.person.id === entry.person.id) === index)
    .slice(0, 16)
  const directors = (credits?.crew ?? []).filter((p) => jobsOf(p).includes('Director'))
  return { cast, crew, directors }
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-x-6 gap-y-4">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-3">{label}</dt>
            <dd className="mt-0.5 text-[15px]">{value}</dd>
          </div>
        ))}
    </dl>
  )
}

function Title({ type, details }: { type: MediaType; details: Details }) {
  const card = toCard(details, type)!
  const entries = useLibrary((s) => s.entries)
  const item = { type, id: card.id, title: card.title, poster: card.poster, backdrop: card.backdrop, year: card.year, rating: card.rating }

  // Remembered as recently viewed, once per visit.
  useEffect(() => {
    recordView({ type, id: card.id, title: card.title, poster: card.poster, backdrop: card.backdrop, year: card.year, rating: card.rating })
  }, [type, card.id, card.title, card.poster, card.backdrop, card.year, card.rating])
  const play = usePlay()
  const [trailerOpen, setTrailerOpen] = useState(false)
  const request = requestFor({ ...card, type }, entries)
  const resume = resumeAt(entries, request.media)
  const [picked, setPicked] = useState<number | null>(null)

  const seasons = (details.seasons ?? []).filter((s) => s.episode_count > 0)
  const watching = request.media.kind === 'tv' ? request.media.season : 0
  const season = picked ?? (seasons.find((s) => s.season_number === watching) ?? seasons.find((s) => s.season_number > 0) ?? seasons[0])?.season_number

  const { cast, crew, directors } = creditsOf(details)
  const trailer = trailerOf(details)
  const original = details.original_title ?? details.original_name
  const makers = type === 'tv' ? (details.created_by ?? []) : directors
  const runtime = formatRuntime(details.runtime ?? details.episode_run_time?.[0])

  const episodeLabel = request.media.kind === 'tv' ? ` S${request.media.season} E${request.media.episode}` : ''
  const started = resume > 0 || (request.media.kind === 'tv' && entries[keyOf(request.media)] !== undefined)

  return (
    <>
      <header className="bleed relative flex min-h-[min(68vh,36rem)] flex-col justify-end">
        <Art path={card.backdrop} size="w1280" alt="" className="!absolute inset-0" />
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-bg via-bg/65 to-bg/10" />
        <div className="relative mb-auto">
          <BackButton />
        </div>
        <div className="relative flex items-end gap-6 pt-20">
          <Art path={card.poster} size="w342" alt="" className="hidden aspect-2/3 w-44 shrink-0 rounded-surface shadow-float md:block" />
          <div className="min-w-0 max-w-3xl">
            <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">{card.title}</h1>
            {original && original !== card.title && <p className="mt-1 text-ink-2">{original}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-ink-2">
              {card.rating !== null && (
                <span className="inline-flex items-center gap-1">
                  <Star aria-hidden className="size-4 fill-current text-accent-text" />
                  {card.rating.toFixed(1)}
                </span>
              )}
              {card.year && <span>{card.year}</span>}
              {type === 'tv' && details.number_of_seasons ? (
                <span>
                  {details.number_of_seasons} season{details.number_of_seasons > 1 ? 's' : ''}
                </span>
              ) : null}
              {runtime && <span>{type === 'tv' ? `${runtime} episodes` : runtime}</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {details.genres.map((genre) => (
                <Link
                  key={genre.id}
                  to={`/discover?type=${type}&genres=${genre.id}`}
                  className="rounded-lg border border-line bg-raised/70 px-2.5 py-1 text-[13px] font-medium hover:border-ink-3"
                >
                  {genre.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={() => play(request)}>
          <Play aria-hidden className="size-4 fill-current" />
          {resume ? `Resume${episodeLabel} at ${clock(resume)}` : `${started ? 'Continue' : 'Play'}${episodeLabel}`}
        </Button>
        {resume > 0 && (
          <Button variant="secondary" onClick={() => play({ ...request, startOver: true })}>
            <RotateCcw aria-hidden className="size-4" />
            Start over
          </Button>
        )}
        {trailer && (
          <Button variant="secondary" onClick={() => setTrailerOpen(true)}>
            <Clapperboard aria-hidden className="size-4" />
            Trailer
          </Button>
        )}
        <LibraryActions item={item} />
      </div>

      {details.tagline && <p className="mt-6 text-lg text-ink-2 italic">{details.tagline}</p>}
      <p className="mt-3 max-w-3xl leading-relaxed select-text">{details.overview || 'No description yet.'}</p>
      {makers.length > 0 && (
        <p className="mt-4 text-[15px]">
          <span className="text-ink-3">{type === 'tv' ? 'Created by ' : 'Directed by '}</span>
          {makers.slice(0, 4).map((person, index) => (
            <span key={person.id}>
              {index > 0 && ', '}
              <Link to={`/person/${person.id}`} className="font-medium text-lead-text">
                {person.name}
              </Link>
            </span>
          ))}
        </p>
      )}

      {type === 'tv' && season !== undefined && (
        <section className="mt-8 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Episodes</h2>
            <Select
              label="Season"
              value={String(season)}
              onChange={(value) => setPicked(Number(value))}
              options={seasons.map((s) => ({ value: String(s.season_number), label: `${s.name} (${s.episode_count})` }))}
            />
          </div>
          <div className="mt-3">
            <EpisodeList
              tvId={details.id}
              season={season}
              onPlay={(episode) => play({ ...request, media: { kind: 'tv', tmdbId: details.id, ...episode } })}
            />
          </div>
        </section>
      )}

      <PeopleShelf title="Cast" people={cast} />
      <PeopleShelf title="Crew" people={crew} />

      <Facts
        rows={[
          [type === 'tv' ? 'First aired' : 'Released', formatDate(card.date)],
          ['Status', details.status ?? ''],
          ['Original language', details.original_language ? languageName(details.original_language) : ''],
          ['Spoken', (details.spoken_languages ?? []).map((l) => l.english_name).join(', ')],
          ['Popularity', details.popularity ? Math.round(details.popularity).toLocaleString() : ''],
          ['Production', details.production_companies.map((c) => c.name).join(', ')],
        ]}
      />

      <CardShelf title="Recommended" cards={toCards(details.recommendations?.results, type)} />
      <CardShelf title={type === 'tv' ? 'Similar series' : 'Similar movies'} cards={toCards(details.similar?.results, type)} />

      {trailerOpen && trailer && (
        <Dialog title={`${card.title}: ${trailer.name}`} onClose={() => setTrailerOpen(false)}>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0`}
            title={trailer.name}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="aspect-video w-full border-0 bg-black"
          />
        </Dialog>
      )}
    </>
  )
}

export function DetailsPage({ type }: { type: MediaType }) {
  const id = Number(useParams().id)
  const { data, error, refetch } = useDetails(type, id)

  if (data) return <Title key={data.id} type={type} details={data} />
  return (
    <>
      <BackButton />
      {error ? (
        <ErrorNote error={error} onRetry={() => void refetch()} />
      ) : (
        <div className="mt-4 space-y-4">
          <div className="skeleton h-[40vh] rounded-surface" />
          <div className="skeleton h-8 w-1/2 rounded" />
          <div className="skeleton h-24 rounded" />
        </div>
      )}
    </>
  )
}
