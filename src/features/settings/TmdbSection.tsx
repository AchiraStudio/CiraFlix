import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { queryClient } from '../../metadata/queries'
import { hasNativeShell, tmdb } from '../../platform'
import { SettingsRow, SettingsSection } from './SettingsSection'

type Status = Awaited<ReturnType<typeof tmdb.status>>

export function TmdbSection() {
  const [status, setStatus] = useState<Status | null>(null)
  const [adding, setAdding] = useState(false)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => {
    tmdb.status().then(setStatus, (error: unknown) => setResult({ ok: false, text: String(error) }))
  }, [])

  useEffect(() => {
    if (hasNativeShell) load()
  }, [load])

  const run = async (action: () => Promise<void>, done: string, changesAccount = false) => {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      await action()
      setResult({ ok: true, text: done })
      setToken('')
      setAdding(false)
      load()
      // Lists that failed for want of a token should try again.
      if (changesAccount) void queryClient.resetQueries()
    } catch (error) {
      setResult({ ok: false, text: String(error) })
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (token.trim()) void run(() => tmdb.saveToken(token), 'TMDB accepted the token. Saved.', true)
  }

  const hint = !hasNativeShell
    ? 'Available in the installed app.'
    : !status
      ? 'Checking…'
      : status.ownToken
        ? 'Using your own token, kept in this device’s secure storage.'
        : status.builtIn
          ? 'Included with CiraFlix. Nothing to set up.'
          : 'This build has no token. Paste your API Read Access Token from themoviedb.org.'
  const needsField = status && !status.ownToken && (adding || !status.builtIn)

  return (
    <SettingsSection title="Movie database">
      <SettingsRow label="TMDB access" hint={hint}>
        {status && (
          <div className="flex flex-wrap gap-2">
            {(status.ownToken || status.builtIn) && (
              <Button variant="secondary" aria-disabled={busy} onClick={() => void run(tmdb.verify, 'TMDB is reachable and the token works.')}>
                Check
              </Button>
            )}
            {status.ownToken ? (
              <Button variant="secondary" aria-disabled={busy} onClick={() => void run(tmdb.removeToken, 'Removed.', true)}>
                Remove mine
              </Button>
            ) : (
              status.builtIn && (
                <Button variant="ghost" aria-expanded={adding} onClick={() => setAdding(!adding)}>
                  Use my own
                </Button>
              )
            )}
          </div>
        )}
        {needsField && (
          <form onSubmit={save} className="flex w-full gap-2">
            <input
              type="password"
              aria-label="TMDB read access token"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              className="flex-1"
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
