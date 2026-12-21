import { Modal } from 'react-native'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'

import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService, TwinkleService } from '@cosimosi/api-client'
import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import { ErrorToastContext } from '@cosimosi/errors/react'
import { useEarnRequestStore } from '@cosimosi/twinkle'
import { useOpenDiaryTargetStore } from '@cosimosi/universe'

import { DiaryReaderBlock } from './DiaryReaderBlock.tsx'

// Cleared after each test: clearing cancels pending cache gc timers, which would otherwise hold the
// Jest worker's event loop open after the suite (see jest.guards.js).
const queryClients: QueryClient[] = []
afterEach(() => {
  for (const client of queryClients.splice(0)) client.clear()
})

interface ViewDiaryResponse {
  body: string
}

const DIARY_DATE = '2026-05-04'

interface MountOptions {
  onExit?: () => void
  keyword?: string
  covered?: boolean
  viewDiary?: () => Promise<ViewDiaryResponse>
}

function mount(view: 'list' | 'calendar', overrides: MountOptions = {}) {
  const reads: string[] = []
  const transport = createRouterTransport(({ service }) => {
    service(TwinkleService, {
      quoteSpend: () => {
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
      listReleases: () => ({ releases: [] }),
      getDiaries: () => ({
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
      }),
      getDiaryCalendar: () => ({
        days: [{ diaryDate: DIARY_DATE, moods: [{ mood: 'JOY', weight: 0.8 }] }],
        nextPageToken: '',
      }),
      syncStatus: () => ({ needsSync: false }),
    })
  })
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: { retry: false },
    },
  })
  queryClients.push(queryClient)
  const result = render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <ErrorToastContext.Provider value={() => {}}>
          <DiaryReaderBlock
            onExit={overrides.onExit ?? (() => {})}
            query={{ query: overrides.keyword ?? '' }}
            onQueryChange={() => {}}
            view={view}
            onViewChange={() => {}}
            month="2026-05"
            onMonthChange={() => {}}
          />
        </ErrorToastContext.Provider>
      </QueryClientProvider>
    </TransportProvider>,
  )
  return { ...result, reads, queryClient }
}

async function openCard(view: ReturnType<typeof mount>) {
  // Before any entry is open, the only text "sea" is the card's names line.
  fireEvent.press(await view.findByText('sea'))
  await view.findByText(m.diary_reader_body_locked())
}

async function expectLocked(view: ReturnType<typeof mount>) {
  await waitFor(() => expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy())
  expect(view.getByText(m.diary_reader_body_locked())).toBeTruthy()
  expect(view.queryByText(/the sea was cold/)).toBeNull()
  expect(view.reads).toEqual([])
}

describe('DiaryReaderBlock (mobile) — the paid original-diary read (DIARY-29)', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
    useEarnRequestStore.getState().clear()
    useOpenDiaryTargetStore.getState().clear()
  })

  it('opens an entry from a card locked, with the quoted price and no read', async () => {
    const view = mount('list')
    await openCard(view)
    await expectLocked(view)
  })

  it('opens a calendar day locked', async () => {
    const view = mount('calendar')
    fireEvent.press(await view.findByLabelText(new RegExp(DIARY_DATE)))
    await view.findByText(m.diary_reader_body_locked())
    await expectLocked(view)
  })

  it('opens the star-detail deep link locked', async () => {
    const view = mount('list')
    await view.findByText('sea')
    act(() => useOpenDiaryTargetStore.getState().request('m1'))
    await view.findByText(m.diary_reader_body_locked())
    await expectLocked(view)
  })

  it('reveals the body verbatim with the keyword marked after one read', async () => {
    const view = mount('list', { keyword: 'cold' })
    await openCard(view)
    await waitFor(() =>
      expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy(),
    )
    fireEvent.press(view.getByText(m.diary_reader_read_action()))
    const invalidate = jest.spyOn(view.queryClient, 'invalidateQueries')
    fireEvent.press(await view.findByText(m.twinkle_cost_proceed()))

    // The marked run is its own nested Text, so the body reads as the pieces around the keyword.
    await waitFor(() => expect(view.getByText('cold')).toBeTruthy())
    expect(view.queryByText(m.diary_reader_body_locked())).toBeNull()
    expect(view.getByText('cold').props.style).toMatchObject({ textDecorationLine: 'underline' })
    expect(view.getByText('the sea was cold')).toBeTruthy()
    expect(view.reads).toHaveLength(1)
    // The balance seam invalidates the whole Twinkle service: the balance and any open quote.
    expect(JSON.stringify(invalidate.mock.calls)).toContain('cosimosi.twinkle.v1.TwinkleService')
  })

  it('cancel returns to the locked entry and sends nothing', async () => {
    const view = mount('list')
    await openCard(view)
    await waitFor(() =>
      expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy(),
    )
    fireEvent.press(view.getByText(m.diary_reader_read_action()))
    fireEvent.press(await view.findByText(m.twinkle_cost_cancel()))
    await expectLocked(view)
    expect(view.getByText(m.diary_reader_read_action())).toBeTruthy()
  })

  it('shows the shortfall and leaves for the earn guide when the quote is not covered', async () => {
    const onExit = jest.fn()
    const view = mount('list', { covered: false, onExit })
    await openCard(view)
    await waitFor(() =>
      expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy(),
    )
    fireEvent.press(view.getByText(m.diary_reader_read_action()))
    await view.findByText(m.twinkle_cost_shortfall_label())
    expect(view.getByText('10')).toBeTruthy()
    expect(view.getByText('4')).toBeTruthy()

    fireEvent.press(view.getByText(m.twinkle_cost_earn()))
    expect(useEarnRequestStore.getState().requested).toBe(true)
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(view.reads).toEqual([])
  })

  it('cannot be dismissed while the read is in flight', async () => {
    let finish!: (response: ViewDiaryResponse) => void
    const pending = new Promise<ViewDiaryResponse>((resolve) => (finish = resolve))
    const view = mount('list', { viewDiary: () => pending })
    await openCard(view)
    await waitFor(() =>
      expect(view.getByText(m.diary_reader_read_price({ cost: 10 }))).toBeTruthy(),
    )
    fireEvent.press(view.getByText(m.diary_reader_read_action()))
    fireEvent.press(await view.findByText(m.twinkle_cost_proceed()))
    await view.findByText(m.diary_reader_reading())

    fireEvent.press(view.getByLabelText(m.common_dismiss()))
    // The Android back press reaches every mounted modal; none may let the reading entry go.
    act(() => view.UNSAFE_getAllByType(Modal).forEach((modal) => modal.props.onRequestClose()))
    expect(view.getByText(m.diary_reader_reading())).toBeTruthy()
    expect(
      view.getByRole('button', { name: m.deletion_delete_entry_action() }).props.accessibilityState,
    ).toMatchObject({ disabled: true })
    expect(
      view.getByRole('button', { name: m.diary_reader_recall_action() }).props.accessibilityState,
    ).toMatchObject({ disabled: true })

    await act(async () => finish({ body: 'the sea was cold' }))
    await waitFor(() => expect(view.getByText(/the sea was cold/)).toBeTruthy())
    fireEvent.press(view.getByLabelText(m.common_dismiss()))
    await waitFor(() => expect(view.queryByText(/the sea was cold/)).toBeNull())
  })
})
