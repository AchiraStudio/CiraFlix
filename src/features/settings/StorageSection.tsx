import { useEffect, useState } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { eraseLibrary } from '../../library/actions'
import { counted } from '../../library/cards'
import { useLibrary } from '../../library/store'
import { queryClient } from '../../metadata/queries'
import { account, hasNativeShell, isAndroid, library } from '../../platform'
import { useToasts } from '../../stores/toast'
import { SettingsRow, SettingsSection } from './SettingsSection'

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

export function StorageSection() {
  const titles = useLibrary((s) => Object.keys(s.titles).length)
  const collections = useLibrary((s) => Object.keys(s.collections).length)
  const push = useToasts((s) => s.push)
  const syncing = useAccount((s) => s.status?.ready)
  const [bytes, setBytes] = useState<number | null>(null)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    library.size().then(setBytes, (error: unknown) => console.error('Could not measure the library', error))
  }, [titles, collections])

  const where = hasNativeShell && bytes ? ` ${size(bytes)} on this device.` : ''

  return (
    <SettingsSection title="Storage">
      <SettingsRow label="Library" hint={`${counted(titles, 'title')}, ${counted(collections, 'collection')}.${where}`}>
        <Button variant="secondary" disabled={!titles && !collections} onClick={() => setAsking(true)}>
          Erase
        </Button>
      </SettingsRow>
      {hasNativeShell && !isAndroid && (
        <SettingsRow label="Export" hint="Saves a copy of your library as a file in Downloads.">
          <Button
            variant="secondary"
            disabled={!titles && !collections}
            onClick={() =>
              account.exportLibrary().then(
                (path) => push(`Saved to ${path}`),
                (error: unknown) => push(`Could not export your library: ${String(error)}`, 'error'),
              )
            }
          >
            Export
          </Button>
        </SettingsRow>
      )}
      <SettingsRow label="Cached film data" hint="Lists and details from TMDB, held while the app is open.">
        <Button
          variant="secondary"
          onClick={() => {
            queryClient.removeQueries()
            push('Cached film data cleared')
          }}
        >
          Clear
        </Button>
      </SettingsRow>
      {asking && (
        <ConfirmDialog
          title="Erase the library?"
          action="Erase"
          onConfirm={() => {
            eraseLibrary()
            push('Library erased')
          }}
          onClose={() => setAsking(false)}
        >
          {`Your watchlist, favorites, collections, history and watch progress are deleted from this device${syncing ? ', your account and your other devices' : ''}. This cannot be undone.`}
        </ConfirmDialog>
      )}
    </SettingsSection>
  )
}
