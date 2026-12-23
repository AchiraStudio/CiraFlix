import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Switch } from '../../components/ui/Switch'
import { PROVIDER_IDS, PROVIDER_OPTIONS, PROVIDERS, type ProviderId } from '../../providers'
import { checkReachable, type Reachability } from '../../providers/reachable'
import { useSettings } from '../../settings/store'
import { SAMPLE } from '../player/request'
import { usePlay } from '../player/usePlay'
import { SettingsRow, SettingsSection } from './SettingsSection'

type Statuses = Record<ProviderId, Reachability>

const checking = () => Object.fromEntries(PROVIDER_IDS.map((id) => [id, { state: 'checking' }])) as Statuses

function describe(status: Reachability): string {
  if (status.state === 'checking') return 'Checking the server…'
  if (status.state === 'reachable') return `Server answered in ${status.ms} ms.`
  return navigator.onLine ? 'Server not reachable. It may be down or blocked on your network.' : 'You are offline.'
}

export function SourcesSection() {
  const source = useSettings((s) => s.source)
  const update = useSettings((s) => s.update)
  const blockAds = useSettings((s) => s.blockAds)
  const play = usePlay()
  const [statuses, setStatuses] = useState<Statuses>(checking)

  const probe = useCallback(() => {
    for (const id of PROVIDER_IDS) {
      void checkReachable(PROVIDERS[id].origin).then((status) => setStatuses((all) => ({ ...all, [id]: status })))
    }
  }, [])

  useEffect(probe, [probe])

  const test = (id: ProviderId) => play({ ...SAMPLE, source: id })

  return (
    <SettingsSection title="Streaming source">
      <SettingsRow label="Default source" hint="Third-party players. Switch from the player if one lacks a title.">
        <SegmentedControl label="Default source" value={source} onChange={(value) => update({ source: value })} options={PROVIDER_OPTIONS} />
      </SettingsRow>
      <SettingsRow label="Block ads" hint="Stops the players' pop-ups and ad scripts. Turn off if a source stops working.">
        <Switch label="Block ads" checked={blockAds} onChange={(value) => update({ blockAds: value })} />
      </SettingsRow>
      {PROVIDER_IDS.map((id) => (
        <SettingsRow key={id} label={PROVIDERS[id].name} hint={`${describe(statuses[id])} ${PROVIDERS[id].summary}`}>
          <Button variant="secondary" aria-label={`Test ${PROVIDERS[id].name}`} onClick={() => test(id)}>
            Test
          </Button>
        </SettingsRow>
      ))}
      <SettingsRow label="Connection" hint={`Test plays ${SAMPLE.title} without changing your default.`}>
        <Button
          variant="secondary"
          onClick={() => {
            setStatuses(checking())
            probe()
          }}
        >
          Check again
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}
