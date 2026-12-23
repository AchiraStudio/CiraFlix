import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import type { Card } from '../../metadata/normalize'
import { useLibrary } from '../../library/store'
import { requestFor, type PlayRequest } from './request'

export function usePlay() {
  const navigate = useNavigate()
  return useCallback((request: PlayRequest) => void navigate('/play', { state: request }), [navigate])
}

export function usePlayCard() {
  const play = usePlay()
  return useCallback(
    (card: Card) => {
      if (card.type !== 'person') play(requestFor({ ...card, type: card.type }, useLibrary.getState().entries))
    },
    [play],
  )
}
