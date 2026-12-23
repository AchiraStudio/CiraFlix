import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import type { Episode } from '../../providers'

const SECONDS = 10

/** For sources that have no "Up next" of their own. */
export function NextCountdown({ next, onPlay, onCancel }: { next: Episode; onPlay: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(SECONDS)

  useEffect(() => {
    const timer = setTimeout(() => (left > 1 ? setLeft(left - 1) : onPlay()), 1000)
    return () => clearTimeout(timer)
  }, [left, onPlay])

  return (
    <div role="alertdialog" aria-label="Next episode" className="glass absolute right-4 bottom-24 z-10 w-72 rounded-surface p-4 shadow-float">
      <p className="font-semibold">
        Season {next.season}, episode {next.episode}
      </p>
      <p className="text-sm text-ink-2">Starts in {left} seconds.</p>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={onPlay}>
          Play now
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
