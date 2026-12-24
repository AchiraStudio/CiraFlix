/** What the account screens have in common. */
import { CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { counted } from '../../library/cards'
import type { AccountStatus } from '../../platform'

export const MIN_PASSWORD = 8

export const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const displayName = (status: AccountStatus) => status.name ?? status.email?.split('@')[0] ?? ''

/** One thing at a time, with what went wrong kept on screen. */
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const run = async (task: () => Promise<unknown>) => {
    if (busy) return false
    setBusy(true)
    setProblem('')
    try {
      await task()
      return true
    } catch (error) {
      setProblem(String(error))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, problem, setProblem, run }
}

export function Problem({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="w-full text-sm text-danger">
      {text}
    </p>
  ) : null
}

/** Their picture from Google or GitHub, or else their initial. */
export function Avatar({ status, className }: { status: AccountStatus; className: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const shape = `shrink-0 rounded-full ${className}`
  if (status.picture && failed !== status.picture)
    return (
      <img
        src={status.picture}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(status.picture)}
        className={`bg-sunken object-cover ${shape}`}
      />
    )
  return (
    <span aria-hidden className={`grid place-items-center bg-lead font-bold text-lead-ink ${shape}`}>
      {displayName(status).charAt(0).toUpperCase()}
    </span>
  )
}

/** Where syncing stands, in a line. */
export function SyncState({ status }: { status: AccountStatus }) {
  const syncing = useAccount((s) => s.syncing)
  const error = useAccount((s) => s.error)

  const Icon = syncing ? RefreshCw : error ? TriangleAlert : CircleCheck
  const text = syncing
    ? 'Syncing…'
    : [
        status.syncedAt ? `Last synced ${when(status.syncedAt)}.` : 'Not synced yet.',
        status.waiting ? `${counted(status.waiting, 'change')} waiting to be sent.` : '',
      ].join(' ')

  return (
    <div role="status" className="min-w-0 text-sm">
      <p className="flex items-center gap-2 text-ink-2">
        <Icon aria-hidden className={`size-4 shrink-0 ${error && !syncing ? 'text-danger' : 'text-lead-text'}`} />
        {text}
      </p>
      {!syncing && error && <p className="mt-1 text-danger">{error}</p>}
    </div>
  )
}

export function StoredDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="What an account stores" onClose={onClose} narrow>
      <div className="flex flex-col gap-3 px-4 pb-4 text-[15px] text-ink-2">
        <p>Your email address, and your password as a hash. Signing in with Google or GitHub also stores the name and picture they send.</p>
        <p>Your saved titles, marks, progress, history, collections, ratings, notes and playback preferences.</p>
        <p>For each signed-in device: the system it runs, when it was used, and the address it connected from.</p>
        <p>Other users cannot read any of it. It is not encrypted against whoever runs CiraFlix. Deleting your account removes it.</p>
        <Button variant="secondary" data-autofocus className="mt-1 self-end" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  )
}
