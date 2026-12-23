import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { hasNativeShell, tmdb } from '../../platform'
import { SettingsRow, SettingsSection } from './SettingsSection'

type Saved = 'loading' | 'yes' | 'no' | 'unknown'

export function TmdbSection() {
  const [saved, setSaved] = useState<Saved>('loading')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => {
    tmdb.hasToken().then(
      (has) => setSaved(has ? 'yes' : 'no'),
      (error: unknown) => {
        setSaved('unknown')
        setResult({ ok: false, text: String(error) })
      },
    )
  }, [])

  useEffect(() => {
    if (hasNativeShell) load()
  }, [load])

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true)
    setResult(null)
    try {
      await action()
      setResult({ ok: true, text: done })
      setToken('')
      load()
    } catch (error) {
      setResult({ ok: false, text: String(error) })
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!busy && token.trim()) void run(() => tmdb.saveToken(token), 'TMDB accepted the token. Saved.')
  }

  const hint = !hasNativeShell
    ? 'Available in the installed app.'
    : saved === 'yes'
      ? "Saved in this device's secure storage. It is never shown again."
      : 'Paste the API Read Access Token from your themoviedb.org account. Browsing and search will use it.'

  return (
    <SettingsSection title="Movie database">
      <SettingsRow label="TMDB token" hint={hint}>
        {saved === 'yes' && (
          <div className="flex gap-2">
            <Button variant="secondary" aria-disabled={busy} onClick={() => !busy && void run(tmdb.verify, 'The token works.')}>
              Check
            </Button>
            <Button variant="secondary" aria-disabled={busy} onClick={() => !busy && void run(tmdb.removeToken, 'Removed.')}>
              Remove
            </Button>
          </div>
        )}
        {hasNativeShell && (saved === 'no' || saved === 'unknown') && (
          <form onSubmit={save} className="flex w-full gap-2">
            <input
              type="password"
              aria-label="TMDB read access token"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-control border border-line bg-sunken px-3 select-text"
            />
            <Button type="submit" aria-disabled={busy || !token.trim()}>
              {busy ? 'Checking…' : 'Save'}
            </Button>
          </form>
        )}
        {result && (
          <p role={result.ok ? 'status' : 'alert'} className={`w-full text-sm ${result.ok ? 'text-ink-2' : 'text-danger'}`}>
            {result.text}
          </p>
        )}
      </SettingsRow>
    </SettingsSection>
  )
}
