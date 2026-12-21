// @vitest-environment jsdom
import { useLayoutEffect } from 'react'
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  tickFlight,
  useAdvanceAnnouncementStore,
  useAdvanceSweepStore,
  useEpisodicMemoryStore,
  projectFlight,
} from '@cosimosi/universe'
import { SURFACE_PANEL_ATTR } from '@cosimosi/ui'
import { useInnerSky, type InnerSkyVisit, type SceneAssembly } from '@cosimosi/universe-render'
import { m } from '../../../shared/i18n/index.ts'
import { GistExplorer } from '../../../features/explore-gists/index.ts'
import { GistViewSheet } from '../../../widgets/star-detail/index.ts'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryService, TwinkleService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'

const data = ['a', 'b'].map(
  (id, i) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.3 + i * 0.2,
      recallCount: 0,
    }) as EpisodicMemory,
)
const scene = {
  bridge: { coordinates: { current: new Float32Array([1, 0, 0, 0, 1, 2]) } },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1 } },
} as unknown as SceneAssembly
const read = vi.fn(() => ({ text: 'only after confirmation' }))
const quote = vi.fn(() => ({ covered: true }))
const transport = createRouterTransport(({ service }) => {
  service(MemoryService, { viewSemantic: read })
  service(TwinkleService, { quoteSpend: quote })
})
const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
let sky: InnerSkyVisit
function Host({ loading = false }) {
  const current = useInnerSky(loading ? { ...scene, nodeIndex: null } : scene, 55, true)
  useLayoutEffect(() => {
    sky = current
  }, [current])
  return (
    <>
      <GistExplorer visit={current} />
      {current.quote && (
        <TransportProvider transport={transport}>
          <QueryClientProvider client={client}>
            <ErrorToastContext.Provider value={vi.fn()}>
              <GistViewSheet episodicMemoryId={current.quote} onClose={current.close} />
            </ErrorToastContext.Provider>
          </QueryClientProvider>
        </TransportProvider>
      )}
    </>
  )
}
const set = (rows: EpisodicMemory[]) => act(() => useEpisodicMemoryStore.getState().setAll(rows))
function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}
function frame() {
  act(() => {
    const f = sky.flight!
    tickFlight(f, 0.05)
    projectFlight(f, 400, 700)
    sky.frame()
  })
}
afterEach(() => {
  cleanup()
  set([])
  useAdvanceAnnouncementStore.getState().reset()
  useAdvanceSweepStore.getState().reset()
  read.mockClear()
  quote.mockClear()
  client.clear()
})
it('shows no entrance while loading or with no published memories', () => {
  set(data)
  const wrapper = render(<Host loading />)
  expect(screen.queryByRole('button')).toBeNull()
  set([])
  set([{ ...data[0], semanticStage: 0 }])
  wrapper.rerender(<Host />)
  expect(screen.queryByRole('button')).toBeNull()
})
it('returns to a held heading on quote cancel, supports navigation and restores focus', async () => {
  set(data)
  render(<Host />)
  click(m.inner_sky_enter())
  const f = sky.flight!
  fireEvent.keyDown(window, { code: 'KeyW' })
  frame()
  fireEvent.keyUp(window, { code: 'KeyW' })
  expect(f.eye.z).toBeLessThan(42)
  const before = f.eye.z
  fireEvent.wheel(screen.getByLabelText(m.inner_sky_controls()), { deltaY: 90 })
  frame()
  expect(f.eye.z).toBeGreaterThan(before)
  const surface = screen.getByLabelText(m.inner_sky_controls())
  surface.setPointerCapture = vi.fn()
  const pointer = (pointerId: number, clientX: number) => ({
    pointerId,
    clientX,
    clientY: 50,
    button: 0,
  })
  fireEvent.pointerDown(surface, pointer(1, 30))
  fireEvent.pointerMove(surface, pointer(1, 64))
  expect(f.dragX).toBeGreaterThan(0)
  fireEvent.pointerDown(surface, pointer(2, 100))
  fireEvent.pointerMove(surface, pointer(2, 130))
  expect(f.touchPinch).toBeGreaterThan(0)
  fireEvent.pointerUp(surface, pointer(1, 64))
  fireEvent.pointerUp(surface, pointer(2, 130))
  frame()
  expect(quote).not.toHaveBeenCalled()
  click(m.inner_sky_next())
  frame()
  const chosen = sky.focus
  click(m.inner_sky_previous())
  frame()
  expect(sky.focus).not.toBe(chosen)
  const eye = { ...f.eye }
  fireEvent.click(screen.getByText(m.inner_sky_read()))
  frame()
  expect(sky.quote).toBe(f.map.ids[sky.focus])
  const cancel = await screen.findByRole('button', { name: m.twinkle_cost_cancel() })
  expect(quote.mock.calls[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ episodicMemoryId: sky.quote })]),
  )
  fireEvent.click(cancel)
  frame()
  expect(read).not.toHaveBeenCalled()
  expect(f.eye).toEqual(eye)
  click(m.inner_sky_leave())
  expect(document.activeElement).toBe(screen.getByRole('button', { name: m.inner_sky_enter() }))
})
it('removes a vanished pick and leaves an emptied sky', () => {
  set(data)
  render(<Host />)
  click(m.inner_sky_enter())
  click(m.inner_sky_next())
  frame()
  act(() => sky.pick(200, 350))
  frame()
  expect(sky.quote).toBe('b')
  set([data[0]])
  expect(sky.focus).toBe(-1)
  expect(screen.queryByRole('dialog')).toBeNull()
  set([])
  expect(sky.flight).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

it('turns the one inner-sky control from entering to leaving in place (UI-69)', () => {
  set(data)
  render(<Host />)
  const control = screen.getByRole('button', { name: m.inner_sky_enter() })
  expect(control.textContent).toContain(m.inner_sky_name())
  expect(control.textContent).toContain('2')
  fireEvent.click(control)
  expect(sky.flight).not.toBeNull()
  frame()
  const leaving = screen.getAllByRole('button', { name: m.inner_sky_leave() })
  expect(leaving).toEqual([control])
  expect(control.textContent).toBe(m.inner_sky_leave())
  expect(screen.queryByRole('heading')).toBeNull()
  expect(screen.queryByText(m.inner_sky_count({ count: 2 }))).toBeNull()
  expect(screen.queryByText(/^1 \/ /)).toBeNull()
  expect(screen.queryByText('↩')).toBeNull()
  fireEvent.click(control)
  expect(sky.flight).toBeNull()
  expect(document.activeElement).toBe(control)
  expect(control.getAttribute('aria-label')).toBe(m.inner_sky_enter())
})

it('yields flight keys and Escape to a focused dialog field, and flies without one (CONSOL-26)', () => {
  set(data)
  render(
    <>
      <Host />
      <div role="dialog" {...{ [SURFACE_PANEL_ATTR]: '' }}>
        <textarea aria-label="draft" />
      </div>
    </>,
  )
  click(m.inner_sky_enter())
  frame()
  const field = screen.getByLabelText('draft')
  field.focus()
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowLeft', 'ShiftLeft'])
    expect(fireEvent.keyDown(field, { code })).toBe(true)
  expect(sky.flight!.keys.size).toBe(0)
  fireEvent.keyDown(field, { code: 'Escape' })
  expect(sky.flight).not.toBeNull()
  field.blur()
  fireEvent.keyDown(window, { code: 'KeyW' })
  expect(sky.flight!.keys.has('KeyW')).toBe(true)
  fireEvent.keyUp(window, { code: 'KeyW' })
  fireEvent.keyDown(window, { code: 'Escape' })
  expect(sky.flight).toBeNull()
})

it('cuts outside in the commit that sees a launch announcement (TIME-19)', () => {
  set(data)
  const commits: boolean[] = []
  function Probe() {
    const visit = useInnerSky(scene, 55, false)
    useLayoutEffect(() => {
      sky = visit
      commits.push(useAdvanceAnnouncementStore.getState().pending !== null && !!visit.flight)
    })
    return null
  }
  render(<Probe />)
  act(() => sky.enter())
  expect(sky.flight).not.toBeNull()
  act(() =>
    useAdvanceAnnouncementStore.getState().announce({
      interval: { previous: '2026-06-01', current: '2026-06-03' },
      revealNeuronIds: [],
    }),
  )
  expect(sky.flight).toBeNull()
  expect(sky.phase).toBe('outside')
  expect(commits).not.toContain(true)
  act(() => sky.enter())
  expect(sky.flight).toBeNull()
  act(() => useAdvanceAnnouncementStore.getState().reset())
  act(() => useAdvanceSweepStore.getState().begin('2026-06-01'))
  act(() => sky.enter())
  expect(sky.flight).toBeNull()
})
