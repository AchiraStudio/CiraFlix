import { Clapperboard, Play, RotateCcw, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Art, PersonIcon } from '../../components/media/Art'
import { Backdrop } from '../../components/media/Backdrop'
import { ErrorNote } from '../../components/media/ErrorNote'
import { ABOUT_GRID, Facts } from '../../components/media/Facts'
import { CardShelf } from '../../components/media/ListShelf'
import { Shelf, ShelfItem } from '../../components/media/Shelf'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LongText } from '../../components/ui/LongText'
import { Select } from '../../components/ui/Select'
import { formatDate, formatRuntime, languageName, toCard, runtimeOf, toCards, trailerOf } from '../../metadata/normalize'
import { useDetails } from '../../metadata/queries'
import type { Details, MediaType } from '../../metadata/types'
import { recordView, setEpisodeWatched } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { nextEpisode } from '../../playback/episodes'
import { clock, keyOf, resumeAt } from '../../playback/progress'
import { requestFor } from '../player/request'
import { usePlay } from '../player/usePlay'
import { BackButton } from './BackButton'
import { castOf, keyCredits, type Credit } from './credits'
import { EpisodeList } from './EpisodeList'
import { LibraryActions } from './LibraryActions'
import { Notes } from './Notes'
import { Reviews } from './Reviews'

const SHELF_CAST = 20

function CastShelf({ cast, to }: { cast: Credit[]; to: string }) {
  if (!cast.length) return null
  return (
    <Shelf
      title="Cast"
      action={
        <Link to={to} className="rounded-control px-2 py-2 text-sm font-medium text-lead-text">
          All cast and crew
        </Link>
      }
    >
      {cast.slice(0, SHELF_CAST).map((person) => (
        <ShelfItem key={person.id}>
          <Link to={`/person/${person.id}`} className="group block rounded-control">
            <div className="overflow-hidden rounded-control">
              <Art path={person.profile} size="w185" alt="" icon={PersonIcon} className="aspect-2/3 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="mt-2 truncate text-[15px] font-medium">{person.name}</div>
            <div className="line-clamp-2 text-[13px] text-ink-3">{person.role}</div>
          </Link>
        </ShelfItem>
      ))}
    </Shelf>
  )
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 })
const money = (amount: number | undefined) => (amount ? dollars.format(amount) : '')

function Title({ type, details }: { type: MediaType; details: Details }) {
  const card = toCard(details, type)!
  const entries = useLibrary((s) => s.entries)
  const genres = details.genres.map((g) => g.id).join(',')
  const length = runtimeOf(details)
  const item = { type, id: card.id, title: card.title, poster: card.poster, backdrop: card.backdrop, year: card.year, rating: card.rating, genres, runtime: length }

  // Remembered as recently viewed, once per visit.
  useEffect(() => {
    recordView({ type, id: card.id, title: card.title, poster: card.poster, backdrop: card.backdrop, year: card.year, rating: card.rating, genres, runtime: length })
  }, [type, card.id, card.title, card.poster, card.backdrop, card.year, card.rating, genres, length])
  const play = usePlay()
  const [trailerOpen, setTrailerOpen] = useState(false)
  const request = requestFor({ ...card, type }, entries)
  const resume = resumeAt(entries, request.media)
  const [picked, setPicked] = useState<number | null>(null)

  const seasons = (details.seasons ?? []).filter((s) => s.episode_count > 0)
  const watching = request.media.kind === 'tv' ? request.media.season : 0
  const season = picked ?? (seasons.find((s) => s.season_number === watching) ?? seasons.find((s) => s.season_number > 0) ?? seasons[0])?.season_number

  const cast = castOf(details)
  const makers = keyCredits(details)
  const trailer = trailerOf(details)
  const original = details.original_title ?? details.original_name
  const runtime = formatRuntime(length)

  const episodeLabel = request.media.kind === 'tv' ? ` S${request.media.season} E${request.media.episode}` : ''
  const started = resume > 0 || (request.media.kind === 'tv' && entries[keyOf(request.media)] !== undefined)

  return (
    <>
      <Backdrop path={card.backdrop} className="min-h-[min(72vh,40rem)]">
        <div className="flex items-end gap-6">
          <Art path={card.poster} size="w342" alt="" className="hidden aspect-2/3 w-48 shrink-0 rounded-surface shadow-float md:block" />
          <div className="min-w-0 max-w-3xl">
            <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">{card.title}</h1>
            {original && original !== card.title && <p className="mt-1 text-ink-2">{original}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-ink-2">
              {card.rating !== null && (
                <span className="inline-flex items-center gap-1 text-ink">
                  <Star aria-hidden className="size-4 fill-current text-accent-text" />
                  {card.rating.toFixed(1)}
                  <span className="font-normal text-ink-2">({card.votes.toLocaleString()} votes)</span>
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
      </Backdrop>

      <div className="mt-5 flex flex-wrap gap-3 max-sm:[&>button:first-child]:w-full">
        <Button data-tv-first onClick={() => play(request)}>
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

      <div className={ABOUT_GRID}>
        <div className="min-w-0">
          {details.tagline && <p className="mb-2 text-lg text-ink-2 italic">{details.tagline}</p>}
          <LongText text={details.overview || 'No description yet.'} />
          {makers.length > 0 && (
            <dl className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-x-6 gap-y-4">
              {makers.map(({ label, people }) => (
                <div key={label}>
                  <dt className="text-[13px] text-ink-3">{label}</dt>
                  <dd className="mt-0.5 text-[15px]">
                    {people.map((person, index) => (
                      <span key={person.id}>
                        {index > 0 && ', '}
                        <Link to={`/person/${person.id}`} className="font-medium text-lead-text">
                          {person.name}
                        </Link>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <Notes item={item} />
        </div>
        <Facts
          rows={[
            [type === 'tv' ? 'First aired' : 'Released', formatDate(card.date)],
            ['Status', details.status ?? ''],
            ['Original language', details.original_language ? languageName(details.original_language) : ''],
            ['Spoken', (details.spoken_languages ?? []).map((l) => l.english_name).join(', ')],
            ['Country', (details.production_countries ?? []).map((c) => c.name).join(', ')],
            ['Budget', money(details.budget)],
            ['Box office', money(details.revenue)],
            ['Production', details.production_companies.map((c) => c.name).join(', ')],
          ]}
        />
      </div>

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
              onMark={(episode, seconds, on) => {
                const aired = details.last_episode_to_air
                const next = nextEpisode(seasons, episode, aired && { season: aired.season_number, episode: aired.episode_number })
                setEpisodeWatched(item, episode, on, { seconds, next })
              }}
            />
          </div>
        </section>
      )}

      <CastShelf cast={cast} to={`/${type}/${details.id}/cast`} />
      <Reviews type={type} id={details.id} />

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
          <div className="skeleton h-[50vh] rounded-surface" />
          <div className="skeleton h-8 w-1/2 rounded" />
          <div className="skeleton h-24 rounded" />
        </div>
      )}
    </>
  )
}
