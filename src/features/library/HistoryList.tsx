import { History, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Art } from '../../components/media/Art'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { clearHistory, forgetEntry, forgetProgress } from '../../library/actions'
import { useLibrary } from '../../library/store'
import { isFinished, latestPerTitle, type Watched } from '../../playback/progress'
import { ProgressDialog } from './ProgressDialog'

const dayOf = (at: number) => new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

function summary(entry: Watched, dated: boolean): string {
  const episode = entry.type === 'tv' ? `S${entry.season} · E${entry.episode}` : ''
  const state = isFinished(entry) ? 'Finished' : `${Math.max(1, Math.round((entry.duration - entry.position) / 60))} min left`
  const day = dated ? dayOf(entry.updatedAt) : new Date(entry.updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return [episode, state, day].filter(Boolean).join(' · ')
}

const icon = 'inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-3 hover:text-ink'

function Row({ entry, byTitle, onCorrect }: { entry: Watched; byTitle: boolean; onCorrect: () => void }) {
  const what = byTitle ? entry.title : `${entry.title}${entry.type === 'tv' ? ` S${entry.season} E${entry.episode}` : ''}`
  return (
    <li className="flex items-center rounded-control hover:bg-sunken">
      <Link to={`/${entry.type}/${entry.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-control p-2">
        <div className="w-24 shrink-0 overflow-hidden rounded-lg sm:w-36">
          <Art path={entry.backdrop ?? entry.poster} size="w342" alt="" className="aspect-video" />
        </div>
        <div className="min-w-0">
          <div className="truncate font-medium">{entry.title}</div>
          <div className="truncate text-[13px] text-ink-3">{summary(entry, byTitle)}</div>
        </div>
      </Link>
      <button type="button" aria-label={`Correct progress for ${what}`} data-tip="Correct progress" onClick={onCorrect} className={icon}>
        <SlidersHorizontal aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        aria-label={`Remove ${what} from history`}
        data-tip="Remove from history"
        onClick={() => (byTitle ? forgetProgress(entry) : forgetEntry(entry))}
        className={icon}
      >
        <Trash2 aria-hidden className="size-4" />
      </button>
    </li>
  )
}

/** What was played, newest first: one line per title, or every film and episode by day. */
export function HistoryList() {
  const entries = useLibrary((s) => s.entries)
  const [asking, setAsking] = useState(false)
  const [view, setView] = useState<'titles' | 'all'>('titles')
  const [correcting, setCorrecting] = useState<Watched | null>(null)
  // An entry at 0 is only the episode waiting next.
  const played = Object.values(entries).filter((e) => e.position > 0)

  if (!played.length)
    return (
      <EmptyState icon={History} title="Nothing watched yet">
        Films and episodes you play show up here.
      </EmptyState>
    )

  const byTitle = view === 'titles'
  const list = byTitle
    ? latestPerTitle(Object.fromEntries(Object.entries(entries).filter(([, e]) => e.position > 0)))
    : played.sort((a, b) => b.updatedAt - a.updatedAt)
  const days = new Map<string, Watched[]>()
  for (const entry of list) {
    const day = byTitle ? '' : dayOf(entry.updatedAt)
    days.set(day, [...(days.get(day) ?? []), entry])
  }

  return (
    <>
      <div className="mt-4">
        <SegmentedControl
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: 'titles', label: 'By title' },
            { value: 'all', label: 'Every episode' },
          ]}
        />
      </div>
      <div className="mt-2 max-w-3xl">
        {[...days].map(([day, rows]) => (
          <section key={day}>
            {day && <h2 className="mt-4 mb-1 text-lg font-semibold">{day}</h2>}
            <ul className="space-y-1">
              {rows.map((entry) => (
                <Row key={`${entry.type}:${entry.id}:${entry.season}:${entry.episode}`} entry={entry} byTitle={byTitle} onCorrect={() => setCorrecting(entry)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-5">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          Clear viewing history
        </Button>
      </div>
      {correcting && <ProgressDialog entry={correcting} onClose={() => setCorrecting(null)} />}
      {asking && (
        <ConfirmDialog title="Clear viewing history?" action="Clear history" onConfirm={clearHistory} onClose={() => setAsking(false)}>
          Watch progress, watched marks and recently viewed titles are removed. Your watchlist, favorites, collections, ratings and notes stay.
        </ConfirmDialog>
      )}
    </>
  )
}
