import { Text } from 'react-native'
import { render } from '@testing-library/react-native'

import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import { moodLabel } from '@cosimosi/emotion/i18n'

import { VALUES } from '@cosimosi/config'
import type { Diary } from '@cosimosi/memory'
import { DiaryList, type DiaryListProps } from './DiaryList.tsx'

const diary = (
  id: string,
  members: readonly { name: string; mood: string }[],
  body = `verbatim body of ${id}`,
): Diary => ({
  id,
  body,
  diaryDate: '2026-07-01',
  createdUniverseTime: '2026-07-01',
  memories: members.map((member, index) => ({
    episodicMemoryId: `${id}-m${index}`,
    name: member.name,
    mood: member.mood,
  })),
})

const joyful = (id: string, names: readonly string[]) =>
  diary(
    id,
    names.map((name) => ({ name, mood: 'JOY' })),
  )

function renderList(props: Partial<DiaryListProps>) {
  return render(
    <DiaryList
      diaries={[]}
      onOpen={() => {}}
      isLoading={false}
      isError={false}
      hasMore={false}
      isLoadingMore={false}
      onLoadMore={() => {}}
      emptyState="archive"
      {...props}
    />,
  )
}

describe('DiaryList (mobile)', () => {
  beforeEach(() => setActiveLocale(defaultLocale))

  it('shows the empty keeping-place note when there are no diaries', () => {
    expect(renderList({}).getByText(m.diary_reader_empty())).toBeTruthy()
  })

  it('distinguishes no-results from an empty archive', () => {
    const view = renderList({ emptyState: 'no-results', onClearConditions: () => {} })
    expect(view.getByText(m.diary_reader_no_results())).toBeTruthy()
    expect(view.getByText(m.diary_reader_clear_conditions())).toBeTruthy()
    expect(view.queryByText(m.diary_reader_empty())).toBeNull()
  })

  it('names the live memories in split order on one truncated line and shows no body text (DIARY-6)', () => {
    const view = renderList({ diaries: [joyful('d1', ['sea', 'cold', 'harbour'])] })
    const line = view.getByText('sea, cold, harbour')
    expect(line.props.numberOfLines).toBe(1)
    expect(view.queryByText(/verbatim body of d1/)).toBeNull()
  })

  it('keeps the names line, empty, when no memory is left', () => {
    const view = renderList({ diaries: [joyful('d1', [])] })
    const lines = view.UNSAFE_getAllByType(Text).filter((node) => node.props.numberOfLines === 1)
    expect(lines).toHaveLength(1)
    expect(lines[0]!.props.children).toBe('')
    expect(view.queryByText(/verbatim body of d1/)).toBeNull()
  })

  it('counts stars and names the distinct moods for assistive tech ([D6])', () => {
    const view = renderList({
      diaries: [
        diary('d1', [
          { name: 'a', mood: 'JOY' },
          { name: 'b', mood: 'JOY' },
          { name: 'c', mood: 'SAD' },
        ]),
      ],
    })
    expect(view.getByText(m.diary_reader_star_count({ count: 3 }))).toBeTruthy()
    // One announced element carries both facts, so a reader hears the count AND the feelings; the
    // colour swatches beside them are decorative.
    expect(
      view.getByLabelText(
        `${m.diary_reader_star_count({ count: 3 })}. ${m.diary_reader_mood_list({
          moods: [moodLabel('JOY'), moodLabel('SAD')].join(', '),
        })}`,
      ),
    ).toBeTruthy()
  })

  it('shows zero stars for a memory-less diary and names no mood ([I1][M3])', () => {
    const view = renderList({ diaries: [joyful('d1', [])] })
    expect(view.getByText(m.diary_reader_star_count({ count: 0 }))).toBeTruthy()
    expect(
      view.queryByLabelText(new RegExp(m.diary_reader_mood_list({ moods: moodLabel('NEUTRAL') }))),
    ).toBeNull()
  })

  it('collapses moods past the cap into a +N marker', () => {
    const moods = ['JOY', 'CALM', 'SAD', 'ANGER', 'FEAR']
    const view = renderList({
      diaries: [
        diary(
          'd1',
          moods.map((mood, index) => ({ name: `m${index}`, mood })),
        ),
      ],
    })
    const remainder = moods.length - VALUES.diaryReader.rowMoodDotMax
    expect(view.getByText(m.diary_reader_mood_more({ count: remainder }))).toBeTruthy()
  })

  it('carries no body text on a card, so a search hit has nothing to mark (DIARY-10)', () => {
    const view = renderList({
      diaries: [diary('d1', [{ name: 'sea', mood: 'JOY' }], 'coffee and rain')],
    })
    expect(view.queryByText(/coffee and rain/)).toBeNull()
  })

  it('replaces the load-more button with the in-flight state alone ([D7])', () => {
    const loading = renderList({
      diaries: [joyful('d1', [])],
      hasMore: true,
      isLoadingMore: true,
    })
    expect(loading.getByText(m.diary_reader_loading_more())).toBeTruthy()

    // Reaching the end of the archive says nothing: there are simply no more rows, and a line under
    // the last one would only tell the reader what they can already see.
    const ended = renderList({ diaries: [joyful('d1', [])], hasMore: false })
    expect(ended.queryByText(m.diary_reader_loading_more())).toBeNull()
  })
})
