// @vitest-environment jsdom
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useSequenceAnchorRegistry, type SequenceRect } from '@cosimosi/sequence'

import type { DemoSurface } from './demo-surface.machine.ts'
import { useDemoGuide, type DemoGuideInputs } from './use-demo-guide.ts'

const WAY_OUT = 'recall-dismiss-action'
const RECALLED: DemoSurface = { kind: 'recall', memoryId: 'm1', applied: true }
const RECT_A: SequenceRect = { x: 857, y: 674, width: 62, height: 40 }
const RECT_B: SequenceRect = { x: 600, y: 500, width: 80, height: 44 }
const GUIDE_LAYOUT = { splitRevealed: null, memoryCount: 3, engineRect: null, remeasure: () => {} }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

// The recall beat after its confirm landed: the ring's override target is the result's way out,
// and the engine's own step anchor (the closed panel's recall control) measures to nothing.
function recallWayOut(overrides: Partial<DemoGuideInputs> = {}): DemoGuideInputs {
  return {
    ...GUIDE_LAYOUT,
    beat: 'recall',
    surface: RECALLED,
    decorationStage: 'sky',
    ...overrides,
  }
}

const register = (measure: () => Promise<SequenceRect | null>, anchor = WAY_OUT) =>
  act(() => useSequenceAnchorRegistry.getState().register(anchor, { measure }))

afterEach(() => {
  cleanup()
  useSequenceAnchorRegistry.getState().reset()
  vi.restoreAllMocks()
})

const SKY = 'ornament-row-action'
const SHAPE = 'ornament-shape-action'
const ROW: SequenceRect = { x: 20, y: 450, width: 320, height: 36 }

function decorate(decorationStage: DemoGuideInputs['decorationStage']): DemoGuideInputs {
  return {
    ...GUIDE_LAYOUT,
    beat: 'ornament_taster',
    surface: { kind: 'decorating' },
    decorationStage,
  }
}

function renderCatalogue(stage: 'sky' | 'shape') {
  const { container } = render(
    <div style={{ overflowY: 'auto' }}>
      <div data-demo-decoration-stage={stage}>
        <div data-sequence-anchor={SKY}>
          <button>Sky</button>
        </div>
        <div data-sequence-anchor={SHAPE}>
          <button>Shape</button>
        </div>
      </div>
    </div>,
  )
  vi.spyOn(container.firstElementChild!, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(20, 400, 320, 200),
  )
}

function expectCue(guide: ReturnType<typeof useDemoGuide>, rect: SequenceRect | null) {
  expect(guide.guideAnchorRect).toEqual(rect)
  expect(guide.maskHole).toEqual(rect)
}

describe('guided decoration rows', () => {
  it.each([
    ['sky', SKY],
    ['shape', SHAPE],
  ] as const)(
    'follows only the visible part of the %s row as the list scrolls',
    async (stage, id) => {
      renderCatalogue(stage)
      let row = ROW
      register(async () => row, id)
      const { result } = renderHook(() => useDemoGuide(decorate(stage)))
      await waitFor(() => expectCue(result.current, ROW))

      const move = async (y: number, visible: SequenceRect | null) => {
        row = { ...ROW, y }
        await act(async () => result.current.remeasure())
        expectCue(result.current, visible)
      }
      await move(382, { ...ROW, y: 400, height: 18 })
      await move(364, null)
      await move(220, null)
      await move(600, null)
      await move(590, { ...ROW, y: 590, height: 10 })
      await move(450, ROW)
    },
  )

  it('drops a replaced row immediately and ignores late answers after removal', async () => {
    renderCatalogue('sky')
    register(async () => ROW, SKY)
    const { result } = renderHook(() => useDemoGuide(decorate('sky')))
    await waitFor(() => expectCue(result.current, ROW))
    const pending = deferred<SequenceRect>()
    register(() => pending.promise, SKY)
    expectCue(result.current, null)
    act(() => useSequenceAnchorRegistry.getState().unregister(SKY))
    await act(async () => pending.resolve(ROW))
    expectCue(result.current, null)
  })

  it('ignores a late scroll measurement from the same row', async () => {
    renderCatalogue('shape')
    const pending = deferred<SequenceRect>()
    let next = pending.promise
    register(() => next, SHAPE)
    const { result } = renderHook(() => useDemoGuide(decorate('shape')))
    next = Promise.resolve(ROW)
    await act(async () => result.current.remeasure())
    expectCue(result.current, ROW)
    await act(async () => pending.resolve({ ...ROW, y: 200 }))
    expectCue(result.current, ROW)
  })

  it('keeps preview clear and the return control outside the list when the stage changes', async () => {
    renderCatalogue('sky')
    const pending = deferred<SequenceRect>()
    register(() => pending.promise, SKY)
    register(async () => ROW, SHAPE)
    register(async () => RECT_A, 'decorate-close-action')
    const { result, rerender } = renderHook(useDemoGuide, { initialProps: decorate('sky') })
    rerender(decorate('sky-preview'))
    expectCue(result.current, null)
    rerender(decorate('shape'))
    await waitFor(() => expectCue(result.current, ROW))
    await act(async () => pending.resolve({ ...ROW, y: 410 }))
    expectCue(result.current, ROW)
    rerender(decorate('finish'))
    await waitFor(() => expectCue(result.current, RECT_A))
    rerender({ ...decorate('finish'), beat: 'freePlay' })
    expectCue(result.current, null)
  })
})

