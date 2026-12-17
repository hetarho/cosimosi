import { Button, Dialog } from '@cosimosi/ui'
import type { InnerSkyShowcaseRow } from '@cosimosi/universe/showcase'

import { T } from '../lib/showcase-copy.ts'

export type InnerSkyReadingStep = 'quote' | 'read'

/**
 * The inner sky's reading gate, faked: the quote first, the gist only after an explicit confirmation,
 * read-only — the RECALL-31 / RECALL-8 order `GistViewSheet` keeps, on the same `Dialog` and `Button`
 * primitives and the same layout. Nothing here calls `ViewSemantic` or quotes a price from the server:
 * the cost and the sentence are fixture text, and the copy says so.
 */
export function InnerSkyReading({
  row,
  step,
  open,
  onProceed,
  onClose,
}: {
  row: InnerSkyShowcaseRow | undefined
  step: InnerSkyReadingStep
  open: boolean
  onProceed: () => void
  onClose: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={row?.title}
      closeLabel={step === 'quote' ? T.innerSky.cancelLabel : T.innerSky.closeLabel}
    >
      {row === undefined ? null : step === 'quote' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-text">
              {T.innerSky.quoteBefore}
              <strong>{T.innerSky.quoteCount(row.twinkleCost)}</strong>
              {T.innerSky.quoteAfter}
            </p>
            <small className="text-xs text-text-subtle">{T.innerSky.quoteNote}</small>
          </div>
          <div className="flex justify-end gap-2">
            <Button color="neutral" size="sm" onClick={onClose}>
              {T.innerSky.cancel}
            </Button>
            <Button color="primary" size="sm" onClick={onProceed}>
              {T.innerSky.proceed}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <small className="text-xs text-text-subtle">{T.innerSky.readEyebrow}</small>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">{row.gistText}</p>
            <small className="text-xs text-text-subtle">{T.innerSky.readNote}</small>
          </div>
          <div className="flex justify-end">
            <Button color="primary" size="sm" onClick={onClose}>
              {T.innerSky.again}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
