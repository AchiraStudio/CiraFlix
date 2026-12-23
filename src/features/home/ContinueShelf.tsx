import { Info, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Art } from '../../components/media/Art'
import { Shelf, ShelfItem } from '../../components/media/Shelf'
import { menuRef } from '../../components/menu/registry'
import { forgetProgress } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { continueWatching, type Watched } from '../../playback/progress'
import type { PlayRequest } from '../player/request'
import { usePlay } from '../player/usePlay'

const requestOf = (entry: Watched): PlayRequest => ({
  media:
    entry.type === 'movie'
      ? { kind: 'movie', tmdbId: entry.id }
      : { kind: 'tv', tmdbId: entry.id, season: entry.season!, episode: entry.episode! },
  title: entry.title,
  poster: entry.poster,
  backdrop: entry.backdrop,
})

function label(entry: Watched): string {
  const episode = entry.type === 'tv' ? `S${entry.season} · E${entry.episode}` : ''
  if (!entry.position) return `${episode} · Up next`
  const left = Math.max(1, Math.round((entry.duration - entry.position) / 60))
  return [episode, `${left} min left`].filter(Boolean).join(' · ')
}

function ContinueCard({ entry }: { entry: Watched }) {
  const play = usePlay()
  const navigate = useNavigate()

  return (
          <button
            type="button"
            onClick={() => play(requestOf(entry))}
            ref={menuRef(() => [
              { label: 'Resume', icon: Play, onSelect: () => play(requestOf(entry)) },
              { label: 'Start over', icon: RotateCcw, onSelect: () => play({ ...requestOf(entry), startOver: true }) },
              { label: 'Open details', icon: Info, onSelect: () => void navigate(`/${entry.type}/${entry.id}`) },
              { label: 'Remove from Continue Watching', icon: Trash2, onSelect: () => forgetProgress(entry) },
            ])}
            className="group block w-full rounded-control text-left"
          >
            <div className="relative overflow-hidden rounded-control">
              <Art path={entry.backdrop ?? entry.poster} size="w500" alt="" className="aspect-video transition-transform duration-300 group-hover:scale-105" />
              <span className="absolute inset-0 m-auto flex size-12 items-center justify-center rounded-full bg-black/55 text-white">
                <Play aria-hidden className="size-5 fill-current" />
              </span>
              {entry.duration > 0 && (
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                  <span className="block h-full bg-accent" style={{ width: `${(100 * entry.position) / entry.duration}%` }} />
                </span>
              )}
            </div>
            <div className="mt-2 truncate text-[15px] font-medium">{entry.title}</div>
            <div className="truncate text-[13px] text-ink-3">{label(entry)}</div>
          </button>
  )
}

/** Unfinished titles, most recently played first. */
export function useContinueWatching(): Watched[] {
  const entries = useLibrary((s) => s.entries)
  const watched = useLibrary((s) => s.marks.watched)
  return continueWatching(entries, watched)
}

export function ContinueGrid({ list }: { list: Watched[] }) {
  return (
    <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-4 gap-y-5">
      {list.map((entry) => (
        <ContinueCard key={`${entry.type}:${entry.id}`} entry={entry} />
      ))}
    </div>
  )
}

export function ContinueShelf() {
  const list = useContinueWatching()
  if (!list.length) return null

  return (
    <Shelf title="Continue watching">
      {list.map((entry) => (
        <ShelfItem key={`${entry.type}:${entry.id}`} wide>
          <ContinueCard entry={entry} />
        </ShelfItem>
      ))}
    </Shelf>
  )
}
