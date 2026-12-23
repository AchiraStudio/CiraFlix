import { useEffect, useRef, useState } from 'react'
import type { Media, Provider } from '../../providers'

/** The player takes the app's main color. */
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--lead').trim().replace('#', '')

/** One load of one source. Remount it to reload or change source. */
export function PlayerFrame({ provider, media, onExit }: { provider: Provider; media: Media; onExit: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [src] = useState(() => provider.embedUrl(media, accent()))
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const slow = setTimeout(
      () => setProblem('Nothing has played yet. Press play in the player, reload, or try the other source.'),
      provider.slowAfterMs,
    )
    const onMessage = (event: MessageEvent) => {
      // Any page can post messages: accept only this frame, on this source's origin.
      if (event.origin !== provider.origin || event.source !== frame.current?.contentWindow) return
      const message = provider.parseEvent(event.data)
      if (message?.type === 'exit') onExit()
      else if (message?.type === 'unplayable') {
        clearTimeout(slow)
        setProblem(message.reason)
      } else if (message?.type === 'progress' && message.position > 0) {
        clearTimeout(slow)
        setProblem(null)
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      clearTimeout(slow)
      window.removeEventListener('message', onMessage)
    }
  }, [provider, onExit])

  return (
    <>
      {problem && (
        <p role="alert" className="px-4 pb-2 text-sm text-danger">
          {problem}
        </p>
      )}
      {/* No `sandbox`: the players refuse to run inside one. The navigation guard
          and Tauri's origin check are what keep them away from the app. */}
      <iframe
        ref={frame}
        src={src}
        title={`${provider.name} player`}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        className="min-h-0 w-full flex-1 border-0 bg-black"
      />
    </>
  )
}
