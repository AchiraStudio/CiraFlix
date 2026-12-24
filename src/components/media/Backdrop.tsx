import type { ReactNode } from 'react'
import { BackButton } from '../../features/details/BackButton'
import { Art } from './Art'

/** A screen's opening: artwork to the window edges, content at the bottom, and Back unless the screen is a tab. */
export function Backdrop({ path, back = true, className = '', children }: { path: string | null | undefined; back?: boolean; className?: string; children: ReactNode }) {
  return (
    <header className={`bleed relative flex flex-col ${className}`}>
      {path && (
        <>
          <Art path={path} size="w1280" alt="" className="!absolute inset-0" />
          <div aria-hidden className="absolute inset-0 bg-linear-to-t from-bg via-bg/70 to-bg/10" />
        </>
      )}
      <div className="relative mb-auto">
        {back && <BackButton />}
      </div>
      <div className={`relative ${path ? 'pt-20' : 'pt-5'}`}>{children}</div>
    </header>
  )
}
