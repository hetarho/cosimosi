import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'
import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import { resetUniverseUserState } from '@cosimosi/universe'

import { WritingFlowSheet } from './WritingFlowSheet.tsx'

// Every client this suite creates is cleared after each test: clearing cancels the cache's pending
// gc timers, which would otherwise hold the Jest worker's event loop open.
const queryClients: QueryClient[] = []

afterEach(() => {
  for (const client of queryClients.splice(0)) client.clear()
  resetUniverseUserState()
})

beforeEach(() => {
  setActiveLocale(defaultLocale)
})

interface Served {
  universeTime?: string
  today?: string
}

function renderSheet({ universeTime = '', today = '2030-06-15' }: Served = {}) {
  const launches: unknown[] = []
  const transport = createRouterTransport(({ service }) => {
    service(MemoryService, {
      getUniverse: () => ({ memories: [], neurons: [], synapses: [], universeTime }),
      syncStatus: () => ({ today, needsSync: false }),
      splitDiary: () => ({
        memories: [{ name: 'a scene', mood: 'JOY', sourceText: 'a scene', neurons: [] }],
      }),
      launchStars: (request) => {
        launches.push(request)
        return { memoryIds: ['m1'], diaryId: 'd1', pastDated: false }
      },
    })
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  })
  queryClients.push(queryClient)
  render(
    <QueryClientProvider client={queryClient}>
      <ErrorToastContext.Provider value={jest.fn()}>
        <TransportProvider transport={transport}>
          <WritingFlowSheet />
        </TransportProvider>
      </ErrorToastContext.Provider>
    </QueryClientProvider>,
  )
  return { launches }
}

const openSheet = () => fireEvent.press(screen.getByText(m.universe_home_write()))
const closeSheet = () => fireEvent.press(screen.getByLabelText(m.writing_flow_close()))
const typeBody = (text: string) =>
  fireEvent.changeText(screen.getByLabelText(m.writing_flow_body_label()), text)
const setDate = (value: string) =>
  fireEvent.changeText(screen.getByLabelText(m.writing_flow_date_label()), value)
const splitButton = () => screen.getByRole('button', { name: m.writing_flow_split_action() })
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)))

describe('WritingFlowSheet discard question (mobile)', () => {
  it('closes an empty session at once with no question', () => {
    renderSheet()
    openSheet()
    closeSheet()
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
    expect(screen.queryByText(m.writing_flow_split_action())).toBeNull()
  })

  it('asks once for a written body: keep returns with the body intact, discard closes', async () => {
    renderSheet()
    openSheet()
    typeBody('a scene')
    closeSheet()

    expect(screen.getByText(m.writing_flow_discard_confirm())).toBeTruthy()
    fireEvent.press(screen.getByText(m.writing_flow_discard_keep()))
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
    expect(screen.getByLabelText(m.writing_flow_body_label()).props.value).toBe('a scene')

    closeSheet()
    fireEvent.press(screen.getByText(m.writing_flow_discard_action()))
    expect(screen.queryByText(m.writing_flow_split_action())).toBeNull()
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
    await settle()
  })
})

describe('WritingFlowSheet capped date (mobile)', () => {
  it('shows the hint and disables the split for a date after the server today', async () => {
    renderSheet({ today: '2030-06-15' })
    openSheet()
    await settle()
    typeBody('a scene')
    expect(splitButton()).not.toBeDisabled()
    expect(screen.queryByText(m.writing_flow_future_date_hint())).toBeNull()

    setDate('2030-06-16')
    expect(screen.getByText(m.writing_flow_future_date_hint())).toBeTruthy()
    expect(splitButton()).toBeDisabled()

    setDate('2030-06-15')
    expect(screen.queryByText(m.writing_flow_future_date_hint())).toBeNull()
    expect(splitButton()).not.toBeDisabled()
  })
})

describe('WritingFlowSheet skipped-dates notice (mobile)', () => {
  async function toReview(date: string, served: Served) {
    const { launches } = renderSheet(served)
    openSheet()
    await settle()
    typeBody('a scene')
    setDate(date)
    fireEvent.press(splitButton())
    await screen.findByText(m.writing_flow_launch_action())
    // The prediction reads the cached universe, so let that read land before the step is judged.
    await settle()
    return launches
  }

  it('shows beside the launch action for a date past the next day, and launches on one press', async () => {
    const launches = await toReview('2030-06-10', { universeTime: '2020-01-01' })
    expect(screen.getByText(m.writing_flow_skipped_dates_notice())).toBeTruthy()
    fireEvent.press(screen.getByText(m.writing_flow_launch_action()))
    await waitFor(() => expect(launches).toHaveLength(1))
  })

  it('is absent for the next day', async () => {
    await toReview('2020-01-02', { universeTime: '2020-01-01' })
    expect(screen.queryByText(m.writing_flow_skipped_dates_notice())).toBeNull()
  })

  it('is absent for an empty universe', async () => {
    await toReview('2030-06-10', { universeTime: '' })
    expect(screen.queryByText(m.writing_flow_skipped_dates_notice())).toBeNull()
  })

  it('gives way to the discard question while it is up', async () => {
    await toReview('2030-06-10', { universeTime: '2020-01-01' })
    expect(screen.getByText(m.writing_flow_skipped_dates_notice())).toBeTruthy()
    closeSheet()
    expect(screen.getByText(m.writing_flow_discard_confirm())).toBeTruthy()
    expect(screen.queryByText(m.writing_flow_skipped_dates_notice())).toBeNull()
  })
})
