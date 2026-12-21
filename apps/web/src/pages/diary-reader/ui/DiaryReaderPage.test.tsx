// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CSSProperties, ReactNode } from 'react'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'
import { DiaryReaderPage } from './DiaryReaderPage.tsx'

// The shared dust host runs over this page on `/diary`. R3F's <Canvas> cannot start in jsdom, so the
// real `UniverseCanvas` runs over a stand-in that gives its wrapper R3F's inline `pointer-events:
// auto` and spreads the caller's style after it; the draw pass is the stub `attachDrawingHost`.
vi.mock('@react-three/fiber', async () => {
  const { createElement } = await import('react')
  return {
    extend: () => undefined,
    Canvas: ({ style }: { children?: ReactNode; style?: CSSProperties }) =>
      createElement(
        'div',
        { 'data-testid': 'r3f-wrapper', style: { pointerEvents: 'auto', ...style } },
        createElement('canvas'),
      ),
  }
})
vi.mock('@cosimosi/3d-renderer', async () => {
  const { dustViewportHosts } =
    await import('../../../../../../packages/3d-renderer/src/layers/dust-viewport-hosts.ts')
  const { UniverseCanvas } =
    await import('../../../../../../packages/3d-renderer/src/canvas/UniverseCanvas.tsx')
  const { useEffect } = await import('react')
  const { attachDrawingHost } = await import('../../../shared/testing/index.ts')
  // The draw pass: a host that claims every surface, as the real layer does once its device is up.
  const DustChromeLayer = () => {
    useEffect(() => attachDrawingHost(), [])
    return null
  }
  return { dustViewportHosts, UniverseCanvas, DustChromeLayer }
})
vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))
const { DustChromeHost } = await import('../../../widgets/dust-chrome-host/index.ts')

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

function mount(
  view: 'list' | 'calendar',
  handlers: { onExit?: () => void; onViewChange?: (view: 'list' | 'calendar') => void } = {},
  withSharedHost = false,
) {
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
            onExit={handlers.onExit ?? (() => {})}
            query={{}}
            onQueryChange={() => {}}
            view={view}
            onViewChange={handlers.onViewChange ?? (() => {})}
            month="2026-05"
            onMonthChange={() => {}}
          />
          {withSharedHost && <DustChromeHost canDraw={() => true} />}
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

describe('DiaryReaderPage under the shared dust host (DIARY-5, UI-67)', () => {
  // jsdom does no hit-testing, so this pins the handlers; that the host takes no pointer is guarded
  // by the `pointer-events` assertions here and in `DustChromeHost.test.tsx`.
  it('answers the way back, the view control and a diary card while the host is mounted', async () => {
    const onExit = vi.fn()
    const onViewChange = vi.fn()
    // The shared host is the page's one host: the stand-in every other test attaches steps aside.
    release()
    const { container } = mount('list', { onExit, onViewChange }, true)
    await waitFor(() => expect(container.querySelector('.card-surface')).not.toBeNull())
    await act(async () => {})

    const host = document.querySelector<HTMLElement>('[data-dust-host="shared"]')
    expect(host).not.toBeNull()
    expect(screen.getByTestId('r3f-wrapper').style.pointerEvents).toBe('none')
    expect(host!.classList.contains('pointer-events-none')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: m.diary_reader_back() }))
    expect(onExit).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('switch', { name: new RegExp(m.calendar_view_label()) }))
    expect(onViewChange).toHaveBeenCalledWith('calendar')

    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(container.querySelector<HTMLElement>('.card-surface button')!)
    expect(screen.getByRole('dialog')).not.toBeNull()
    expect(within(screen.getByRole('dialog')).getByText(DIARY_DATE)).not.toBeNull()
  })
})
