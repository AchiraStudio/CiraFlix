import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { tabMove } from './tabHistory'

export function useTabNavigation() {
  const location = useLocation()
  const navigate = useNavigate()

  return useCallback(
    (path: string) => {
      const cameFromHome = Boolean((location.state as { fromHome?: boolean } | null)?.fromHome)
      const move = tabMove(location.pathname, path, cameFromHome)
      if (move === 'back') navigate(-1)
      else if (move === 'push') navigate(path, { state: { fromHome: true } })
      else if (move === 'replace') navigate(path, { replace: true, state: { fromHome: cameFromHome } })
    },
    [location, navigate],
  )
}
