import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import { Switch } from '../../components/ui/Switch'
import { languageName } from '../../metadata/normalize'
import { useProgress } from '../../playback/progress'
import { LANGUAGES, QUALITIES, type Language } from '../../settings/schema'
import { useSettings } from '../../settings/store'
import { useToasts } from '../../stores/toast'
import { SettingsRow, SettingsSection } from './SettingsSection'

const SWITCHES = [
  { key: 'resume', label: 'Resume where you stopped', hint: undefined },
  { key: 'autoNext', label: 'Play the next episode automatically', hint: undefined },
  { key: 'autoplay', label: 'Start playing on open', hint: 'VidRift only.' },
  { key: 'skipIntro', label: 'Skip intros automatically', hint: 'VidRift only. CineLite shows a Skip button.' },
] as const

const languages = (first: string) => [
  { value: '' as Language, label: first },
  ...LANGUAGES.map((code) => ({ value: code as Language, label: languageName(code) })),
]

export function PlaybackSection() {
  const settings = useSettings()
  const watched = useProgress((s) => Object.keys(s.entries).length)
  const clear = useProgress((s) => s.clear)
  const pushToast = useToasts((s) => s.push)

  return (
    <SettingsSection title="Playback">
      <SettingsRow label="Preferred quality" hint="Used when the source has it.">
        <Select
          label="Preferred quality"
          value={settings.quality}
          onChange={(quality) => settings.update({ quality })}
          options={QUALITIES.map((q) => ({ value: q, label: q === 'auto' ? 'Automatic' : q }))}
        />
      </SettingsRow>
      <SettingsRow label="Subtitles" hint="VidRift only. CineLite has its own subtitle menu.">
        <Select
          label="Subtitle language"
          value={settings.subtitleLanguage}
          onChange={(subtitleLanguage) => settings.update({ subtitleLanguage })}
          options={languages('Player default')}
        />
      </SettingsRow>
      <SettingsRow label="Audio language" hint="VidRift only, when the title has that track.">
        <Select
          label="Audio language"
          value={settings.audioLanguage}
          onChange={(audioLanguage) => settings.update({ audioLanguage })}
          options={languages('Player default')}
        />
      </SettingsRow>
      {SWITCHES.map(({ key, label, hint }) => (
        <SettingsRow key={key} label={label} hint={hint}>
          <Switch label={label} checked={settings[key]} onChange={(value) => settings.update({ [key]: value })} />
        </SettingsRow>
      ))}
      <SettingsRow label="Watch progress" hint={watched ? `Saved on this device for ${watched} films and episodes.` : 'Nothing saved yet.'}>
        <Button
          variant="secondary"
          disabled={!watched}
          onClick={() => {
            clear()
            pushToast('Watch progress cleared')
          }}
        >
          Clear
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}
