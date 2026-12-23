import { useQueries } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { CardShelf, ListShelf } from '../../components/media/ListShelf'
import { savedIn } from '../../library/cards'
import { knownTitles, profileOf, recommend, seedsFrom, topGenre, topPerson, type Source } from '../../library/recommend'
import { titleKey, type MediaType } from '../../library/state'
import { useLibrary } from '../../library/store'
import { toCards, type Card } from '../../metadata/normalize'
import { detailsQuery, useGenres, usePerson } from '../../metadata/queries'
import { useSettings } from '../../settings/store'
import { knownFor } from '../person/credits'

/** Fewer than this and a row says nothing. */
const MIN = 4
const ROW = 20

export function WatchlistShelf() {
  const titles = useLibrary((s) => s.titles)
  const watchlist = useLibrary((s) => s.marks.watchlist)
  const cards = savedIn(titles, watchlist)
    .slice(0, ROW)
    .map((saved) => saved.card)

  return (
    <div>
      <CardShelf title="Your watchlist" cards={cards} />
      {cards.length === ROW && (
        <Link to="/library" className="inline-block rounded-control px-1 py-2 text-sm font-medium text-lead-text">
          See your whole watchlist
        </Link>
      )}
    </div>
  )
}

const keyOfCard = (card: Card) => `${card.type}:${card.id}`

/** Rows built from the viewer's own activity. With none, there are none. */
export function ForYou() {
  const enabled = useSettings((s) => s.recommendations)
  const since = useSettings((s) => s.profileSince)
  const titles = useLibrary((s) => s.titles)
  const marks = useLibrary((s) => s.marks)
  const entries = useLibrary((s) => s.entries)
  const views = useLibrary((s) => s.views)
  const items = useLibrary((s) => s.items)
  const collections = useLibrary((s) => s.collections)
  // Fixed for this visit, so rows do not reorder themselves while being read.
  const [now] = useState(() => Date.now())

  const library = useMemo(() => ({ titles, marks, entries, views, items, collections }), [titles, marks, entries, views, items, collections])
  const seeds = useMemo(() => (enabled ? seedsFrom(library, now, since) : []), [library, enabled, now, since])
  const answers = useQueries({ queries: seeds.map((seed) => detailsQuery(seed.type, seed.id)) })
  const sources: Source[] = seeds.flatMap((seed, index) => {
    const details = answers[index]?.data
    return details ? [{ seed, details }] : []
  })

  const profile = profileOf(sources)
  const known = knownTitles(library)
  // A title is offered in one row only.
  const shown = new Set(known)
  const row = (from: Source[]) => {
    const cards = recommend(from, profile, shown).slice(0, ROW)
    if (cards.length < MIN) return []
    for (const card of cards) shown.add(keyOfCard(card))
    return cards
  }

  const next = row(sources)
  const because = sources
    .filter(({ seed }) => seed.reason === 'watched' || seed.reason === 'watching')
    .sort((a, b) => b.seed.at - a.seed.at)
    .slice(0, 2)
    .map((source) => ({ source, cards: row([source]) }))
  const favorites = row(sources.filter(({ seed }) => seed.reason === 'favorite'))

  const type: MediaType = sources.filter((s) => s.seed.type === 'tv').length > sources.length / 2 ? 'tv' : 'movie'
  const genres = useGenres(type).data?.genres ?? []
  const genreId = topGenre(profile, new Set(genres.map((g) => g.id)))
  const genre = genres.find((g) => g.id === genreId)
  const person = topPerson(profile)

  const viewed = enabled
    ? savedIn(titles, views)
        .map((saved) => saved.card)
        .filter((card) => !(keyOfCard(card) in marks.watched) && !(keyOfCard(card) in marks.hidden))
        .slice(0, ROW)
    : []

  if (!enabled) return null

  return (
    <>
      <CardShelf title="Your next watch" cards={next} recommended />
      {because.map(({ source, cards }) => (
        <CardShelf key={titleKey(source.seed)} title={`Because you watched ${titles[titleKey(source.seed)]?.title ?? ''}`} cards={cards} recommended />
      ))}
      <CardShelf title="Similar to your favorites" cards={favorites} recommended />
      {person && <PersonShelf id={person.id} name={person.name} exclude={shown} />}
      {genre && (
        <>
          <ListShelf
            title={`Popular in ${genre.name}`}
            path={`discover/${type}`}
            query={{ with_genres: String(genre.id), sort_by: 'popularity.desc', 'vote_count.gte': '200' }}
            type={type}
            filter={(card) => !known.has(keyOfCard(card))}
            recommended
          />
          <ListShelf
            title={`Hidden gems in ${genre.name}`}
            path={`discover/${type}`}
            // Well liked by those who found it, which is not many.
            query={{ with_genres: String(genre.id), sort_by: 'vote_average.desc', 'vote_count.gte': '150', 'vote_count.lte': '1500' }}
            type={type}
            filter={(card) => !known.has(keyOfCard(card))}
            recommended
          />
        </>
      )}
      <CardShelf title="Recently viewed" cards={viewed} />
    </>
  )
}

function PersonShelf({ id, name, exclude }: { id: number; name: string; exclude: Set<string> }) {
  const person = usePerson(id).data
  if (!person) return null
  const credits = person.combined_credits
  const cards = knownFor(toCards(person.known_for_department === 'Acting' ? credits?.cast : credits?.crew)).filter((card) => !exclude.has(keyOfCard(card)))
  return cards.length >= MIN ? <CardShelf title={`More from ${name}`} cards={cards} recommended /> : null
}
