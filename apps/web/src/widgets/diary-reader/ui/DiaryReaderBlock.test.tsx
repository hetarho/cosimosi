// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService, TwinkleService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'
import { useEarnRequestStore } from '@cosimosi/twinkle'
import { useOpenDiaryTargetStore } from '@cosimosi/universe'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { expectNoCardInDust } from '../../../shared/testing/index.ts'
import { DiaryReaderBlock } from './DiaryReaderBlock.tsx'

afterEach(cleanup)

// What the ViewDiary handler answers: the original body alone.
interface ViewDiaryResponse {
  body: string
}

// One written day in May 2026, so the calendar has a mark and the list has a row to show.
const DIARY_DATE = '2026-05-04'

interface MountOptions {
  onViewChange?: (v: 'list' | 'calendar') => void
  onExit?: () => void
  keyword?: string
  covered?: boolean
  viewDiary?: () => Promise<ViewDiaryResponse>
}

function mount(view: 'list' | 'calendar', overrides: MountOptions = {}) {
  const calls: string[] = []
  const reads: string[] = []
  const transport = createRouterTransport(({ service }) => {
    service(TwinkleService, {
      quoteSpend: () => {
        calls.push('quoteSpend')
        const covered = overrides.covered ?? true
        return { cost: 10n, covered, shortfall: covered ? 0n : 4n }
      },
    })
    service(MemoryService, {
      viewDiary: (request) => {
        reads.push(request.operationId)
        return overrides.viewDiary
          ? overrides.viewDiary()
          : Promise.resolve({ body: 'the sea was cold' })
      },
      // One release inside its window, so the restore section has a row to prove it SURVIVES the
      // view switch rather than merely being absent from both branches.
      listReleases: () => ({
        releases: [
          {
            diaryId: 'released-1',
            memoryCount: 1,
            restoreDeadline: new Date(Date.now() + 5 * 86_400_000).toISOString(),
          },
        ],
      }),
      getDiaries: () => {
        calls.push('getDiaries')
        return {
          diaries: [
            {
              id: 'd1',
              body: 'the sea was cold',
              diaryDate: DIARY_DATE,
              createdUniverseTime: DIARY_DATE,
              memories: [{ episodicMemoryId: 'm1', name: 'sea', mood: 'JOY' }],
            },
          ],
          nextPageToken: '',
        }
      },
      getDiaryCalendar: () => {
        calls.push('getDiaryCalendar')
        return {
          days: [{ diaryDate: DIARY_DATE, moods: [{ mood: 'JOY', weight: 0.8 }] }],
          nextPageToken: '',
        }
      },
      syncStatus: () => ({ needsSync: false }),
    })
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const result = render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <ErrorToastContext.Provider value={() => {}}>
          <DiaryReaderBlock
            onExit={overrides.onExit ?? (() => {})}
            query={{ query: overrides.keyword ?? '' }}
            onQueryChange={() => {}}
            view={view}
            onViewChange={overrides.onViewChange ?? (() => {})}
            month="2026-05"
            onMonthChange={() => {}}
          />
        </ErrorToastContext.Provider>
      </QueryClientProvider>
    </TransportProvider>,
  )
  return { ...result, calls, reads, queryClient }
}

const user = () => userEvent.setup()

async function openCard() {
  await user().click(await screen.findByRole('button', { name: /sea/ }))
  return screen.findByRole('dialog')
}

describe('DiaryReaderBlock — the archive’s two shapes ([D12][A1])', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
  })

  it('keeps the header, the restore section and the search controls mounted in BOTH views', async () => {
    for (const view of ['list', 'calendar'] as const) {
      const { container, unmount } = mount(view)
      await waitFor(() => expect(container.textContent).toContain(m.diary_reader_title()))
      expect(container.textContent).toContain(m.deletion_restore_section_title())
      expect(screen.queryByLabelText(m.diary_search_keyword_label())).not.toBeNull()
      expect(screen.queryByRole('button', { name: m.diary_reader_back() })).not.toBeNull()
      unmount()
      cleanup()
    }
  })

  it('swaps only the body: the list’s rows for the month grid', async () => {
    const list = mount('list')
    await waitFor(() => expect(list.container.textContent).toContain('sea'))
    expect(list.container.querySelector('.grid-cols-7')).toBeNull()
    list.unmount()
    cleanup()

    const calendar = mount('calendar')
    await waitFor(() => expect(calendar.container.querySelector('.grid-cols-7')).not.toBeNull())
    // No diary text of any kind reaches the calendar — the read carries none ([D10][A9]).
    expect(calendar.container.textContent).not.toContain('the sea was cold')
  })

  it('offers the two-option toggle and reports the chosen view to its host', async () => {
    const onViewChange = vi.fn()
    mount('list', { onViewChange })
    // ONE control, not two: it is a switch showing which shape is held, so a press anywhere on it
    // lands on the other one — the reader never has to aim at the correct half.
    const toggle = await screen.findByRole('switch', {
      name: `${m.calendar_view_label()}: ${m.calendar_list_view_action()}`,
    })
    await userEvent.setup().click(toggle)
    expect(onViewChange).toHaveBeenCalledWith('calendar')
  })

  it('hides the order toggle while the calendar shows, since it orders the list', async () => {
    const list = mount('list')
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: m.diary_reader_sort_to_oldest() }),
      ).not.toBeNull(),
    )
    list.unmount()
    cleanup()

    const calendar = mount('calendar')
    await waitFor(() => expect(calendar.container.querySelector('.grid-cols-7')).not.toBeNull())
    expect(screen.queryByRole('button', { name: m.diary_reader_sort_to_oldest() })).toBeNull()
    // The rest of the conditions survive the switch — only the ORDER is withheld ([D12]).
    expect(
      screen.queryByRole('button', {
        name: new RegExp(`^${m.diary_search_memory_count_label()}:`),
      }),
    ).not.toBeNull()
  })

  it('issues no calendar read at all while the list is showing', async () => {
    const list = mount('list')
    await waitFor(() => expect(list.container.textContent).toContain('sea'))
    expect(list.calls).toContain('getDiaries')
    expect(list.calls).not.toContain('getDiaryCalendar')
  })

  it('spends nothing and shows no paid affordance in the calendar ([D11][T3][A8])', async () => {
    const calendar = mount('calendar')
    await waitFor(() => expect(calendar.container.querySelector('.grid-cols-7')).not.toBeNull())
    // The grid itself exposes no entry action: the read, the jump and the delete live in the day modal.
    expect(calendar.container.textContent).not.toContain(m.diary_reader_recall_action())
    expect(calendar.container.textContent).not.toContain(m.deletion_delete_entry_action())
  })
})

