import type { Episode } from '../providers'

export interface SeasonCount {
  season_number: number
  episode_count: number
}

/** The regular seasons in order. Season 0 holds specials. */
const regular = (seasons: SeasonCount[]) =>
  seasons.filter((s) => s.season_number > 0 && s.episode_count > 0).sort((a, b) => a.season_number - b.season_number)

const after = (a: Episode, b: Episode) => a.season > b.season || (a.season === b.season && a.episode > b.episode)

/** `lastAired` keeps episodes that have not been broadcast yet out of reach. */
export function nextEpisode(seasons: SeasonCount[], current: Episode, lastAired?: Episode | null): Episode | null {
  const list = regular(seasons)
  const here = list.find((s) => s.season_number === current.season)
  const following = list.find((s) => s.season_number > current.season)
  const next =
    here && current.episode < here.episode_count
      ? { season: current.season, episode: current.episode + 1 }
      : following
        ? { season: following.season_number, episode: 1 }
        : null
  return next && lastAired && after(next, lastAired) ? null : next
}

export function previousEpisode(seasons: SeasonCount[], current: Episode): Episode | null {
  if (current.episode > 1) return { season: current.season, episode: current.episode - 1 }
  const before = regular(seasons).filter((s) => s.season_number < current.season).at(-1)
  return before ? { season: before.season_number, episode: before.episode_count } : null
}
