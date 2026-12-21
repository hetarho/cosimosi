import { useEffect } from 'react'

import type { Diary } from '@cosimosi/memory'
import { diaryViewSpend } from '@cosimosi/twinkle'
import { useInvalidateTwinkleBalance, useSpendQuote } from '@cosimosi/twinkle/react'
import { Button, DeleteIcon, IconButton, Tooltip } from '@cosimosi/ui'
import { useErrorToast } from '@cosimosi/errors/react'
import { useDiaryReadController } from '@cosimosi/universe/react/flows'

import { DiaryEntry } from '../../../features/read-diary-list/index.ts'
import { RecallDiaryStarsAction } from '../../../features/recall-diary-stars/index.ts'
import { SpendCostDisplay } from '../../../features/spend-cost-display/index.ts'
import { m } from '../../../shared/i18n/index.ts'
import { HighlightedBody } from './HighlightedBody.tsx'

// widgets/diary-reader ui: one opened entry and its paid body read (DIARY-29). Each entry owns its read
// controller, since the calendar's day modal shows several entries at once. While the read is in
// flight the entry reports itself busy, so its dialog cannot be dismissed and drop the paid body.
export function OpenedDiaryEntry({
  diary,
  query,
  dialogBusy,
  onBusyChange,
  onDelete,
  onSeeStars,
  onEarn,
}: {
  diary: Diary
  query: string
  // Whether any entry of the composing dialog is reading: the dialog's other controls wait for it.
  dialogBusy: boolean
  onBusyChange: (diaryId: string, busy: boolean) => void
  onDelete: () => void
  onSeeStars: () => void
  onEarn: () => void
}) {
  const { phase, body, busy, begin, proceed, cancel, retry } = useDiaryReadController({
    diaryId: diary.id,
    onError: useErrorToast(),
    invalidateBalance: useInvalidateTwinkleBalance(),
  })
  const pending = diaryViewSpend(diary.id)
  // The locked entry's price is the server quote; an entry already read asks for none.
  const quotedCost = useSpendQuote(body === null ? pending : null).data?.cost
  const readPrice = quotedCost === undefined ? null : Number(quotedCost)

  useEffect(() => {
    onBusyChange(diary.id, busy)
  }, [diary.id, busy, onBusyChange])
  useEffect(() => () => onBusyChange(diary.id, false), [diary.id, onBusyChange])

  const readGate =
    phase === 'quoting' ? (
      <SpendCostDisplay pending={pending} onProceed={proceed} onCancel={cancel} onEarn={onEarn} />
    ) : phase === 'reading' ? (
      <p className="text-sm text-text-muted">{m.diary_reader_reading()}</p>
    ) : phase === 'failed' ? (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">{m.diary_reader_read_error()}</p>
        <div className="flex justify-end gap-2">
          <Button color="neutral" size="sm" onClick={cancel}>
            {m.twinkle_cost_cancel()}
          </Button>
          {/* Only an ambiguous failure lands here, so the retry replays the same operation id and
              recovers a committed-but-lost read without a second debit. */}
          <Button color="primary" size="sm" onClick={retry}>
            {m.common_retry()}
          </Button>
        </div>
      </div>
    ) : undefined

  return (
    <div className="relative">
      <div className="absolute top-0 right-0">
        <Tooltip content={m.deletion_delete_entry_action()} align="end">
          <IconButton
            color="danger"
            size="sm"
            label={m.deletion_delete_entry_action()}
            icon={<DeleteIcon />}
            onClick={onDelete}
            disabled={diary.memories.length === 0 || dialogBusy}
          />
        </Tooltip>
      </div>
      {/* Held clear of the corner control, so a long first line never runs under it. */}
      <div className="pr-10">
        <DiaryEntry
          diary={diary}
          body={body}
          readPrice={readPrice}
          onRead={begin}
          readGate={readGate}
          renderBodyText={(text) => <HighlightedBody text={text} query={query} />}
          actions={
            // The action disables itself on a zero count; a busy dialog borrows that so the reader
            // cannot leave mid-read.
            <RecallDiaryStarsAction
              liveCount={dialogBusy ? 0 : diary.memories.length}
              onInitiate={onSeeStars}
            />
          }
        />
      </div>
    </div>
  )
}
