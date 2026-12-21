import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { moodColor, type Mood } from '@cosimosi/emotion'
import type { Diary, DiarySplitMember } from '@cosimosi/memory'
import { Badge, Button, tokens } from '@cosimosi/ui'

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

// features/read-diary-list ui (RN fork, [D4][I2][D3]): one opened diary — the immutable body verbatim
// once it has been read, the 2–5 episodic memories it split into as mood-coloured chips, and a slot
// the composing widget fills. It is the single body BOTH surfaces that open an entry compose: the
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
    <View style={styles.entry}>
      {body !== null ? (
        <Text style={styles.body}>{renderBodyText ? renderBodyText(body) : body}</Text>
      ) : (
        <View style={styles.locked}>
          <Text style={styles.muted}>{m.diary_reader_body_locked()}</Text>
          {readGate ?? (
            <View style={styles.readRow}>
              <Button color="primary" size="sm" onPress={onRead}>
                {m.diary_reader_read_action()}
              </Button>
              {/* The Twinkle marker: the quoted price, or the currency's name until it settles. */}
              <Badge>
                {readPrice === null
                  ? m.twinkle_balance_general_label()
                  : m.diary_reader_read_price({ cost: readPrice })}
              </Badge>
            </View>
          )}
        </View>
      )}
      {diary.memories.length > 0 ? (
        <DiaryChips members={diary.memories} />
      ) : (
        <Text style={styles.muted}>{m.diary_reader_all_let_go()}</Text>
      )}
      {actions}
    </View>
  )
}

function DiaryChips({ members }: { members: readonly DiarySplitMember[] }) {
  return (
    <View style={styles.chips}>
      {members.map((member) => (
        <View
          key={member.episodicMemoryId}
          style={styles.chip}
          accessibilityLabel={moodLabel(member.mood)}
        >
          <View style={[styles.dot, { backgroundColor: moodColor(member.mood as Mood) }]} />
          <Text style={styles.chipText}>{member.name}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  entry: { gap: tokens.spacing[4] },
  locked: { gap: tokens.spacing[3] },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] },
  body: { color: tokens.color.text, fontSize: tokens.fontSize.sm, lineHeight: 22 },
  muted: { color: tokens.color['text-muted'], fontSize: tokens.fontSize.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing[1],
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.spacing[4],
    paddingHorizontal: tokens.spacing[2],
    paddingVertical: tokens.spacing[1],
  },
  dot: { width: 8, height: 8, borderRadius: tokens.radius.sm },
  chipText: { color: tokens.color.text, fontSize: tokens.fontSize.xs },
})
