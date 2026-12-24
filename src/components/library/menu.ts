import { Bookmark, BookmarkMinus, Eye, EyeOff, FolderPlus, Heart, HeartOff, ThumbsDown } from 'lucide-react'
import { hasMark, setMark, toggleMark, type Saveable } from '../../library/actions'
import type { Card } from '../../metadata/normalize'
import { useToasts } from '../../stores/toast'
import type { MenuItem } from '../menu/registry'
import { useCollectionPicker } from './picker'

export const saveable = (card: Card): Saveable | null =>
  card.type === 'person'
    ? null
    : { type: card.type, id: card.id, title: card.title, poster: card.poster, backdrop: card.backdrop, year: card.year, rating: card.rating, genres: card.genres?.join(',') }

/** The library entries of a card's right-click menu. */
export function libraryItems(card: Card, recommended = false): MenuItem[] {
  const item = saveable(card)
  if (!item) return []
  const listed = hasMark('watchlist', item)
  const favorite = hasMark('favorite', item)
  const watched = hasMark('watched', item)
  return [
    { label: listed ? 'Remove from watchlist' : 'Add to watchlist', icon: listed ? BookmarkMinus : Bookmark, onSelect: () => toggleMark('watchlist', item) },
    { label: favorite ? 'Remove from favorites' : 'Add to favorites', icon: favorite ? HeartOff : Heart, onSelect: () => toggleMark('favorite', item) },
    { label: watched ? 'Mark as not watched' : 'Mark as watched', icon: watched ? EyeOff : Eye, onSelect: () => toggleMark('watched', item) },
    { label: 'Add to collection…', icon: FolderPlus, onSelect: () => useCollectionPicker.getState().open(item) },
    ...(recommended
      ? [
          {
            label: 'Not interested',
            icon: ThumbsDown,
            onSelect: () => {
              setMark('hidden', item, true)
              useToasts.getState().push('Hidden from your recommendations')
            },
          },
        ]
      : []),
  ]
}
