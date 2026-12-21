import type { ReactNode } from 'react'

import { moodColor, type Mood } from '@cosimosi/emotion'
import type { Diary, DiarySplitMember } from '@cosimosi/memory'
import { Badge, Button } from '@cosimosi/ui'

import { m, moodLabel } from '../../../shared/i18n/index.ts'

export interface DiaryEntryProps {
  diary: Diary
  /** The original body once it has been read this reader visit, else null: the body stays folded
   *  until a paid read reveals it (DIARY-29). */
  body: string | null
  /** The server-quoted price of the read, or null until the quote settles. */
  readPrice: number | null
  /** Begins the read: the composing widget shows the cost display in `readGate`. */
  onRead: () => void
  /** What stands where the read action would, while a read is under way (the cost display, the
   *  in-flight line, the failure and its retry). Absent while the entry is locked. */
  readGate?: ReactNode
  /** Renders a stretch of the diary's own body — the seam the search feature marks its hits
   *  through. This component never sees the keyword, so no query can reach a memory's text ([D10]). */
  renderBodyText?: (text: string) => ReactNode
  /** The composing widget's controls for this entry. */
  actions?: ReactNode
}

// features/read-diary-list ui ([D4][I2][D3]): one opened diary — the immutable body verbatim once it
// has been read, the 2–5 episodic memories it split into as mood-coloured chips, and a slot the
// composing widget fills. It is the single body BOTH surfaces that open an entry compose: the
// per-diary modal and the calendar's day modal. Until the body is read, the body area holds the read
// action with its price: the only priced surface of the slice (DIARY-11). It never spends itself.
export function DiaryEntry({
  diary,
  body,
  readPrice,
  onRead,
  readGate,
  renderBodyText,
  actions,
}: DiaryEntryProps) {
  return (
    <article className="flex flex-col gap-4">
      {body !== null ? (
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">
          {renderBodyText ? renderBodyText(body) : body}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-muted">{m.diary_reader_body_locked()}</p>
          {readGate ?? (
            <div className="flex items-center gap-2">
              <Button color="primary" size="sm" onClick={onRead}>
                {m.diary_reader_read_action()}
              </Button>
              {/* The Twinkle marker: the quoted price, or the currency's name until it settles. */}
              <Badge>
                {readPrice === null
                  ? m.twinkle_balance_general_label()
                  : m.diary_reader_read_price({ cost: readPrice })}
              </Badge>
            </div>
          )}
        </div>
      )}
      {diary.memories.length > 0 ? (
        <DiaryChips members={diary.memories} />
      ) : (
        <p className="text-sm text-text-muted">{m.diary_reader_all_let_go()}</p>
      )}
      {actions}
    </article>
  )
}

function DiaryChips({ members }: { members: readonly DiarySplitMember[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {members.map((member) => (
        <li key={member.episodicMemoryId}>
          <Badge>
            <span
              aria-hidden
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: moodColor(member.mood as Mood) }}
            />
            <span className="text-text" title={moodLabel(member.mood)}>
              {member.name}
            </span>
          </Badge>
        </li>
      ))}
    </ul>
  )
}