describe('DiaryReaderBlock — the paid original-diary read (DIARY-29)', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
    useEarnRequestStore.getState().clear()
    useOpenDiaryTargetStore.getState().clear()
  })

  async function expectLocked(dialog: HTMLElement, reads: string[]) {
    await waitFor(() =>
      expect(dialog.textContent).toContain(m.diary_reader_read_price({ cost: 10 })),
    )
    expect(dialog.textContent).toContain(m.diary_reader_body_locked())
    expect(dialog.textContent).not.toContain('the sea was cold')
    expect(reads).toEqual([])
  }

  it('opens an entry from a card locked, with the quoted price and no read', async () => {
    const { reads } = mount('list')
    await expectLocked(await openCard(), reads)
  })

  it('opens a calendar day locked', async () => {
    const { reads, container } = mount('calendar')
    await waitFor(() => expect(container.querySelector('.grid-cols-7')).not.toBeNull())
    const day = await screen.findByRole('button', { name: new RegExp(DIARY_DATE) })
    await user().click(day)
    await expectLocked(await screen.findByRole('dialog'), reads)
  })

  it('opens the star-detail deep link locked', async () => {
    const { reads, container } = mount('list')
    await waitFor(() => expect(container.textContent).toContain('sea'))
    act(() => useOpenDiaryTargetStore.getState().request('m1'))
    await expectLocked(await screen.findByRole('dialog'), reads)
  })

  it('reveals the body verbatim with the keyword marked after one read', async () => {
    const { reads, queryClient } = mount('list', { keyword: 'cold' })
    const dialog = await openCard()
    await user().click(await screen.findByRole('button', { name: m.diary_reader_read_action() }))
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const proceed = await screen.findByRole('button', { name: m.twinkle_cost_proceed() })
    expectNoCardInDust()
    await user().click(proceed)

    await waitFor(() => expect(dialog.textContent).toContain('the sea was cold'))
    expect(dialog.querySelector('mark')?.textContent).toBe('cold')
    expect(reads).toHaveLength(1)
    // The balance seam invalidates the whole Twinkle service: the balance and any open quote.
    expect(JSON.stringify(invalidate.mock.calls)).toContain('cosimosi.twinkle.v1.TwinkleService')
  })

  it('cancel returns to the locked entry and sends nothing', async () => {
    const { reads } = mount('list')
    const dialog = await openCard()
    await user().click(await screen.findByRole('button', { name: m.diary_reader_read_action() }))
    await user().click(await screen.findByRole('button', { name: m.twinkle_cost_cancel() }))
    await expectLocked(dialog, reads)
    expect(screen.queryByRole('button', { name: m.diary_reader_read_action() })).not.toBeNull()
  })

  it('shows the shortfall and leaves for the earn guide when the quote is not covered', async () => {
    const onExit = vi.fn()
    const { reads } = mount('list', { covered: false, onExit })
    const dialog = await openCard()
    await user().click(await screen.findByRole('button', { name: m.diary_reader_read_action() }))
    await waitFor(() => expect(dialog.textContent).toContain(m.twinkle_cost_shortfall_label()))
    expect(dialog.textContent).toContain('10')
    expectNoCardInDust()
    expect(dialog.textContent).toContain('4')

    await user().click(screen.getByRole('button', { name: m.twinkle_cost_earn() }))
    expect(useEarnRequestStore.getState().requested).toBe(true)
    expect(onExit).toHaveBeenCalledOnce()
    expect(reads).toEqual([])
  })

  it('cannot be dismissed while the read is in flight', async () => {
    let finish!: (response: ViewDiaryResponse) => void
    const pending = new Promise<ViewDiaryResponse>((resolve) => (finish = resolve))
    mount('list', { viewDiary: () => pending })
    const dialog = await openCard()
    await user().click(await screen.findByRole('button', { name: m.diary_reader_read_action() }))
    await user().click(await screen.findByRole('button', { name: m.twinkle_cost_proceed() }))
    await waitFor(() => expect(dialog.textContent).toContain(m.diary_reader_reading()))

    await user().click(screen.getByRole('button', { name: m.common_dismiss() }))
    await user().keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeNull()
    expect(screen.getByRole('button', { name: m.deletion_delete_entry_action() })).toHaveProperty(
      'disabled',
      true,
    )
    expect(screen.getByRole('button', { name: m.diary_reader_recall_action() })).toHaveProperty(
      'disabled',
      true,
    )

    finish({ body: 'the sea was cold' })
    await waitFor(() => expect(dialog.textContent).toContain('the sea was cold'))
    await user().click(screen.getByRole('button', { name: m.common_dismiss() }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