describe('useDemoGuide override target', () => {
  it('keeps the engine ring on the read button while lighting the diary too', async () => {
    const card = { x: 100, y: 80, width: 300, height: 200 }
    const read = { x: 300, y: 300, width: 80, height: 40 }
    register(async () => card, 'diary-card')
    register(async () => read, 'diary-read-action')
    const { result } = renderHook(() =>
      useDemoGuide({
        ...GUIDE_LAYOUT,
        beat: 'diary_appears',
        surface: { kind: 'writing' },
        decorationStage: 'sky',
        engineRect: read,
      }),
    )
    await waitFor(() => expect(result.current.maskHole).toEqual({ ...card, height: 260 }))
    expect(result.current.guideAnchorRect).toEqual(read)
  })

  it('resolves a target set while unregistered once its anchor registers', async () => {
    const { result } = renderHook(() => useDemoGuide(recallWayOut()))
    await act(async () => {})
    expect(result.current.guideAnchorRect).toBeNull()
    expect(result.current.maskHole).toBeNull()

    register(async () => RECT_A)

    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_A))
    expect(result.current.maskHole).toEqual(RECT_A)
  })

  it('remeasures a replaced handle and drops the replaced handle’s pending answer', async () => {
    const stale = deferred<SequenceRect | null>()
    register(() => stale.promise)
    const { result } = renderHook(() => useDemoGuide(recallWayOut()))

    register(async () => RECT_B)
    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_B))

    await act(async () => stale.resolve(RECT_A))
    expect(result.current.guideAnchorRect).toEqual(RECT_B)
    expect(result.current.maskHole).toEqual(RECT_B)
  })

  it('does not remeasure on an unchanged rerender or another anchor’s registration', async () => {
    const measure = vi.fn(async () => RECT_A)
    register(measure)
    const inputs = recallWayOut()
    const { result, rerender } = renderHook((props: DemoGuideInputs) => useDemoGuide(props), {
      initialProps: inputs,
    })
    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_A))
    const settledCalls = measure.mock.calls.length

    rerender({ ...inputs })
    act(() =>
      useSequenceAnchorRegistry
        .getState()
        .register('recall-confirm-action', { measure: async () => RECT_B }),
    )
    await act(async () => {})

    expect(measure).toHaveBeenCalledTimes(settledCalls)
    expect(result.current.guideAnchorRect).toEqual(RECT_A)
  })

  it('remeasures on the guide’s remeasure while the engine rect stays null', async () => {
    let rect = RECT_A
    const remeasure = vi.fn()
    register(async () => rect)
    const { result } = renderHook(() => useDemoGuide(recallWayOut({ remeasure })))
    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_A))

    rect = RECT_B
    act(() => result.current.remeasure())

    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_B))
    expect(result.current.maskHole).toEqual(RECT_B)
    expect(remeasure).toHaveBeenCalled()
  })

  it('clears the rect when the target unregisters, ignoring its in-flight measure', async () => {
    const pending = deferred<SequenceRect | null>()
    register(async () => RECT_A)
    const { result } = renderHook(() => useDemoGuide(recallWayOut()))
    await waitFor(() => expect(result.current.guideAnchorRect).toEqual(RECT_A))

    register(() => pending.promise)
    act(() => useSequenceAnchorRegistry.getState().unregister(WAY_OUT))
    expect(result.current.guideAnchorRect).toBeNull()

    await act(async () => pending.resolve(RECT_B))
    expect(result.current.guideAnchorRect).toBeNull()
    await waitFor(() => expect(result.current.maskHole).toBeNull())
  })

  it('writes nothing after unmount when a measure resolves late', async () => {
    const consoleError = vi.spyOn(console, 'error')
    const pending = deferred<SequenceRect | null>()
    register(() => pending.promise)
    const { result, unmount } = renderHook(() => useDemoGuide(recallWayOut()))
    const beforeUnmount = result.current

    unmount()
    await act(async () => pending.resolve(RECT_A))

    expect(result.current).toBe(beforeUnmount)
    expect(result.current.guideAnchorRect).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
  })
})
