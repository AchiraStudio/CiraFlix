export type ImageSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280'

// A TV box has little memory to decode artwork into.
const SMALLER: Partial<Record<ImageSize, ImageSize>> = { w1280: 'w780', w500: 'w342', w342: 'w185' }

export const imageUrl = (path: string | null | undefined, size: ImageSize): string | undefined => {
  if (!path) return undefined
  const tv = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-tv')
  return `https://image.tmdb.org/t/p/${(tv && SMALLER[size]) || size}${path}`
}
