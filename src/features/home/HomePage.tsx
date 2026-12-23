import { ErrorNote } from '../../components/media/ErrorNote'
import { ListShelf } from '../../components/media/ListShelf'
import { BrandMark } from '../../components/ui/BrandMark'
import { today, toCards } from '../../metadata/normalize'
import { useList } from '../../metadata/queries'
import { hasTitleBar } from '../../platform'
import { ContinueShelf } from './ContinueShelf'
import { ForYou, WatchlistShelf } from './ForYou'
import { Hero } from './Hero'

const GENRES = [
  { id: '28', name: 'Action' },
  { id: '35', name: 'Comedy' },
  { id: '16', name: 'Animation' },
  { id: '878', name: 'Science fiction' },
  { id: '27', name: 'Horror' },
]

export function HomePage() {
  const trending = useList('trending/all/day')
  const featured = toCards(trending.data?.results)
    .filter((card) => card.type !== 'person' && card.backdrop && card.overview)
    .slice(0, 6)
  const now = today()

  return (
    <>
      {featured.length ? (
        <Hero cards={featured} />
      ) : (
        <>
          {!hasTitleBar && (
            <div className="mb-6 flex items-center gap-2.5">
              <BrandMark />
              <span className="text-xl font-bold tracking-tight">CiraFlix</span>
            </div>
          )}
          {trending.error ? (
            <ErrorNote error={trending.error} onRetry={() => void trending.refetch()} />
          ) : (
            <div className="skeleton bleed min-h-[min(72vh,40rem)]" />
          )}
        </>
      )}

      <ContinueShelf />
      <WatchlistShelf />

      {!trending.error && <ForYou />}

      {/* Without TMDB every row would repeat the same error. */}
      {!trending.error && (
        <>
          <ListShelf title="Trending movies" path="trending/movie/week" type="movie" />
          <ListShelf title="Trending series" path="trending/tv/week" type="tv" />
          <ListShelf title="In cinemas" path="movie/now_playing" type="movie" to="/discover?view=now_playing" />
          <ListShelf title="Popular movies" path="movie/popular" type="movie" to="/discover" />
          <ListShelf title="Popular series" path="tv/popular" type="tv" to="/discover?type=tv" />
          <ListShelf
            title="Recently released"
            path="discover/movie"
            query={{ sort_by: 'primary_release_date.desc', 'primary_release_date.lte': now, 'vote_count.gte': '40' }}
            type="movie"
          />
          <ListShelf
            title="Coming soon"
            path="movie/upcoming"
            type="movie"
            to="/discover?view=upcoming"
            filter={(card) => card.date > now}
          />
          <ListShelf title="Top rated movies" path="movie/top_rated" type="movie" to="/discover?view=top_rated" />
          <ListShelf title="Top rated series" path="tv/top_rated" type="tv" to="/discover?view=top_rated&type=tv" />
          <ListShelf title="Popular people" path="person/popular" type="person" to="/discover?view=people" />
          {GENRES.map((genre) => (
            <ListShelf
              key={genre.id}
              title={genre.name}
              path="discover/movie"
              query={{ with_genres: genre.id }}
              type="movie"
              to={`/discover?genres=${genre.id}`}
            />
          ))}
        </>
      )}
    </>
  )
}
