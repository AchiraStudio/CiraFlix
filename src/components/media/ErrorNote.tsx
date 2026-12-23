import { useNavigate } from 'react-router'
import type { TmdbFailure } from '../../platform'
import { Button } from '../ui/Button'

export function ErrorNote({ error, onRetry }: { error: TmdbFailure; onRetry: () => void }) {
  const navigate = useNavigate()
  const needsToken = error.kind === 'no-token' || error.kind === 'rejected'
  return (
    <div role="alert" className="flex w-full flex-col items-start gap-3 py-4">
      <p className="text-[15px] text-danger">{error.message}</p>
      {needsToken ? (
        <Button variant="secondary" onClick={() => void navigate('/settings')}>
          Open Settings
        </Button>
      ) : (
        error.kind !== 'unavailable' &&
        error.kind !== 'not-found' && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )
      )}
    </div>
  )
}
