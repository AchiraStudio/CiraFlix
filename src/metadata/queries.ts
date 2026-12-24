import { QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { tmdb, type TmdbFailure } from '../platform'
import type { Details, EpisodeInfo, MediaType, Named, Page, Person, RawItem, Review } from './types'

export type Query = Record<string, string>

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60_000,
      gcTime: 60 * 60_000,
      // Requests go through the native side, so let it report being offline itself.
      networkMode: 'always',
      refetchOnWindowFocus: false,
      retry: (failures, error) => (error as unknown as TmdbFailure).retry && failures < 2,
    },
  },
})

const get = <T>(path: string, query: Query = {}) => tmdb.get<T>(path, query)

export const useList = <T = RawItem>(path: string, query: Query = {}, enabled = true) =>
  useQuery<Page<T>, TmdbFailure>({ queryKey: ['tmdb', path, query], queryFn: () => get(path, query), enabled })

/** TMDB stops serving pages past 500. */
const LAST_PAGE = 500

export const usePages = <T = RawItem>(path: string, query: Query = {}, enabled = true) =>
  useInfiniteQuery<Page<T>, TmdbFailure, Page<T>[], unknown[], number>({
    queryKey: ['tmdb', 'pages', path, query],
    queryFn: ({ pageParam }) => get(path, { ...query, page: String(pageParam) }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < Math.min(last.total_pages, LAST_PAGE) ? last.page + 1 : undefined),
    select: (data) => data.pages,
    enabled,
  })

export const useReviews = (type: MediaType, id: number, enabled = true) => usePages<Review>(`${type}/${id}/reviews`, {}, enabled)

/** A title with its credits, videos and related titles, in one request. */
export const detailsQuery = (type: MediaType, id: number) => ({
  queryKey: ['tmdb', type, id],
  queryFn: () =>
    get<Details>(`${type}/${id}`, {
      append_to_response: `${type === 'tv' ? 'aggregate_credits' : 'credits'},videos,recommendations,similar`,
    }),
})

export const useDetails = (type: MediaType, id: number, enabled = true) =>
  useQuery<Details, TmdbFailure>({ ...detailsQuery(type, id), enabled: enabled && id > 0 })

export const useSeason = (tvId: number, season: number, enabled = true) =>
  useQuery<{ episodes: EpisodeInfo[] }, TmdbFailure>({
    queryKey: ['tmdb', 'season', tvId, season],
    queryFn: () => get(`tv/${tvId}/season/${season}`),
    enabled,
  })

export const usePerson = (id: number) =>
  useQuery<Person, TmdbFailure>({
    queryKey: ['tmdb', 'person', id],
    queryFn: () => get(`person/${id}`, { append_to_response: 'combined_credits' }),
    enabled: id > 0,
  })

export const useGenres = (type: MediaType) =>
  useQuery<{ genres: Named[] }, TmdbFailure>({
    queryKey: ['tmdb', 'genres', type],
    queryFn: () => get(`genre/${type}/list`),
    staleTime: Infinity,
  })
