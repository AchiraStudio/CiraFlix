import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Slider } from '../../components/ui/Slider'
import { Switch } from '../../components/ui/Switch'
import { useSettings } from '../../settings/store'
import { useToasts } from '../../stores/toast'
import { AboutSection } from './AboutSection'
import { AccountSection } from './AccountSection'
import { PersonalizationSection } from './PersonalizationSection'
import { PlaybackSection } from './PlaybackSection'
import { SettingsRow, SettingsSection } from './SettingsSection'
import { SourcesSection } from './SourcesSection'
import { StorageSection } from './StorageSection'
import { TmdbSection } from './TmdbSection'

export function SettingsPage() {
  const settings = useSettings()
  const pushToast = useToasts((s) => s.push)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" />

      <AccountSection />
      <SourcesSection />
      <PlaybackSection />
      <PersonalizationSection />
      <TmdbSection />

      <SettingsSection title="Appearance">
        <SettingsRow label="Theme" hint="System follows your device.">
          <SegmentedControl
            label="Theme"
            value={settings.theme}
            onChange={(theme) => settings.update({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Accent" hint="The color of main buttons. The other marks what is selected.">
          <SegmentedControl
            label="Accent"
            value={settings.lead}
            onChange={(lead) => settings.update({ lead })}
            options={[
              { value: 'sky', label: 'Light blue' },
              { value: 'tangerine', label: 'Orange' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Glass effect" hint="Set to 0 for solid panels, which is easier on older phones.">
          <Slider
            label="Glass effect"
            value={settings.glass}
            min={0}
            max={100}
            step={5}
            format={(value) => `${value}%`}
            onChange={(glass) => settings.update({ glass })}
          />
        </SettingsRow>
        <SettingsRow label="Animation" hint="System follows your device's reduce-motion setting.">
          <SegmentedControl
            label="Animation"
            value={settings.motion}
            onChange={(motion) => settings.update({ motion })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'full', label: 'Full' },
              { value: 'reduced', label: 'Reduced' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="TV mode" hint="For a remote control: larger layout, no glass or animation. Automatic turns it on for TV boxes.">
          <SegmentedControl
            label="TV mode"
            value={settings.tvMode}
            onChange={(tvMode) => settings.update({ tvMode })}
            options={[
              { value: 'auto', label: 'Automatic' },
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Keep navigation visible" hint="Otherwise it hides after 5 seconds.">
          <Switch label="Keep navigation visible" checked={settings.pinNav} onChange={(pinNav) => settings.update({ pinNav })} />
        </SettingsRow>
        <SettingsRow label="Restore defaults">
          <Button
            variant="secondary"
            onClick={() => {
              settings.resetAppearance()
              pushToast('Appearance restored to defaults')
            }}
          >
            Reset appearance
          </Button>
        </SettingsRow>
      </SettingsSection>

      <StorageSection />
      <AboutSection />
    </div>
  )
}
