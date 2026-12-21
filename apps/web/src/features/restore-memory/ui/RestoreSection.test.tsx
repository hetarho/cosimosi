// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'
import { useReleasedGroupsStore } from '@cosimosi/universe'

import { m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { expectNoCardInDust } from '../../../shared/testing/index.ts'
import { RestoreSection } from './RestoreSection.tsx'

const DAY = 24 * 60 * 60 * 1000
const clients: QueryClient[] = []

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

function renderSection(handlers: {
  listReleases: () => { releases: Row[] } | Promise<{ releases: Row[] }>
  restore?: (diaryId: string) => void
}) {
  const showError = vi.fn()
  const restore = vi.fn((request: { diaryId: string }) => {
    handlers.restore?.(request.diaryId)
    return { diaryId: request.diaryId, episodicMemoryIds: [] }
  })
  const listReleases = vi.fn(handlers.listReleases)
  const transport = createRouterTransport(({ service }) => {
    service(MemoryService, { listReleases, restore })
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  })
  clients.push(queryClient)
  render(
    <QueryClientProvider client={queryClient}>
      <ErrorToastContext.Provider value={showError}>
        <TransportProvider transport={transport}>
          <RestoreSection />
        </TransportProvider>
      </ErrorToastContext.Provider>
    </QueryClientProvider>,
  )
  return { showError, restore, listReleases }
}

beforeEach(() => {
  setActiveLocale('en')
  useReleasedGroupsStore.getState().reset()
})

afterEach(() => {
  cleanup()
  for (const client of clients.splice(0)) client.clear()
})

describe('RestoreSection (web)', () => {
  it('lists the server releases with their memory count and days left, store empty', async () => {
    renderSection({
      listReleases: () => ({
        releases: [
          { diaryId: 'a', memoryCount: 2, restoreDeadline: deadlineIn(3.5) },
          { diaryId: 'b', memoryCount: 5, restoreDeadline: deadlineIn(10.5) },
        ],
      }),
    })
    const user = userEvent.setup()
    await user.click(await screen.findByText(m.deletion_restore_section_title()))

    expect(screen.getByText(m.deletion_restore_group_summary({ count: 2 }))).toBeTruthy()
    expect(screen.getByText(m.deletion_restore_group_summary({ count: 5 }))).toBeTruthy()
    expect(screen.getByText(m.deletion_restore_window_remaining({ days: 4 }))).toBeTruthy()
    expect(screen.getByText(m.deletion_restore_window_remaining({ days: 11 }))).toBeTruthy()
    expect(screen.getAllByText(m.deletion_restore_action())).toHaveLength(2)
    // The rows are plain, hairline-divided items on the dialog's face, no card per row (UI-42).
    expect(screen.getByRole('dialog').classList.contains('dust-surface')).toBe(true)
    expectNoCardInDust()
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0].parentElement?.className).toContain('divide-border')
  })

  it('renders no restore control for an empty response', async () => {
    const { listReleases } = renderSection({ listReleases: () => ({ releases: [] }) })
    await waitFor(() => expect(listReleases).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText(m.deletion_restore_section_title())).toBeNull()
  })

  it('renders no restore control while the read is pending', () => {
    const held = deferred<{ releases: Row[] }>()
    renderSection({ listReleases: () => held.promise })
    expect(screen.queryByText(m.deletion_restore_section_title())).toBeNull()
  })

  it('renders no restore control and no toast when the read fails', async () => {
    const { listReleases, showError } = renderSection({
      listReleases: () => {
        throw new ConnectError('down', Code.Unavailable)
      },
    })
    await waitFor(() => expect(listReleases).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText(m.deletion_restore_section_title())).toBeNull()
    expect(showError).not.toHaveBeenCalled()
  })

  it('restores one diary, drops its row before the refetch settles, and keeps the empty dialog', async () => {
    const held = deferred<{ releases: Row[] }>()
    let calls = 0
    const { restore } = renderSection({
      listReleases: () => {
        calls += 1
        if (calls === 1) {
          return {
            releases: [{ diaryId: 'a', memoryCount: 2, restoreDeadline: deadlineIn(3.5) }],
          }
        }
        return held.promise
      },
    })
    const user = userEvent.setup()
    await user.click(await screen.findByText(m.deletion_restore_section_title()))
    await user.click(screen.getByText(m.deletion_restore_action()))

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(restore.mock.calls[0]?.[0]).toMatchObject({ diaryId: 'a' })
    await waitFor(() => expect(calls).toBe(2))
    // The refetch is still held: the row is already gone and the open dialog says so.
    await waitFor(() =>
      expect(screen.queryByText(m.deletion_restore_group_summary({ count: 2 }))).toBeNull(),
    )
    expect(screen.getByText(m.deletion_restore_empty())).toBeTruthy()
    held.resolve({ releases: [] })
  })
})
