import { fireEvent, render, waitFor } from '@testing-library/react-native'

import { Code, ConnectError, createRouterTransport, type Transport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import { useReleasedGroupsStore } from '@cosimosi/universe'

import { ErrorToastContext } from '@cosimosi/errors/react'
import { RestoreSection } from './RestoreSection.tsx'

// Cleared after each test: clearing cancels pending cache gc timers, which would otherwise
// hold the Jest worker's event loop open after the suite (see jest.guards.js).
const queryClients: QueryClient[] = []

afterEach(() => {
  for (const client of queryClients.splice(0)) client.clear()
})

const DAY = 24 * 60 * 60 * 1000
const deadlineIn = (days: number) => new Date(Date.now() + days * DAY).toISOString()

interface Row {
  diaryId: string
  memoryCount: number
  restoreDeadline: string
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function renderSection(transport: Transport, showError: (error: unknown) => void = () => {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  })
  queryClients.push(queryClient)
  return render(
    <QueryClientProvider client={queryClient}>
      <ErrorToastContext.Provider value={showError}>
        <TransportProvider transport={transport}>
          <RestoreSection />
        </TransportProvider>
      </ErrorToastContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  setActiveLocale(defaultLocale)
  useReleasedGroupsStore.getState().reset()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('RestoreSection (mobile)', () => {
  it('lists the server releases with their memory count and days left, store empty', async () => {
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, {
        listReleases: () => ({
          releases: [
            { diaryId: 'a', memoryCount: 2, restoreDeadline: deadlineIn(3.5) },
            { diaryId: 'b', memoryCount: 5, restoreDeadline: deadlineIn(10.5) },
          ],
        }),
      })
    })
    const view = renderSection(transport)

    // The way back is one word until it is asked for; the list is behind it.
    fireEvent.press(await view.findByText(m.deletion_restore_section_title()))

    expect(view.getByText(m.deletion_restore_group_summary({ count: 2 }))).toBeTruthy()
    expect(view.getByText(m.deletion_restore_group_summary({ count: 5 }))).toBeTruthy()
    expect(view.getByText(m.deletion_restore_window_remaining({ days: 4 }))).toBeTruthy()
    expect(view.getByText(m.deletion_restore_window_remaining({ days: 11 }))).toBeTruthy()
    expect(view.getAllByText(m.deletion_restore_action())).toHaveLength(2)
  })

  it('renders no restore control for an empty response', async () => {
    const listReleases = jest.fn(() => ({ releases: [] as Row[] }))
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, { listReleases })
    })
    const view = renderSection(transport)
    await waitFor(() => expect(listReleases).toHaveBeenCalled())
    await settle()
    expect(view.queryByText(m.deletion_restore_section_title())).toBeNull()
  })

  it('renders no restore control while the read is pending', () => {
    const held = deferred<{ releases: Row[] }>()
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, { listReleases: () => held.promise })
    })
    const view = renderSection(transport)
    expect(view.queryByText(m.deletion_restore_section_title())).toBeNull()
  })

  it('renders no restore control and no toast when the read fails', async () => {
    const showError = jest.fn()
    const listReleases = jest.fn((): { releases: Row[] } => {
      throw new ConnectError('down', Code.Unavailable)
    })
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, { listReleases })
    })
    const view = renderSection(transport, showError)
    await waitFor(() => expect(listReleases).toHaveBeenCalled())
    await settle()
    expect(view.queryByText(m.deletion_restore_section_title())).toBeNull()
    expect(showError).not.toHaveBeenCalled()
  })

  it('restores one diary, drops its row before the refetch settles, and keeps the empty dialog', async () => {
    const held = deferred<{ releases: Row[] }>()
    let calls = 0
    let restoreRequest: Record<string, unknown> | undefined
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, {
        listReleases() {
          calls += 1
          if (calls === 1) {
            return {
              releases: [{ diaryId: 'a', memoryCount: 2, restoreDeadline: deadlineIn(3.5) }],
            }
          }
          return held.promise
        },
        restore(request) {
          restoreRequest = { ...request }
          return { diaryId: request.diaryId, episodicMemoryIds: ['m1', 'm2'] }
        },
      })
    })
    const view = renderSection(transport)
    fireEvent.press(await view.findByText(m.deletion_restore_section_title()))
    fireEvent.press(view.getByText(m.deletion_restore_action()))

    await waitFor(() => expect(restoreRequest).toBeDefined())
    const keys = Object.keys(restoreRequest ?? {}).filter((key) => key !== '$typeName')
    expect(keys).toEqual(['diaryId'])
    expect(restoreRequest?.diaryId).toBe('a')
    await waitFor(() => expect(calls).toBe(2))
    // The refetch is still held: the row is already gone and the open dialog says so.
    await waitFor(() =>
      expect(view.queryByText(m.deletion_restore_group_summary({ count: 2 }))).toBeNull(),
    )
    expect(view.getByText(m.deletion_restore_empty())).toBeTruthy()
    held.resolve({ releases: [] })
  })
})
