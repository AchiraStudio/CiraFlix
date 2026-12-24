import { CircleHelp, Monitor, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { account, type Device } from '../../platform'
import { useToasts } from '../../stores/toast'
import { SettingsSection } from '../settings/SettingsSection'
import { Problem, useTask, when } from './shared'

const systemOf = (agent: string | null) => agent?.match(/^CiraFlix \((\w+)\)$/)?.[1] ?? 'Unknown device'
const ICONS: Record<string, typeof Monitor> = { Windows: Monitor, Android: Smartphone }

export function Devices() {
  const sync = useAccount((s) => s.sync)
  const push = useToasts((s) => s.push)
  const [devices, setDevices] = useState<Device[] | null>(null)
  const { busy, problem, setProblem, run } = useTask()
  const load = useCallback(() => account.sessions().then(setDevices), [])

  useEffect(() => {
    load().catch((error: unknown) => {
      setProblem(String(error))
      // If the session has ended, a sync notices and says so.
      void sync()
    })
  }, [load, setProblem, sync])

  const signOut = (task: () => Promise<void>, done: string) =>
    void run(async () => {
      await task()
      push(done)
      await load()
    })

  return (
    <SettingsSection title="Signed-in devices">
      {!devices && !problem && <p className="py-4 text-sm text-ink-3">Looking for your devices…</p>}
      {devices?.map((device) => {
        const system = systemOf(device.agent)
        const Icon = ICONS[system] ?? CircleHelp
        return (
          <div key={device.id} className="flex items-center gap-4 py-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-control bg-sunken text-ink-2">
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{system}</div>
              <p className="text-sm text-ink-3">{device.current ? 'This device' : `Last active ${when(device.active)}`}</p>
            </div>
            {!device.current && (
              <Button
                variant="secondary"
                aria-label={`Sign out ${system}, last active ${when(device.active)}`}
                aria-disabled={busy}
                onClick={() => signOut(() => account.endSession(device.id), 'Device signed out')}
              >
                Sign out
              </Button>
            )}
          </div>
        )
      })}
      {devices && devices.length > 2 && (
        <div className="py-4">
          <Button variant="secondary" aria-disabled={busy} onClick={() => signOut(account.signOutOthers, 'Other devices signed out')}>
            Sign out all others
          </Button>
        </div>
      )}
      {problem && (
        <div className="py-4">
          <Problem text={problem} />
        </div>
      )}
    </SettingsSection>
  )
}
