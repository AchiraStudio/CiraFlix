export type ImageSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280'

export const imageUrl = (path: string | null | undefined, size: ImageSize): string | undefined =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined
