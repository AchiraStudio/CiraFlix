import { NotebookPen } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LongText } from '../../components/ui/LongText'
import { Select } from '../../components/ui/Select'
import { saveNote, type Saveable } from '../../library/actions'
import { titleKey, type NoteRow } from '../../library/state'
import { useLibrary } from '../../library/store'

const RATINGS = [{ value: '', label: 'Not rated' }, ...Array.from({ length: 10 }, (_, i) => ({ value: String(10 - i), label: `${10 - i}/10` }))]

function Editor({ item, note, onClose }: { item: Saveable; note?: NoteRow; onClose: () => void }) {
  const [body, setBody] = useState(note?.body ?? '')
  const [spoiler, setSpoiler] = useState(note?.spoiler ?? false)
  const save = (text: string) => {
    saveNote(item, { rating: note?.rating ?? null, body: text, spoiler })
    onClose()
  }

  return (
    <Dialog title={`Your note on ${item.title}`} onClose={onClose} narrow>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          save(body)
        }}
        className="px-4 pb-4"
      >
        <textarea data-autofocus aria-label="Note" rows={6} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} className="w-full" />
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
          <input type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} />
          Contains spoilers
        </label>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {note?.body && (
            <Button variant="ghost" onClick={() => save('')} className="mr-auto">
              Delete note
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Dialog>
  )
}

/** The viewer's own rating and note. Kept on this device and, when signed in, their account. */
export function Notes({ item }: { item: Saveable }) {
  const note = useLibrary((s) => s.notes[titleKey(item)])
  const [editing, setEditing] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const hidden = note?.spoiler && !revealed

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label="Your rating"
          value={note?.rating ? String(note.rating) : ''}
          onChange={(value) => saveNote(item, { rating: value ? Number(value) : null, body: note?.body ?? '', spoiler: note?.spoiler ?? false })}
          options={RATINGS}
        />
        <Button variant="secondary" onClick={() => setEditing(true)}>
          <NotebookPen aria-hidden className="size-4" />
          {note?.body ? 'Edit note' : 'Add a note'}
        </Button>
      </div>
      {note?.body &&
        (hidden ? (
          <button type="button" onClick={() => setRevealed(true)} className="mt-2 min-h-10 text-sm font-medium text-lead-text">
            Show your note (contains spoilers)
          </button>
        ) : (
          <LongText text={note.body} lines={4} className="mt-3 text-[15px] text-ink-2" />
        ))}
      {editing && <Editor item={item} note={note} onClose={() => setEditing(false)} />}
    </div>
  )
}
