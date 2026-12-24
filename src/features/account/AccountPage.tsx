/** The profile tab: who you are, what is yours, and where you are signed in. */
import { CloudDownload, CloudUpload, User, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../../account/store'
import { Backdrop } from '../../components/media/Backdrop'
import { CardShelf } from '../../components/media/ListShelf'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { cardOf, counted } from '../../library/cards'
import { useLibrary } from '../../library/store'
import { toCards, type Card } from '../../metadata/normalize'
import { useList } from '../../metadata/queries'
import { account, hasNativeShell, type AccountStatus } from '../../platform'
import { useToasts } from '../../stores/toast'
import { useContinueWatching } from '../home/ContinueShelf'
import { SettingsRow, SettingsSection } from '../settings/SettingsSection'
import { Devices } from './Devices'
import { SignInCard } from './SignIn'
import { DeleteDialog, SignOutDialog } from './dialogs'
import { Avatar, displayName, MIN_PASSWORD, Problem, StoredDialog, SyncState, useTask } from './shared'

const PROVIDERS: Record<string, string> = { google: 'Google', github: 'GitHub', email: 'email and password' }

/** The latest things saved or played, newest first. */
function useRecent(): Card[] {
  const titles = useLibrary((s) => s.titles)
  const marks = useLibrary((s) => s.marks)
  const entries = useLibrary((s) => s.entries)

  const latest = new Map<string, number>()
  const note = (key: string, at: number) => latest.set(key, Math.max(at, latest.get(key) ?? 0))
  for (const kind of ['watchlist', 'favorite', 'watched'] as const) Object.entries(marks[kind]).forEach(([key, at]) => note(key, at))
  Object.values(entries).forEach((entry) => note(`${entry.type}:${entry.id}`, entry.updatedAt))

  return [...latest]
    .sort((a, b) => b[1] - a[1])
    .flatMap(([key]) => (titles[key] && !(key in marks.hidden) ? [cardOf(titles[key])] : []))
    .slice(0, 18)
}

/** Artwork for the top of the page: theirs if they have any, otherwise what is popular today. */
function useArtwork(recent: Card[]) {
  const own = recent.find((card) => card.backdrop)?.backdrop
  const trending = useList('trending/all/day', {}, !own)
  return own ?? toCards(trending.data?.results).find((card) => card.type !== 'person' && card.backdrop)?.backdrop
}

/** `status` is absent for a guest. */
function Hero({ status, art, title, children }: { status?: AccountStatus; art: string | null | undefined; title: string; children: ReactNode }) {
  return (
    <Backdrop path={art} back={false} className="min-h-[min(34vh,20rem)]">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        {status ? (
          <Avatar status={status} className="size-24 text-4xl shadow-float sm:size-32 sm:text-5xl" />
        ) : (
          <span className="grid size-24 shrink-0 place-items-center rounded-full border border-line bg-raised text-ink-3 shadow-float sm:size-32">
            <User aria-hidden className="size-1/2" strokeWidth={1.5} />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl leading-tight font-bold tracking-tight break-words sm:text-5xl">{title}</h1>
          {status && <p className="mt-1 break-words text-ink-2">{status.email}</p>}
          {children}
        </div>
      </div>
    </Backdrop>
  )
}

function Tallies({ title }: { title: string }) {
  const marks = useLibrary((s) => s.marks)
  const collections = useLibrary((s) => Object.values(s.collections).filter((c) => !c.archived).length)
  const continuing = useContinueWatching().length
  const tallies = [
    ['Watchlist', Object.keys(marks.watchlist).length, '/library'],
    ['Favorites', Object.keys(marks.favorite).length, '/library?tab=favorites'],
    ['Continue watching', continuing, '/library?tab=continue'],
    ['Watched', Object.keys(marks.watched).length, '/library?tab=watched'],
    ['Collections', collections, '/library?tab=collections'],
  ] as const

  return (
    <section className="mt-6" aria-labelledby="tallies">
      <h2 id="tallies" className="text-xl font-semibold">
        {title}
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tallies.map(([label, count, to]) => (
          <li key={label} className="last:max-sm:col-span-2">
            <Link to={to} className="flex h-full flex-col rounded-surface border border-line bg-raised p-4 transition hover:border-ink-3">
              <span className="text-3xl font-bold tracking-tight">{count}</span>
              <span className="text-sm text-ink-3">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Security({ status }: { status: AccountStatus }) {
  const push = useToasts((s) => s.push)
  const [changing, setChanging] = useState(false)
  const [password, setPassword] = useState('')
  const [dialog, setDialog] = useState<'stored' | 'delete' | null>(null)
  const { busy, problem, setProblem, run } = useTask()
  const ways = status.providers.map((id) => PROVIDERS[id] ?? id).join(', ')

  const change = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < MIN_PASSWORD) return setProblem(`Use a password of at least ${MIN_PASSWORD} characters.`)
    if (!(await run(() => account.changePassword(password)))) return
    setPassword('')
    setChanging(false)
    push('Password saved')
  }

  return (
    <SettingsSection title="Security and privacy">
      <SettingsRow label="Password" hint={ways ? `You sign in with ${ways}.` : 'For signing in with your email address.'}>
        {!changing && (
          <Button variant="secondary" aria-expanded={false} onClick={() => setChanging(true)}>
            {status.providers.includes('email') ? 'Change' : 'Set one'}
          </Button>
        )}
        {changing && (
          <form noValidate onSubmit={(event) => void change(event)} className="flex w-full gap-2">
            <input
              type="password"
              aria-label="New password"
              placeholder="New password"
              autoComplete="new-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="min-w-0 flex-1"
            />
            <Button type="submit" aria-disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </form>
        )}
        <Problem text={problem} />
      </SettingsRow>
      <SettingsRow label="Your data">
        <Button variant="secondary" onClick={() => setDialog('stored')}>
          What is stored
        </Button>
      </SettingsRow>
      <SettingsRow label="Delete account" hint="Removes the account and its synced data.">
        <Button variant="secondary" className="!text-danger" onClick={() => setDialog('delete')}>
          Delete
        </Button>
      </SettingsRow>
      {dialog === 'stored' && <StoredDialog onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteDialog onClose={() => setDialog(null)} />}
    </SettingsSection>
  )
}

function Home({ status }: { status: AccountStatus }) {
  const sync = useAccount((s) => s.sync)
  const syncing = useAccount((s) => s.syncing)
  const recent = useRecent()
  const art = useArtwork(recent)
  const [leaving, setLeaving] = useState(false)

  return (
    <>
      <Hero status={status} art={art} title={displayName(status)}>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button aria-disabled={syncing} onClick={() => void sync()}>
            Sync now
          </Button>
          <Button variant="secondary" onClick={() => setLeaving(true)}>
            Sign out
          </Button>
        </div>
        <div className="mt-3">
          <SyncState status={status} />
        </div>
      </Hero>

      <Tallies title="On every device you sign in to" />
      <CardShelf title="Latest in your library" cards={recent} />

      <div className="grid items-start gap-x-8 lg:grid-cols-2">
        <Devices />
        <Security status={status} />
      </div>
      {leaving && <SignOutDialog status={status} onClose={() => setLeaving(false)} />}
    </>
  )
}

function Choice({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start rounded-surface border border-line bg-raised p-5">
      <Icon aria-hidden className="size-7 text-lead-text" strokeWidth={1.75} />
      <h2 className="mt-3 text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-4 flex-1 text-[15px] text-ink-2">{text}</p>
      {children}
    </div>
  )
}

/** Signed in, but this device already had a library of its own. */
function Join({ status }: { status: AccountStatus }) {
  const update = useAccount((s) => s.update)
  const titles = useLibrary((s) => Object.keys(s.titles).length)
  const collections = useLibrary((s) => Object.keys(s.collections).length)
  const recent = useRecent()
  const art = useArtwork(recent)
  const [asking, setAsking] = useState(false)
  const { busy, problem, run } = useTask()
  const join = (replace: boolean) => void run(async () => update(await account.start(replace)))
  const here = `${counted(titles, 'title')} and ${counted(collections, 'collection')}`

  return (
    <>
      <Hero status={status} art={art} title={`Welcome, ${displayName(status)}`}>
        <p className="mt-3 max-w-prose text-ink-2">This device already has a library. Choose what happens to it; nothing syncs until you do.</p>
      </Hero>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Choice icon={CloudUpload} title="Keep what is here" text={`Adds this device's ${here} to your account, alongside what is already there.`}>
          <Button aria-disabled={busy} onClick={() => join(false)}>
            Add to account
          </Button>
        </Choice>
        <Choice icon={CloudDownload} title="Start from your account" text={`Removes this device's ${here} and puts your account's library in their place.`}>
          <Button variant="secondary" aria-disabled={busy} onClick={() => setAsking(true)}>
            Replace this device
          </Button>
        </Choice>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          variant="ghost"
          aria-disabled={busy}
          onClick={() =>
            void run(async () => {
              await account.signOut(false, false)
              await update()
            })
          }
        >
          Sign out
        </Button>
        <Problem text={problem} />
      </div>
      {asking && (
        <ConfirmDialog title="Replace this device's library?" action="Replace" onConfirm={() => join(true)} onClose={() => setAsking(false)}>
          The library, history and notes on this device are removed and your account's take their place. This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  )
}

function Guest() {
  const recent = useRecent()
  const art = useArtwork(recent)

  return (
    <>
      <Hero art={art} title="Your profile">
        <p className="mt-1 text-ink-2">Signed out. Your library is kept on this device.</p>
      </Hero>
      <SignInCard />
      <Tallies title="On this device" />
      <CardShelf title="Latest in your library" cards={recent} />
    </>
  )
}

export function AccountPage() {
  const status = useAccount((s) => s.status)
  const error = useAccount((s) => s.error)

  // A browser preview has no accounts, and nor does a vault that cannot be read.
  if (!hasNativeShell || status?.email === null || (!status && error)) return <Guest />
  if (!status) return <div className="skeleton h-[40vh] rounded-surface" />
  return status.ready ? <Home status={status} /> : <Join status={status} />
}
