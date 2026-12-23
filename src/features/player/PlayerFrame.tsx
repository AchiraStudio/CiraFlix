import { useEffect, useRef, useState, type RefObject } from 'react'
import type { PlayerEvent, Provider } from '../../providers'
import { useSettings } from '../../settings/store'

interface Props {
  provider: Provider
  url: string
  frame: RefObject<HTMLIFrameElement | null>
  onLoad: () => void
  onEvent: (event: PlayerEvent) => void
}

/** One source in one iframe. A new `url` replaces the page without leaving full screen or adding history. */
export function PlayerFrame({ provider, url, frame, onLoad, onEvent }: Props) {
  const [initial] = useState(url)
  // Read once: the blocker decides when the frame's first page loads.
  const [name] = useState(() => (useSettings.getState().blockAds ? undefined : 'ciraflix-allow-ads'))
  const showing = useRef(url)
  const handler = useRef(onEvent)

  useEffect(() => {
    handler.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (showing.current === url) return
    showing.current = url
    frame.current?.contentWindow?.location.replace(url)
  }, [url, frame])

  useEffect(() => {
    const onMessage = (message: MessageEvent) => {
      // Any page can post messages: accept only this frame, on this source's origin.
      if (message.origin !== provider.origin || message.source !== frame.current?.contentWindow) return
      const event = provider.parseEvent(message.data)
      if (event) handler.current(event)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [provider, frame])

  return (
    // No `sandbox`: the players refuse to run inside one. The navigation guard
    // and Tauri's origin check are what keep them away from the app.
    <iframe
      ref={frame}
      src={initial}
      onLoad={onLoad}
      title={`${provider.name} player`}
      name={name}
      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
      className="min-h-0 w-full flex-1 border-0 bg-black"
    />
  )
}
