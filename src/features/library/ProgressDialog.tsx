import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Slider } from '../../components/ui/Slider'
import { correctProgress, forgetEntry } from '../../library/actions'
import { clock, type Watched } from '../../playback/progress'

/** For when a player reported the wrong place, or none. */
export function ProgressDialog({ entry, onClose }: { entry: Watched; onClose: () => void }) {
  const [position, setPosition] = useState(Math.round(entry.position))
  const save = (to: number) => {
    // Nothing watched is the same as never played.
    if (to <= 0) forgetEntry(entry)
    else correctProgress(entry, to)
    onClose()
  }
  const episode = entry.type === 'tv' ? ` S${entry.season} E${entry.episode}` : ''
  // Marked by hand with no known length, there is nothing to slide along.
  const measured = entry.duration >= 60

  return (
    <Dialog title={`Progress in ${entry.title}${episode}`} onClose={onClose} narrow>
      <div className="px-4 pb-4">
        {measured && (
          <>
            <p className="text-[15px] text-ink-2">
              Watched up to {clock(position)} of {clock(entry.duration)}.
            </p>
            <div className="mt-2 [&>div]:max-w-none">
              <Slider label="Watched up to" value={position} min={0} max={Math.round(entry.duration)} step={15} format={clock} onChange={setPosition} />
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => save(0)} className="mr-auto">
            Not watched
          </Button>
          <Button variant="secondary" data-autofocus onClick={() => save(entry.duration)}>
            Finished
          </Button>
          {measured && <Button onClick={() => save(position)}>Save</Button>}
        </div>
      </div>
    </Dialog>
  )
}
