import type { MediaType } from '../../metadata/types'

export const VIEWS = [
  { value: 'browse', label: 'Browse' },
  { value: 'trending', label: 'Trending' },
  { value: 'top_rated', label: 'Top rated' },
  { value: 'now_playing', label: 'Now playing' },
  { value: 'upcoming', label: 'Coming soon' },
  { value: 'people', label: 'People' },
] as const

export const SORTS = [
  { value: 'popular', label: 'Most popular' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Title A–Z' },
] as const

/** TMDB's two "new" lists mean something else for series. */
export const viewLabel = (view: (typeof VIEWS)[number], type: MediaType) =>
  type === 'tv' && view.value === 'now_playing' ? 'On the air' : type === 'tv' && view.value === 'upcoming' ? 'Airing today' : view.label

/** Newest first, back to the earliest films worth listing. */
export const YEARS = Array.from({ length: new Date().getFullYear() - 1919 }, (_, i) => String(new Date().getFullYear() - i))

export type View = (typeof VIEWS)[number]['value']
export type Sort = (typeof SORTS)[number]['value']

export interface Filters {
  view: View
  type: MediaType
  genres: string[]
  year: string
  rating: string
  language: string
  sort: Sort
}

const pick = <T extends string>(options: ReadonlyArray<{ value: T }>, value: string | null): T =>
  options.find((o) => o.value === value)?.value ?? options[0]!.value

/** Filters live in the address, so going back restores them. */
export function readFilters(params: URLSearchParams): Filters {
  const digits = (key: string) => (/^\d+$/.test(params.get(key) ?? '') ? params.get(key)! : '')
  return {
    view: pick(VIEWS, params.get('view')),
    type: params.get('type') === 'tv' ? 'tv' : 'movie',
    genres: (params.get('genres') ?? '').split(',').filter((g) => /^\d+$/.test(g)),
    year: digits('year'),
    rating: digits('rating'),
    language: /^[a-z]{2}$/.test(params.get('language') ?? '') ? params.get('language')! : '',
    sort: pick(SORTS, params.get('sort')),
  }
}

/** TMDB does the filtering and sorting, so results are right across every page. */
export function discoverQuery(filters: Filters, today: string): Record<string, string> {
  const movie = filters.type === 'movie'
  const date = movie ? 'primary_release_date' : 'first_air_date'
  const sortBy: Record<Sort, string> = {
    popular: 'popularity.desc',
    rating: 'vote_average.desc',
    newest: `${date}.desc`,
    title: movie ? 'title.asc' : 'name.asc',
  }
  // Without a floor, "highest rated" is a list of titles with one vote.
  const votes = filters.sort === 'rating' ? '300' : filters.rating ? '100' : filters.sort === 'popular' ? '' : '20'
  return {
    sort_by: sortBy[filters.sort],
    ...(filters.genres.length && { with_genres: filters.genres.join(',') }),
    ...(filters.year && { [movie ? 'primary_release_year' : 'first_air_date_year']: filters.year }),
    ...(filters.rating && { 'vote_average.gte': filters.rating }),
    ...(votes && { 'vote_count.gte': votes }),
    ...(filters.language && { with_original_language: filters.language }),
    ...(filters.sort === 'newest' && { [`${date}.lte`]: today }),
  }
}

/** The ready-made lists. Series name two of them differently. */
export function listPath(view: Exclude<View, 'browse'>, type: MediaType): string {
  if (view === 'people') return 'person/popular'
  if (view === 'trending') return `trending/${type}/week`
  if (view === 'top_rated') return `${type}/top_rated`
  if (view === 'now_playing') return type === 'movie' ? 'movie/now_playing' : 'tv/on_the_air'
  return type === 'movie' ? 'movie/upcoming' : 'tv/airing_today'
}
