/** The parts of TMDB's responses the app reads. */

export type MediaType = 'movie' | 'tv'
export type CardType = MediaType | 'person'

export interface RawItem {
  id: number
  media_type?: string
  title?: string
  name?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
  backdrop_path?: string | null
  profile_path?: string | null
  overview?: string
  vote_average?: number
  vote_count?: number
  popularity?: number
  genre_ids?: number[]
  known_for_department?: string
  character?: string
  job?: string
  department?: string
  episode_count?: number
}

export interface Page<T = RawItem> {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

export interface Named {
  id: number
  name: string
}

export interface CastMember extends Named {
  profile_path: string | null
  character?: string
  /** Series credits list one role per character played. */
  roles?: { character: string; episode_count: number }[]
}

export interface CrewMember extends Named {
  profile_path: string | null
  job?: string
  jobs?: { job: string }[]
  department?: string
}

export interface Video {
  id: string
  key: string
  site: string
  type: string
  name: string
  official: boolean
}

export interface SeasonSummary extends Named {
  season_number: number
  episode_count: number
  air_date: string | null
  poster_path: string | null
}

export interface EpisodeInfo {
  id: number
  season_number: number
  episode_number: number
  name: string
  overview: string
  still_path: string | null
  air_date: string | null
  runtime: number | null
  vote_average: number
}

export interface Details extends RawItem {
  original_title?: string
  original_name?: string
  tagline?: string
  status?: string
  runtime?: number | null
  episode_run_time?: number[]
  genres: Named[]
  /** US dollars; TMDB sends 0 when it does not know. Films only. */
  budget?: number
  revenue?: number
  production_countries?: { name: string }[]
  original_language?: string
  spoken_languages?: { english_name: string }[]
  production_companies: Named[]
  created_by?: Named[]
  seasons?: SeasonSummary[]
  number_of_seasons?: number
  last_episode_to_air?: { season_number: number; episode_number: number; runtime?: number | null } | null
  credits?: { cast: CastMember[]; crew: CrewMember[] }
  aggregate_credits?: { cast: CastMember[]; crew: CrewMember[] }
  videos?: { results: Video[] }
  recommendations?: Page
  similar?: Page
}

export interface Review {
  id: string
  author: string
  content: string
  created_at: string
  author_details?: { rating: number | null; avatar_path: string | null }
}

export interface Person {
  id: number
  name: string
  biography: string
  birthday: string | null
  deathday: string | null
  place_of_birth: string | null
  profile_path: string | null
  known_for_department: string
  also_known_as?: string[]
  combined_credits?: { cast: RawItem[]; crew: RawItem[] }
}
