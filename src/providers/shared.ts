export type Fields = Record<string, unknown>

export const fields = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {})

export function progress(from: Fields) {
  const { currentTime, duration } = from
  if (typeof currentTime !== 'number' || typeof duration !== 'number') return null
  return { type: 'progress' as const, position: currentTime, duration }
}

export function withQuery(url: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString()
  return query ? `${url}?${query}` : url
}

export const isHexColor = (value: string | undefined): value is string => /^[0-9a-f]{6}$/i.test(value ?? '')
