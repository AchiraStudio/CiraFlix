import { Bookmark, BookmarkCheck, CircleCheckBig, Eye, FolderPlus, Heart } from 'lucide-react'
import { useCollectionPicker } from '../../components/library/picker'
import { Button } from '../../components/ui/Button'
import { toggleMark, type Saveable } from '../../library/actions'
import { titleKey } from '../../library/state'
import { useLibrary } from '../../library/store'

export function LibraryActions({ item }: { item: Saveable }) {
  const key = titleKey(item)
  const listed = useLibrary((s) => key in s.marks.watchlist)
  const favorite = useLibrary((s) => key in s.marks.favorite)
  const watched = useLibrary((s) => key in s.marks.watched)
  const openPicker = useCollectionPicker((s) => s.open)

  return (
    <>
      <Button variant="secondary" aria-pressed={listed} onClick={() => toggleMark('watchlist', item)}>
        {listed ? <BookmarkCheck aria-hidden className="size-4 text-accent-text" /> : <Bookmark aria-hidden className="size-4" />}
        {listed ? 'In watchlist' : 'Watchlist'}
      </Button>
      <Button
        variant="secondary"
        aria-label="Favorite"
        aria-pressed={favorite}
        data-tip={favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={() => toggleMark('favorite', item)}
        className="!px-3.5"
      >
        <Heart aria-hidden className={`size-4 ${favorite ? 'fill-current text-accent-text' : ''}`} />
      </Button>
      <Button
        variant="secondary"
        aria-label="Watched"
        aria-pressed={watched}
        data-tip={watched ? 'Mark as not watched' : 'Mark as watched'}
        onClick={() => toggleMark('watched', item)}
        className="!px-3.5"
      >
        {watched ? <CircleCheckBig aria-hidden className="size-4 text-accent-text" /> : <Eye aria-hidden className="size-4" />}
      </Button>
      <Button variant="secondary" aria-label="Add to collection" data-tip="Add to collection" onClick={() => openPicker(item)} className="!px-3.5">
        <FolderPlus aria-hidden className="size-4" />
      </Button>
    </>
  )
}
