import { ArrowLeft, RotateCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { PROVIDER_OPTIONS, PROVIDERS } from '../../providers'
import { useSettings } from '../../settings/store'
import { useSession } from '../../stores/session'
import { PlayerFrame } from './PlayerFrame'
import type { PlayRequest } from './request'

function Player({ media, title, source: requested }: PlayRequest) {
  const navigate = useNavigate()
  // Changing source here is for this viewing only; the default lives in Settings.
  const [source, setSource] = useState(() => requested ?? useSettings.getState().source)
  const [attempt, setAttempt] = useState(0)
  const close = useCallback(() => void navigate(-1), [navigate])

  // Keeps the update prompt away until the viewer leaves.
  useEffect(() => {
    useSession.setState({ watching: true })
    return () => useSession.setState({ watching: false })
  }, [])

  return (
    <main className="relative flex h-full flex-col bg-bg pt-[calc(var(--safe-top)+var(--titlebar))] pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left)">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <Button variant="ghost" onClick={close}>
          <ArrowLeft aria-hidden className="size-4" />
          Back
        </Button>
        <h1 className="min-w-0 flex-1 basis-32 truncate font-semibold">{title}</h1>
        <SegmentedControl label="Source" value={source} onChange={setSource} options={PROVIDER_OPTIONS} />
        <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
          <RotateCw aria-hidden className="size-4" />
          Reload
        </Button>
      </div>
      <PlayerFrame key={`${source}:${attempt}`} provider={PROVIDERS[source]} media={media} onExit={close} />
    </main>
  )
}

export function PlayerPage() {
  const request = useLocation().state as PlayRequest | null
  if (!request?.media) return <Navigate to="/" replace />
  return <Player {...request} />
}
