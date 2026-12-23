export type Reachability = { state: 'checking' } | { state: 'reachable'; ms: number } | { state: 'unreachable' }

/**
 * Whether a source's server answers at all. The response is opaque, so this
 * cannot say that a given title will play, and the UI must not claim it.
 */
export async function checkReachable(origin: string): Promise<Reachability> {
  const started = performance.now()
  try {
    await fetch(`${origin}/`, {
      mode: 'no-cors',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
    return { state: 'reachable', ms: Math.round(performance.now() - started) }
  } catch {
    return { state: 'unreachable' }
  }
}
