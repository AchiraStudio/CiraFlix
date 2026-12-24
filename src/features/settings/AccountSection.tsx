import { Link } from 'react-router'
import { useAccount } from '../../account/store'
import { hasNativeShell, type AccountStatus } from '../../platform'
import { Avatar, displayName, SyncState } from '../account/shared'
import { SettingsRow, SettingsSection } from './SettingsSection'

const toProfile = (label: string) => (
  <Link
    to="/profile"
    className="inline-flex min-h-11 items-center rounded-control border border-line bg-sunken px-5 text-[15px] font-semibold transition hover:border-ink-3"
  >
    {label}
  </Link>
)

function SignedIn({ status }: { status: AccountStatus }) {
  return (
    <div className="flex flex-wrap items-center gap-4 py-4">
      <Avatar status={status} className="size-12 text-xl" />
      <div className="min-w-0 flex-1 basis-48">
        <div className="truncate font-medium">{displayName(status)}</div>
        {status.ready ? <SyncState status={status} /> : <p className="text-sm text-ink-3">Choose what happens to this device's library.</p>}
      </div>
      {toProfile(status.ready ? 'Open profile' : 'Finish setting up')}
    </div>
  )
}

/** The account at a glance. Signing in and managing it happen on the profile page. */
export function AccountSection() {
  const status = useAccount((s) => s.status)
  const error = useAccount((s) => s.error)

  return (
    <SettingsSection title="Account">
      {!hasNativeShell || !status ? (
        <SettingsRow label="Sync across devices" hint={!hasNativeShell ? 'Available in the installed app.' : (error ?? 'Checking…')}>
          {null}
        </SettingsRow>
      ) : status.email === null ? (
        <SettingsRow label="Sync across devices" hint="Optional. Sign in from your profile.">
          {toProfile('Sign in')}
        </SettingsRow>
      ) : (
        <SignedIn status={status} />
      )}
    </SettingsSection>
  )
}
