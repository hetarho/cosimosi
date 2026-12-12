// @vitest-environment jsdom
import { _roots } from '@react-three/fiber'
import { act, cleanup, render } from '@testing-library/react'
import { createElement, StrictMode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { FrameTick } from '../layers/FrameTick.tsx'
import { UniverseCanvas } from './UniverseCanvas.tsx'

// Keep Canvas, its configure order and R3F's shared animation loop real. Only the GPU and
// the DOM measurements need stand-ins.
vi.mock('three/webgpu', () => ({
  NoToneMapping: 0,
  LinearToneMapping: 1,
  ReinhardToneMapping: 2,
  CineonToneMapping: 3,
  ACESFilmicToneMapping: 4,
  AgXToneMapping: 6,
  NeutralToneMapping: 7,
  WebGPURenderer: class {
    readonly domElement: HTMLCanvasElement
    readonly xr = { isPresenting: false, addEventListener() {}, removeEventListener() {} }
    readonly render = vi.fn()
    readonly dispose = vi.fn()
    constructor({ canvas }: { canvas: HTMLCanvasElement }) {
      this.domElement = canvas
    }
    async init() {}
    setClearColor() {}
    setSize() {}
    setPixelRatio() {}
  },
}))

afterEach(async () => {
  cleanup()
  await act(async () => {})
  vi.runOnlyPendingTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('drops a pending frame only on the parked root and still accepts manual advances', async () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  const bounds = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 640, 360))
  const ticks = vi.fn<(dt: number) => void>()
  const peerTicks = vi.fn()
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const host = (active: boolean, onFrame = ticks) =>
    createElement(
      StrictMode,
      null,
      createElement(UniverseCanvas, { active, children: createElement(FrameTick, { onFrame }) }),
    )
  const view = render(host(true))
  const peer = render(host(true, peerTicks))
  await act(async () => {
    window.dispatchEvent(new Event('resize'))
  })
  expect(warning.mock.calls).toEqual(
    Array(2).fill([
      'THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.',
    ]),
  )
  warning.mockRestore()
  vi.advanceTimersByTime(1024)
  const canvas = view.container.querySelector('canvas')!
  const store = _roots.get(canvas)!.store
  const { gl, scene } = store.getState()
  expect(ticks).toHaveBeenCalled()
  expect(peerTicks).toHaveBeenCalled()

  for (const width of [720, 800, 0]) {
    ticks.mockClear()
    peerTicks.mockClear()
    vi.mocked(gl.render).mockClear()
    bounds.mockReturnValue(new DOMRect(0, 0, width, 360))
    store.getState().invalidate(3)
    expect(store.getState().internal.frames).toBeGreaterThan(0)
    await act(async () => {
      window.dispatchEvent(new Event('resize'))
      view.rerender(host(false))
    })
    // A zero-width container skips Canvas.configure until it is measured again.
    if (width) expect(store.getState().size.width).toBe(width)
    expect(store.getState().frameloop).toBe('never')
    vi.advanceTimersByTime(5000)
    expect(ticks).not.toHaveBeenCalled()
    expect(gl.render).not.toHaveBeenCalled()
    expect(peerTicks).toHaveBeenCalled()

    store.getState().advance(0.125)
    expect(ticks).toHaveBeenCalledExactlyOnceWith(0.125)
    ticks.mockClear()
    bounds.mockReturnValue(new DOMRect(0, 0, 640, 360))
    await act(async () => {
      window.dispatchEvent(new Event('resize'))
      view.rerender(host(true))
    })
    vi.advanceTimersToNextFrame()
    expect(ticks).toHaveBeenCalledOnce()
    expect(ticks.mock.calls[0]![0]).toBeLessThan(0.1)
    expect(store.getState().gl).toBe(gl)
    expect(store.getState().scene).toBe(scene)
  }
  await act(async () => view.unmount())
  vi.advanceTimersByTime(500)
  expect(_roots.has(canvas)).toBe(false)
  expect(gl.dispose).toHaveBeenCalledOnce()
  expect(ticks).toHaveBeenCalledOnce()
  peer.unmount()
})
