import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Diary } from '@cosimosi/memory'

import { defaultLocale, m, moodLabel, setActiveLocale } from '../../../shared/i18n/index.ts'
import { DiaryEntry, type DiaryEntryProps } from './DiaryEntry.tsx'

const diary = (
  members: readonly { name: string; mood: string }[],
  body = 'verbatim body of d1',
): Diary => ({
  id: 'd1',
  body,
  diaryDate: '2026-07-01',
  createdUniverseTime: '2026-07-01',
  memories: members.map((member, index) => ({
    episodicMemoryId: `d1-m${index}`,
    name: member.name,
    mood: member.mood,
  })),
})

// Server markup escapes apostrophes; the assertions compare against the copy as written.
const entry = (props: Partial<DiaryEntryProps> & Pick<DiaryEntryProps, 'diary'>) =>
  renderToString(
    createElement(DiaryEntry, { body: null, readPrice: null, onRead: () => {}, ...props }),
  ).replaceAll('&#x27;', "'")

// [D4][I2][D3] DIARY-29: an opened entry is the split it produced and, once read, the immutable body
// verbatim. Until then the body area holds the read action and its quoted price, never body text.
describe('DiaryEntry', () => {
  beforeEach(() => setActiveLocale(defaultLocale))

  it('renders a read body verbatim with its split chips (2–5)', () => {
    const html = entry({
      diary: diary([
        { name: 'sea', mood: 'JOY' },
        { name: 'cold', mood: 'CALM' },
      ]),
      body: 'verbatim body of d1',
    })
    expect(html).toContain('verbatim body of d1')
    expect(html).toContain('sea')
    expect(html).toContain('cold')
    expect(html).toContain(moodLabel('JOY'))
  })

  it('shows the quiet note and no chips when every memory was let go', () => {
    const html = entry({ diary: diary([]) })
    expect(html).toContain(m.diary_reader_all_let_go())
  })

  it('marks the keyword only through the injected body renderer ([D10])', () => {
    const html = entry({
      diary: diary([{ name: 'sea', mood: 'JOY' }]),
      body: 'coffee and rain',
      renderBodyText: (text: string) => `[${text}]`,
    })
    expect(html).toContain('[coffee and rain]')
  })

  it('keeps an unread body folded behind the read action and its quoted price', () => {
    const html = entry({ diary: diary([{ name: 'sea', mood: 'JOY' }]), readPrice: 10 })
    expect(html).not.toContain('verbatim body of d1')
    expect(html).toContain(m.diary_reader_body_locked())
    expect(html).toContain(m.diary_reader_read_action())
    expect(html).toContain(m.diary_reader_read_price({ cost: 10 }))
  })

  it('names the currency until the quote settles, and yields the action to a read gate', () => {
    const unpriced = entry({ diary: diary([]) })
    expect(unpriced).toContain(m.twinkle_balance_general_label())

    const gated = entry({ diary: diary([]), readGate: 'the cost display' })
    expect(gated).toContain('the cost display')
    expect(gated).not.toContain(m.diary_reader_read_action())
  })
})
