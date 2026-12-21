import { Text } from 'react-native'
import { fireEvent, render } from '@testing-library/react-native'

import type { Diary } from '@cosimosi/memory'
import { defaultLocale, setActiveLocale } from '@cosimosi/i18n'

import { m } from '../../../shared/i18n/index.ts'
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

const entry = (props: Partial<DiaryEntryProps> & Pick<DiaryEntryProps, 'diary'>) =>
  render(<DiaryEntry body={null} readPrice={null} onRead={() => {}} {...props} />)

// [D4][I2][D3] DIARY-29, RN fork: an opened entry is the split it produced and, once read, the
// immutable body verbatim. Until then the body area holds the read action and its quoted price.
describe('DiaryEntry (mobile)', () => {
  beforeEach(() => setActiveLocale(defaultLocale))

  it('renders a read body verbatim with its split chips (2–5)', () => {
    const view = entry({
      diary: diary([
        { name: 'sea', mood: 'JOY' },
        { name: 'cold', mood: 'CALM' },
      ]),
      body: 'verbatim body of d1',
    })
    expect(view.getByText('verbatim body of d1')).toBeTruthy()
    expect(view.getByText('sea')).toBeTruthy()
    expect(view.getByText('cold')).toBeTruthy()
  })

  it('shows the quiet note and no chips when every memory was let go', () => {
    const view = entry({ diary: diary([]) })
    expect(view.getByText(m.diary_reader_all_let_go())).toBeTruthy()
  })

  it('marks the keyword only through the injected body renderer ([D10])', () => {
    const view = entry({
      diary: diary([{ name: 'sea', mood: 'JOY' }]),
      body: 'coffee and rain',
      renderBodyText: (text) => `[${text}]`,
    })
    expect(view.getByText('[coffee and rain]')).toBeTruthy()
  })

  it('keeps an unread body folded behind the read action and its quoted price', () => {
    const onRead = jest.fn()
    const view = entry({ diary: diary([{ name: 'sea', mood: 'JOY' }]), readPrice: 10, onRead })
    expect(view.queryByText(/verbatim body of d1/)).toBeNull()
    expect(view.getByText(m.diary_reader_body_locked())).toBeTruthy()
    expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy()
    fireEvent.press(view.getByText(m.diary_reader_read_action()))
    expect(onRead).toHaveBeenCalledTimes(1)
  })

  it('names the currency until the quote settles, and yields the action to a read gate', () => {
    expect(entry({ diary: diary([]) }).getByText(m.twinkle_balance_general_label())).toBeTruthy()

    const gated = entry({ diary: diary([]), readGate: <Text>the cost display</Text> })
    expect(gated.getByText('the cost display')).toBeTruthy()
    expect(gated.queryByText(m.diary_reader_read_action())).toBeNull()
  })
})
