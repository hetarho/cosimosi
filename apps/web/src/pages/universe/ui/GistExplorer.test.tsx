// @vitest-environment jsdom
import { useLayoutEffect } from 'react'
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { tickFlight, useEpisodicMemoryStore, projectFlight } from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit, type SceneAssembly } from '@cosimosi/universe-render'
import { m, moodLabel } from '../../../shared/i18n/index.ts'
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

it('cycles through the chosen mood in arrival order and starts over on a new visit', () => {
  set(data)
  render(<Host />)
  const joy = m.inner_sky_next_mood({ mood: moodLabel('JOY') })
  expect(screen.queryByRole('group', { name: m.inner_sky_colors() })).toBeNull()
  click(m.inner_sky_enter())
  const f = sky.flight!
  const order = [...f.map.order]
  const positions = f.map.positions.slice()
  click(joy)
  frame()
  expect(sky.focus).toBe(order[0])
  expect(f.leg).toBeNull()
  expect(screen.getByRole('button', { name: joy }).getAttribute('aria-current')).toBe('true')
  click(joy)
  frame()
  expect(sky.focus).toBe(order[1])
  click(joy)
  frame()
  expect(sky.focus).toBe(order[0])
  expect(f.map.order).toEqual(order)
  expect(f.map.positions).toEqual(positions)
  click(m.inner_sky_next())
  frame()
  expect(sky.focus).toBe(order[1])
  click(m.inner_sky_leave())
  click(m.inner_sky_enter())
  expect(sky.focus).toBe(-1)
  click(joy)
  frame()
  expect(sky.focus).toBe(order[0])
  expect(quote).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

it('flies only to published stars of the chosen colour, cancels pending picks and respects an open quote', async () => {
  const calmStar = { ...data[1], emotion: createEmotion('CALM') }
  const joy = m.inner_sky_next_mood({ mood: moodLabel('JOY') })
  const calm = m.inner_sky_next_mood({ mood: moodLabel('CALM') })
  set([data[0], calmStar])
  render(<Host />)
  click(m.inner_sky_enter())
  const f = sky.flight!
  act(() => sky.select(f.map.ids.indexOf('a')))
  click(calm)
  frame()
  expect(f.map.ids[sky.focus]).toBe('b')
  expect(sky.quote).toBeNull()
  expect(quote).not.toHaveBeenCalled()
  set([data[0]])
  expect(screen.queryByRole('button', { name: calm })).toBeNull()
  click(joy)
  frame()
  expect(f.map.ids[sky.focus]).toBe('a')
  act(() => sky.navigateTo(f.map.ids.indexOf('b')))
  frame()
  expect(f.map.ids[sky.focus]).toBe('a')
  set([data[0], calmStar])
  fireEvent.click(screen.getByText(m.inner_sky_read()))
  frame()
  const cancel = await screen.findByRole('button', { name: m.twinkle_cost_cancel() })
  act(() => sky.navigateTo(f.map.ids.indexOf('b')))
  frame()
  expect(sky.quote).toBe('a')
  expect(f.map.ids[sky.focus]).toBe('a')
  fireEvent.click(cancel)
  frame()
  click(calm)
  frame()
  expect(f.map.ids[sky.focus]).toBe('b')
  expect(quote).toHaveBeenCalledTimes(1)
  expect(read).not.toHaveBeenCalled()
})

it('draws named SVG controls and makes the centre action navigate without reading', () => {
  set(data)
  render(<Host />)
  click(m.inner_sky_enter())
  for (const name of [
    m.inner_sky_leave(),
    m.inner_sky_previous(),
    m.inner_sky_next(),
    m.inner_sky_reset(),
    m.inner_sky_forward(),
    m.inner_sky_left(),
    m.inner_sky_right(),
    m.inner_sky_backward(),
    m.inner_sky_up(),
    m.inner_sky_down(),
  ]) {
    const icon = screen.getByRole('button', { name }).querySelector('svg[aria-hidden="true"] path')
    expect(icon).not.toBeNull()
  }
  fireEvent.click(screen.getByText(m.inner_sky_next()))
  expect(sky.focus).toBe(sky.flight!.map.order[0])
  click(m.inner_sky_reset())
  frame()
  expect(quote).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

it('identifies and opens a star under the pointer in a scaled comparison panel', async () => {
  set(data)
  render(<Host />)
  click(m.inner_sky_enter())
  click(m.inner_sky_next())
  frame()
  const surface = screen.getByLabelText(m.inner_sky_controls())
  surface.setPointerCapture = vi.fn()
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 50, 200, 350))
  const tap = { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 130, clientY: 225 }
  fireEvent.pointerMove(surface, tap)
  expect(surface.hasAttribute('data-star-hover')).toBe(true)
  fireEvent.pointerDown(surface, tap)
  fireEvent.pointerUp(surface, tap)
  frame()
  const cancel = await screen.findByRole('button', { name: m.twinkle_cost_cancel() })
  expect(quote).toHaveBeenCalledTimes(1)
  expect(read).not.toHaveBeenCalled()
  fireEvent.click(cancel)
  click(m.inner_sky_leave())
  expect(sky.flight).toBeNull()
})
