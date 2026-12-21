// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'
import { resetUniverseUserState } from '@cosimosi/universe'

import { m } from '../../../shared/i18n/index.ts'
import { WritingFlowSheet } from './WritingFlowSheet.tsx'

const clients: QueryClient[] = []
afterEach(() => {
  cleanup()
  for (const client of clients.splice(0)) client.clear()
  resetUniverseUserState()
  vi.restoreAllMocks()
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
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  clients.push(client)
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={client}>
        <ErrorToastContext.Provider value={vi.fn()}>
          <WritingFlowSheet />
        </ErrorToastContext.Provider>
      </QueryClientProvider>
    </TransportProvider>,
  )
  return { launches }
}

const openSheet = () =>
  fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
const closeSheet = () =>
  fireEvent.click(screen.getByRole('button', { name: m.writing_flow_close() }))
const typeBody = (text: string) =>
  fireEvent.change(screen.getByLabelText(m.writing_flow_body_label()), { target: { value: text } })
const dateField = () => screen.getByLabelText(m.writing_flow_date_label()) as HTMLInputElement
const splitButton = () => screen.getByRole('button', { name: m.writing_flow_split_action() })

describe('the discard question', () => {
  it('closes an empty session at once with no question', () => {
    renderSheet()
    openSheet()
    closeSheet()
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
    expect(screen.queryByRole('button', { name: m.writing_flow_split_action() })).toBeNull()
  })

  it('asks once for a written body: keep returns with the body intact, discard closes', () => {
    renderSheet()
    openSheet()
    typeBody('a scene')
    closeSheet()

    expect(screen.getByText(m.writing_flow_discard_confirm())).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_discard_keep() }))
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
    expect((screen.getByLabelText(m.writing_flow_body_label()) as HTMLTextAreaElement).value).toBe(
      'a scene',
    )

    closeSheet()
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_discard_action() }))
    expect(screen.queryByRole('button', { name: m.writing_flow_split_action() })).toBeNull()
    expect(screen.queryByText(m.writing_flow_discard_confirm())).toBeNull()
  })

  it('asks in the reviewing phase too, where a proposal is at stake', async () => {
    renderSheet()
    openSheet()
    typeBody('a scene')
    fireEvent.click(splitButton())
    await screen.findByRole('button', { name: m.writing_flow_launch_action() })

    closeSheet()
    expect(screen.getByText(m.writing_flow_discard_confirm())).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_discard_keep() }))
    expect(screen.getByRole('button', { name: m.writing_flow_launch_action() })).toBeTruthy()
  })
})

describe('the capped date', () => {
  it('caps the input at the server today and blocks the split past it', async () => {
    renderSheet({ today: '2030-06-15' })
    openSheet()
    await waitFor(() => expect(dateField().max).toBe('2030-06-15'))
    typeBody('a scene')
    expect((splitButton() as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText(m.writing_flow_future_date_hint())).toBeNull()

    fireEvent.change(dateField(), { target: { value: '2030-06-16' } })
    expect(screen.getByText(m.writing_flow_future_date_hint())).toBeTruthy()
    expect((splitButton() as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(dateField(), { target: { value: '2030-06-15' } })
    expect(screen.queryByText(m.writing_flow_future_date_hint())).toBeNull()
    expect((splitButton() as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('the skipped-dates notice', () => {
  async function toReview(date: string, served: Served) {
    const { launches } = renderSheet(served)
    openSheet()
    await waitFor(() => expect(dateField().max).toBe('2030-06-15'))
    typeBody('a scene')
    fireEvent.change(dateField(), { target: { value: date } })
    // The prediction reads the cached universe, so let that read land before the step is judged.
    await new Promise((resolve) => setTimeout(resolve, 20))
    fireEvent.click(splitButton())
    await screen.findByRole('button', { name: m.writing_flow_launch_action() })
    return launches
  }

  it('shows beside the launch action for a date past the next day, and still launches on one press', async () => {
    const launches = await toReview('2030-06-10', { universeTime: '2020-01-01' })
    await waitFor(() =>
      expect(screen.getByText(m.writing_flow_skipped_dates_notice())).toBeTruthy(),
    )
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_launch_action() }))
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
    await screen.findByText(m.writing_flow_skipped_dates_notice())
    closeSheet()
    expect(screen.getByText(m.writing_flow_discard_confirm())).toBeTruthy()
    expect(screen.queryByText(m.writing_flow_skipped_dates_notice())).toBeNull()
  })
})
