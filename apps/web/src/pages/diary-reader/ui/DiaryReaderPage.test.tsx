// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'
import { DiaryReaderPage } from './DiaryReaderPage.tsx'

const DIARY_DATE = '2026-05-04'

let release: () => void

beforeEach(() => {
  setActiveLocale(defaultLocale)
  release = attachDrawingHost()
})

afterEach(() => {
  cleanup()
  release()
})

function mount(view: 'list' | 'calendar') {
  const transport = createRouterTransport(({ service }) => {
    service(MemoryService, {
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
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  })
  return render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <ErrorToastContext.Provider value={() => {}}>
          <DiaryReaderPage
            onExit={() => {}}
            query={{}}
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
}

describe('DiaryReaderPage under a drawing host (UI-66)', () => {
  it('seats the search controls and the list in the canvas form, with the rows left opaque', async () => {
    const { container } = mount('list')
    // A card carries no body text (DIARY-6), so the row's arrival is the card itself.
    await waitFor(() => expect(container.querySelector('.card-surface')).not.toBeNull())
    await act(async () => {})
    // The keyword field is a dust surface, and no control of the page keeps a CSS edge of its own.
    expect(screen.getByLabelText(m.diary_search_keyword_label()).getAttribute('data-dust')).toBe(
      'canvas',
    )
    expectDustSeated(container, 2)
  })

  it('seats the calendar view the same way', async () => {
    const { container } = mount('calendar')
    await waitFor(() => expect(container.querySelector('.grid-cols-7')).not.toBeNull())
    await act(async () => {})
    expectDustSeated(container, 2)
  })
})
