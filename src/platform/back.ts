/**
 * Android's back button, while something is open over a screen. The listener
 * exists only for that long, so otherwise the system keeps its own back
 * behaviour and predictive animation.
 */
import { isTauri, type PluginListener } from '@tauri-apps/api/core'
import { onBackButtonPress } from '@tauri-apps/api/app'
import { useEffect, useRef } from 'react'

const open: (() => void)[] = []
let listener: Promise<PluginListener> | null = null

/** Back closes the most recently opened thing first. Returns how to withdraw. */
export function closeOnBack(close: () => void): () => void {
  if (!isTauri() || !/Android/i.test(navigator.userAgent)) return () => {}
  open.push(close)
  listener ??= onBackButtonPress(() => open.at(-1)?.())
  listener.catch((error: unknown) => console.warn('Could not take over the back button', error))
  return () => {
    const index = open.lastIndexOf(close)
    if (index >= 0) open.splice(index, 1)
    if (open.length || !listener) return
    void listener.then(
      (handle) => handle.unregister(),
      () => {},
    )
    listener = null
  }
}

export function useCloseOnBack(close: () => void, active = true): void {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  }, [close])
  useEffect(() => (active ? closeOnBack(() => latest.current()) : undefined), [active])
}
