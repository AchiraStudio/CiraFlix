import { keyOf, resumeAt, type Entries } from '../../playback/progress'
import { PROVIDERS, type LoadOptions, type Media, type ProviderId } from '../../providers'
import type { Settings } from '../../settings/schema'

/** One page load of a player. */
export interface Load {
  /** Changes when the iframe itself must be replaced: another source, or a reload. */
  frame: string
  source: ProviderId
  url: string
  options: LoadOptions
}

export function createLoad(
  media: Media,
  source: ProviderId,
  attempt: number,
  { settings, entries, accent, startOver }: { settings: Settings; entries: Entries; accent: string; startOver: boolean },
): Load {
  const watchedBefore = keyOf(media) in entries
  const resume = resumeAt(entries, media)
  const options: LoadOptions = {
    accent,
    // With resume off, or when starting over, tell the player to forget its own spot too.
    resumeAt: startOver || !settings.resume ? 0 : resume || (watchedBefore ? 0 : null),
    quality: settings.quality,
    subtitle: settings.subtitleLanguage,
    autoplay: settings.autoplay,
    autoNext: settings.autoNext,
    skipIntro: settings.skipIntro,
  }
  return { frame: `${source}:${attempt}`, source, url: PROVIDERS[source].embedUrl(media, options), options }
}
