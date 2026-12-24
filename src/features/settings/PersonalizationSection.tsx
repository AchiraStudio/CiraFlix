import { useState } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Switch } from '../../components/ui/Switch'
import { clearHistory, showHiddenAgain } from '../../library/actions'
import { counted } from '../../library/cards'
import { useLibrary } from '../../library/store'
import { useSettings } from '../../settings/store'
import { useToasts } from '../../stores/toast'
import { SettingsRow, SettingsSection } from './SettingsSection'

export function PersonalizationSection() {
  const enabled = useSettings((s) => s.recommendations)
  const update = useSettings((s) => s.update)
  // An entry at 0 is only the episode waiting next.
  const played = useLibrary((s) => Object.values(s.entries).filter((e) => e.position > 0).length)
  const viewed = useLibrary((s) => Object.keys(s.views).length)
  const hidden = useLibrary((s) => Object.keys(s.marks.hidden).length)
  const push = useToasts((s) => s.push)
  const syncing = useAccount((s) => s.status?.ready)
  const [asking, setAsking] = useState(false)

  return (
    <SettingsSection title="Personalization">
      <SettingsRow label="Personal recommendations" hint="Worked out on this device from what you watch and save.">
        <Switch label="Personal recommendations" checked={enabled} onChange={(value) => update({ recommendations: value })} />
      </SettingsRow>
      <SettingsRow
        label="Viewing history"
        hint={played || viewed ? `${counted(played, 'film or episode', 'films and episodes')} played, ${counted(viewed, 'title')} viewed.` : 'Nothing saved yet.'}
      >
        <Button variant="secondary" disabled={!played && !viewed} onClick={() => setAsking(true)}>
          Clear
        </Button>
      </SettingsRow>
      <SettingsRow label="Not interested" hint={hidden ? `${counted(hidden, 'title')} kept out of recommendations.` : 'Nothing hidden.'}>
        <Button variant="secondary" disabled={!hidden} onClick={showHiddenAgain}>
          Show again
        </Button>
      </SettingsRow>
      <SettingsRow label="Recommendation profile" hint="Start learning your taste afresh. Your library is not touched.">
        <Button
          variant="secondary"
          onClick={() => {
            update({ profileSince: Date.now() })
            showHiddenAgain()
            push('Recommendations start fresh from now')
          }}
        >
          Reset
        </Button>
      </SettingsRow>
      {asking && (
        <ConfirmDialog
          title="Clear viewing history?"
          action="Clear history"
          onConfirm={() => {
            clearHistory()
            push('Viewing history cleared')
          }}
          onClose={() => setAsking(false)}
        >
          {`Watch progress, watched marks and recently viewed titles are removed from this device${syncing ? ', your account and your other devices' : ''}. Your watchlist, favorites and collections stay.`}
        </ConfirmDialog>
      )}
    </SettingsSection>
  )
}
