import { useSession } from '../../stores/session'
import { shouldPrompt } from './schedule'
import { useUpdates } from './store'

export function useUpdatePrompt(): boolean {
  const watching = useSession((s) => s.watching)
  return useUpdates((s) => shouldPrompt({ hasUpdate: s.update !== null, dismissed: s.dismissed, busy: s.busy, watching }))
}
