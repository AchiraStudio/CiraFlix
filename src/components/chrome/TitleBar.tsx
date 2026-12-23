import { Copy, Minus, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { watchMaximized, windowControls } from '../../platform'
import { BrandMark } from '../ui/BrandMark'

const control = 'inline-flex h-full w-12 items-center justify-center text-ink-2 transition-colors'

/**
 * Sits on top of the page with no background of its own, so content runs right up
 * to the window edge. A soft fade keeps it legible over scrolled content.
 */
export function TitleBar({ dimmed }: { dimmed: boolean }) {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => watchMaximized(setMaximized), [])

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-(--titlebar) select-none" data-tauri-drag-region>
      {/* Off behind a dialog, where the fade would show as a bright band over the dimmed page. */}
      {!dimmed && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-16 bg-linear-to-b from-bg via-bg/70 to-transparent" />
      )}
      <div className="pointer-events-none flex items-center gap-2 pl-4">
        <BrandMark className="size-5" />
        <span className="text-sm font-semibold tracking-tight">CiraFlix</span>
      </div>
      <div className="flex-1" data-tauri-drag-region />
      <button type="button" aria-label="Minimize" onClick={windowControls.minimize} className={`${control} hover:bg-ink/10 hover:text-ink`}>
        <Minus aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        aria-label={maximized ? 'Restore' : 'Maximize'}
        onClick={windowControls.toggleMaximize}
        className={`${control} hover:bg-ink/10 hover:text-ink`}
      >
        {maximized ? <Copy aria-hidden className="size-3.5 -scale-x-100" /> : <Square aria-hidden className="size-3.5" />}
      </button>
      <button type="button" aria-label="Close" onClick={windowControls.close} className={`${control} hover:bg-[#c42b1c] hover:text-white`}>
        <X aria-hidden className="size-4" />
      </button>
    </header>
  )
}
