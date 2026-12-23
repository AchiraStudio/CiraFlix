import { Clapperboard, User, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { imageUrl, type ImageSize } from '../../metadata/images'

interface Props {
  path: string | null | undefined
  size: ImageSize
  alt: string
  icon?: LucideIcon
  className?: string
}

/** TMDB artwork that loads lazily, fades in and falls back to an icon when there is none. */
export function Art({ path, size, alt, icon: Icon = Clapperboard, className = '' }: Props) {
  const [state, setState] = useState<{ src?: string; status: 'loading' | 'ready' | 'failed' }>({ status: 'loading' })
  const src = imageUrl(path, size)
  const status = state.src === src ? state.status : 'loading'

  return (
    <div className={`relative overflow-hidden bg-sunken ${className}`}>
      {(!src || status === 'failed') && (
        <Icon aria-hidden className="absolute inset-0 m-auto size-1/4 text-ink-3" strokeWidth={1.25} />
      )}
      {src && status !== 'failed' && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setState({ src, status: 'ready' })}
          onError={() => setState({ src, status: 'failed' })}
          className={`size-full object-cover transition-opacity duration-300 ${status === 'ready' ? '' : 'opacity-0'}`}
        />
      )}
    </div>
  )
}

export const PersonIcon = User
