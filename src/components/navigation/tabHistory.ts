/**
 * History rules for the top-level tabs, so Android's back button goes
 * tab -> Home -> exit instead of replaying every tab the user touched.
 */
export type TabMove = 'none' | 'push' | 'replace' | 'back'

export function tabMove(current: string, next: string, cameFromHome: boolean): TabMove {
  if (current === next) return 'none'
  if (current === '/') return 'push'
  if (next === '/' && cameFromHome) return 'back'
  return 'replace'
}
