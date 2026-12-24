import { useState, type FormEvent } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Switch } from '../../components/ui/Switch'
import { account, type AccountStatus } from '../../platform'
import { useToasts } from '../../stores/toast'
import { Problem, useTask } from './shared'

export function SignOutDialog({ status, onClose }: { status: AccountStatus; onClose: () => void }) {
  const update = useAccount((s) => s.update)
  const failed = useAccount((s) => s.error !== null)
  const [erase, setErase] = useState(false)
  const [everywhere, setEverywhere] = useState(false)
  const { busy, problem, run } = useTask()

  const leave = async () => {
    const done = await run(async () => {
      await account.signOut(everywhere, erase)
      await update()
    })
    if (done) onClose()
  }

  return (
    <Dialog title="Sign out" onClose={onClose} narrow>
      <div className="flex flex-col gap-1 px-4 pb-4 text-[15px]">
        <div className="flex min-h-11 items-center justify-between gap-4">
          Remove the library from this device
          <Switch label="Remove the library from this device" checked={erase} onChange={setErase} />
        </div>
        <div className="flex min-h-11 items-center justify-between gap-4">
          Sign out on every device
          <Switch label="Sign out on every device" checked={everywhere} onChange={setEverywhere} />
        </div>
        {erase && (status.waiting > 0 || failed) && (
          <p className="text-sm text-danger">Some changes may not have reached your account. Removing them now could lose them.</p>
        )}
        <Problem text={problem} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" data-autofocus onClick={onClose}>
            Cancel
          </Button>
          <Button aria-disabled={busy} onClick={() => void leave()}>
            {busy ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

export function DeleteDialog({ onClose }: { onClose: () => void }) {
  const update = useAccount((s) => s.update)
  const push = useToasts((s) => s.push)
  const [typed, setTyped] = useState('')
  const { busy, problem, run } = useTask()
  const sure = typed.trim().toLowerCase() === 'delete'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!sure) return
    const done = await run(async () => {
      await account.delete()
      await update()
    })
    if (!done) return
    push('Account deleted')
    onClose()
  }

  return (
    <Dialog title="Delete your account?" onClose={onClose} narrow>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3 px-4 pb-4">
        <p className="text-[15px] text-ink-2">
          Your account and everything synced to it are removed for good. The library on this device stays. Type delete to confirm.
        </p>
        <input aria-label="Type delete to confirm" autoComplete="off" data-autofocus value={typed} onChange={(event) => setTyped(event.target.value)} />
        <Problem text={problem} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" aria-disabled={busy || !sure}>
            {busy ? 'Deleting…' : 'Delete account'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
