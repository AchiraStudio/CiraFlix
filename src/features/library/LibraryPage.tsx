import { Bookmark, Eye, Heart, Play, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Chip } from '../../components/ui/Chip'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { savedIn } from '../../library/cards'
import type { MarkKind } from '../../library/state'
import { useLibrary } from '../../library/store'
import { ContinueGrid, useContinueWatching } from '../home/ContinueShelf'
import { Collections } from './Collections'
import { HistoryList } from './HistoryList'
import { SavedGrid } from './SavedGrid'

const TABS = [
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'continue', label: 'Continue watching' },
  { id: 'watched', label: 'Watched' },
  { id: 'history', label: 'History' },
  { id: 'collections', label: 'Collections' },
] as const

type Tab = (typeof TABS)[number]['id']

function Marked({ kind, icon, title, hint }: { kind: MarkKind; icon: LucideIcon; title: string; hint: string }) {
  const titles = useLibrary((s) => s.titles)
  const marks = useLibrary((s) => s.marks[kind])
  const list = savedIn(titles, marks)
  if (list.length) return <SavedGrid key={kind} list={list} />
  return (
    <EmptyState icon={icon} title={title}>
      {hint}
    </EmptyState>
  )
}

function Continue() {
  const list = useContinueWatching()
  if (list.length) return <ContinueGrid list={list} />
  return (
    <EmptyState icon={Play} title="Nothing to continue">
      Stop something part way and it waits here.
    </EmptyState>
  )
}

export function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'watchlist'
  const ready = useLibrary((s) => s.ready)
  const failed = useLibrary((s) => s.failed)

  return (
    <>
      <PageHeader title="Library" />
      <div className="mt-4 flex flex-wrap gap-2">
        {TABS.map(({ id, label }) => (
          <Chip key={id} pressed={tab === id} onClick={() => setParams(id === 'watchlist' ? {} : { tab: id }, { replace: true })}>
            {label}
          </Chip>
        ))}
      </div>

      {!ready ? (
        <div className="skeleton mt-5 h-64 rounded-surface" />
      ) : failed ? (
        // Saying "empty" here would read as if everything had been lost.
        <EmptyState icon={TriangleAlert} title="Your library could not be opened">
          Nothing was deleted. Close CiraFlix and open it again. Changes made now are not saved.
        </EmptyState>
      ) : tab === 'watchlist' ? (
        <Marked kind="watchlist" icon={Bookmark} title="Your watchlist is empty" hint="Use the bookmark on any film or series to keep it for later." />
      ) : tab === 'favorites' ? (
        <Marked kind="favorite" icon={Heart} title="No favorites yet" hint="Favorites are yours to keep, and they shape your recommendations." />
      ) : tab === 'watched' ? (
        <Marked kind="watched" icon={Eye} title="Nothing marked watched" hint="Finished films and series land here. You can also mark them yourself." />
      ) : tab === 'continue' ? (
        <Continue />
      ) : tab === 'history' ? (
        <HistoryList />
      ) : (
        <Collections open={params.get('c')} />
      )}
    </>
  )
}
