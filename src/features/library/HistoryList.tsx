import { History, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Art } from '../../components/media/Art'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { clearHistory, forgetProgress } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { isFinished, latestPerTitle, type Watched } from '../../playback/progress'

function summary(entry: Watched): string {
  const episode = entry.type === 'tv' ? `S${entry.season} · E${entry.episode}` : ''
  const state = isFinished(entry) ? 'Finished' : `${Math.max(1, Math.round((entry.duration - entry.position) / 60))} min left`
  const day = new Date(entry.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  return [episode, state, day].filter(Boolean).join(' · ')
}

/** What was played, newest first. */
export function HistoryList() {
  const entries = useLibrary((s) => s.entries)
  const [asking, setAsking] = useState(false)
  // An entry at 0 is only the episode waiting next.
  const played = latestPerTitle(Object.fromEntries(Object.entries(entries).filter(([, e]) => e.position > 0)))

  if (!played.length)
    return (
      <EmptyState icon={History} title="Nothing watched yet">
        Films and episodes you play show up here.
      </EmptyState>
    )

  return (
    <>
      <ul className="mt-4 max-w-3xl space-y-1">
        {played.map((entry) => (
          <li key={`${entry.type}:${entry.id}`} className="flex items-center gap-2 rounded-control hover:bg-sunken">
            <Link to={`/${entry.type}/${entry.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-control p-2">
              <div className="w-28 shrink-0 overflow-hidden rounded-lg sm:w-36">
                <Art path={entry.backdrop ?? entry.poster} size="w342" alt="" className="aspect-video" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-medium">{entry.title}</div>
                <div className="truncate text-[13px] text-ink-3">{summary(entry)}</div>
              </div>
            </Link>
            <button
              type="button"
              aria-label={`Remove ${entry.title} from history`}
              data-tip="Remove from history"
              onClick={() => forgetProgress(entry)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-3 hover:text-ink"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          Clear viewing history
        </Button>
      </div>
      {asking && (
        <ConfirmDialog title="Clear viewing history?" action="Clear history" onConfirm={clearHistory} onClose={() => setAsking(false)}>
          Watch progress, watched marks and recently viewed titles are removed from this device. Your watchlist, favorites and collections stay.
        </ConfirmDialog>
      )}
    </>
  )
}
