import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { getAppInfo, type AppInfo } from '../../platform'
import { useUpdates } from '../updates/store'
import { formatVersion } from '../updates/version'
import { SettingsRow, SettingsSection } from './SettingsSection'

type State = { status: 'loading' } | { status: 'ready'; info: AppInfo | null } | { status: 'error'; message: string }

function UpdateRow() {
  const { check, checkError, update, checkNow } = useUpdates()

  const hint = {
    idle: 'Checked on launch and every 30 minutes of use.',
    checking: 'Looking for a newer release…',
    current: 'You have the latest version.',
    available: `Version ${formatVersion(update?.version ?? '')} is available.`,
    failed: `The last check failed: ${checkError}`,
  }[check]

  return (
    <SettingsRow label="Updates" hint={hint}>
      <Button variant="secondary" aria-disabled={check === 'checking'} onClick={() => void checkNow()}>
        Check for updates
      </Button>
    </SettingsRow>
  )
}

export function AboutSection() {
  const [state, setState] = useState<State>({ status: 'loading' })

  const load = useCallback(() => {
    getAppInfo().then(
      (info) => setState({ status: 'ready', info }),
      (error: unknown) => setState({ status: 'error', message: String(error) }),
    )
  }, [])

  useEffect(load, [load])

  const version =
    state.status === 'loading'
      ? 'Reading…'
      : state.status === 'error'
        ? 'Unavailable'
        : state.info
          ? `${formatVersion(state.info.version)} on ${state.info.os} (${state.info.arch})`
          : 'Browser preview'

  return (
    <SettingsSection title="About CiraFlix">
      <SettingsRow label="Version" hint={state.status === 'error' ? state.message : undefined}>
        <span className="text-sm text-ink-2 tabular-nums">{version}</span>
        {state.status === 'error' && (
          <Button variant="secondary" onClick={load}>
            Retry
          </Button>
        )}
      </SettingsRow>
      <UpdateRow />
      <SettingsRow label="Film and series data" hint="This product uses the TMDB API but is not endorsed or certified by TMDB.">
        <span className="text-sm font-semibold text-ink-2">themoviedb.org</span>
      </SettingsRow>
    </SettingsSection>
  )
}
