import { describe, expect, it, vi } from 'vitest'

import { createNodePickGesture } from './node-pick-gesture.ts'

function mount(target: EventTarget = Object.assign(new EventTarget(), { ownerDocument: {} })) {
  const gesture = createNodePickGesture()
  const add = vi.spyOn(target, 'addEventListener')
  const remove = vi.spyOn(target, 'removeEventListener')
  function send(type: string, x = 0, y = 0, id = 1, primary = true) {
    const nativeEvent = Object.assign(new Event(type), {
      offsetX: x + 40,
      offsetY: y + 70,
      pointerId: id,
      isPrimary: primary,
    })
    target.dispatchEvent(nativeEvent)
    if (type === 'pointerdown') gesture.onPointerDown({ nativeEvent })
    return nativeEvent
  }
  const click = (delta = 0, id = 1, detail = 1) =>
    gesture.allows({
      nativeEvent: Object.assign(new Event('click'), { pointerId: id, detail }),
      delta,
    })
  const double = () =>
    gesture.allows({ nativeEvent: Object.assign(new Event('dblclick'), { detail: 2 }), delta: 0 })
  return { gesture, send, click, double, add, remove }
}

describe('node pick gestures', () => {
  it.each([
    [0, 0, true],
    [1, 2, true],
    [2.4, 0, true],
    [2.5, 0, false],
    [2, 2, false],
    [0, -9, false],
  ] as const)('uses rounded CSS distance at release (%s, %s)', (x, y, expected) => {
    const { send, click, double } = mount()
    send('pointerdown')
    send('pointerup', x, y)
    send('lostpointercapture')
    expect(click()).toBe(expected)
    expect(double()).toBe(expected)
  })

  it('checks the R3F click delta too, keeping a rejected first touch out of a double click', () => {
    const { send, click, double } = mount()
    send('pointerdown')
    send('pointerup')
    expect(click(9)).toBe(false)
    send('pointerdown')
    send('pointerup')
    expect(click(0, 1, 2)).toBe(true)
    expect(double()).toBe(false)
    send('pointerdown')
    send('pointerup')
    expect(click()).toBe(true)
    expect(double()).toBe(true)
  })

  it('keeps the first focus but suppresses both events for a drag back on the second press', () => {
    const { send, click, double, add, remove } = mount()
    send('pointerdown')
    send('pointerup')
    expect(click()).toBe(true)
    send('pointerdown')
    send('pointermove', 30)
    expect(remove.mock.calls).toEqual(add.mock.calls)
    send('pointermove')
    send('pointerup')
    expect(click(0, 1, 2)).toBe(false)
    expect(double()).toBe(false)
    expect(click(500, -1, 0)).toBe(true)
  })

  it('ignores unrelated pointer movement and termination, and checks the click owner', () => {
    const { send, click } = mount()
    send('pointerdown')
    send('pointermove', 30, 0, 3)
    send('pointerup', 30, 0, 3)
    send('pointercancel', 0, 0, 3)
    expect(click()).toBe(false)
    send('pointerup')
    expect(click(0, 3)).toBe(false)
    expect(click()).toBe(true)
  })

  it.each(['pointercancel', 'lostpointercapture', 'pointerleave'])(
    'releases the observation on %s and accepts a fresh press',
    (type) => {
      const { send, click, add, remove } = mount()
      send('pointerdown')
      send(type)
      expect(remove.mock.calls).toEqual(add.mock.calls)
      send('pointerup')
      expect(click()).toBe(false)
      send('pointerdown')
      send('pointerup')
      expect(click()).toBe(true)
    },
  )

  it('cancels both pinch contacts even when the other finger misses the star', () => {
    const { gesture, send, click } = mount()
    const first = send('pointerdown')
    first.target!.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 2 }))
    send('pointerup')
    expect(click()).toBe(false)
    send('pointerdown', 0, 0, 2, false)
    send('pointerup', 0, 0, 2)
    expect(click(0, 2)).toBe(false)
    gesture.cancel()
    send('pointerdown', 0, 0, 3)
    send('pointerup', 0, 0, 3)
    expect(click(0, 3)).toBe(true)
  })

  it('shares the pressed event among overlapping hits and tears down once', () => {
    const { gesture, send, add, remove } = mount()
    const nativeEvent = send('pointerdown')
    const count = add.mock.calls.length
    expect(count).toBeGreaterThan(0)
    gesture.onPointerDown({ nativeEvent })
    expect(add).toHaveBeenCalledTimes(count)
    gesture.cancel()
    gesture.cancel()
    expect(remove.mock.calls).toEqual(add.mock.calls)
  })

  it('leaves a native listener shim without an owner document untouched', () => {
    const { send, click, add } = mount(new EventTarget())
    send('pointerdown')
    expect(add).not.toHaveBeenCalled()
    expect(click(30)).toBe(true)
  })
})
