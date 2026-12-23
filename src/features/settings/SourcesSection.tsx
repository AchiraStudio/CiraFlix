import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { PROVIDER_IDS, PROVIDER_OPTIONS, PROVIDERS, type ProviderId } from '../../providers'
import { checkReachable, type Reachability } from '../../providers/reachable'
import { useSettings } from '../../settings/store'
import { SAMPLE } from '../player/request'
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
  const navigate = useNavigate()
  const [statuses, setStatuses] = useState<Statuses>(checking)

  const probe = useCallback(() => {
    for (const id of PROVIDER_IDS) {
      void checkReachable(PROVIDERS[id].origin).then((status) => setStatuses((all) => ({ ...all, [id]: status })))
    }
  }, [])

  useEffect(probe, [probe])

  const test = (id: ProviderId) => void navigate('/play', { state: { ...SAMPLE, source: id } })

  return (
    <SettingsSection title="Streaming source">
      <SettingsRow label="Default source" hint="Both show ads in pop-up windows when you click in the player.">
        <SegmentedControl label="Default source" value={source} onChange={(value) => update({ source: value })} options={PROVIDER_OPTIONS} />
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
