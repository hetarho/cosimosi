import { describe, expect, it } from 'vitest'

import { COORDINATE_STRIDE } from '@cosimosi/3d-renderer'

import {
  advanceStarAppearance,
  createStarAppearance,
  drawableStarSlots,
  reconcileStarAppearance,
  type StarAppearance,
} from './star-appearance.ts'

const FRAME = 1 / 60

/** A hydrated state holding fresh births `ids`, every scale at its initial (zero) progress. */
function births(ids: readonly string[], targets: readonly number[]) {
  const state = createStarAppearance()
  reconcileStarAppearance(state, [], [], new Float32Array(), false)
  const scales = new Float32Array(ids.length)
  reconcileStarAppearance(state, ids, targets, scales, false)
  return { state, scales }
}

/** Frames until entry `index` finishes its ease (progress 1), stepping `drawable` slots. */
function framesToSettle(
  state: StarAppearance,
  targets: readonly number[],
  scales: Float32Array,
  index: number,
  drawable = Number.POSITIVE_INFINITY,
): number {
  let frames = 0
  while ((state.progress.get(state.ids[index]!) ?? 1) < 1) {
    advanceStarAppearance(state, FRAME, targets, scales, false, drawable)
    frames++
    if (frames > 1000) throw new Error('ease never settled')
  }
  return frames
}

describe('drawable star slots', () => {
  const slot = COORDINATE_STRIDE

  it('counts the leading slots whose last component falls inside the buffer', () => {
    expect(drawableStarSlots(2 * slot - 1, 0, 4)).toBe(1)
    expect(drawableStarSlots(2 * slot, 0, 4)).toBe(2)
    expect(drawableStarSlots(2 * slot + 1, 0, 4)).toBe(2)
  })

  it('offsets by the first node index', () => {
    expect(drawableStarSlots(5 * slot - 1, 3, 4)).toBe(1)
    expect(drawableStarSlots(5 * slot, 3, 4)).toBe(2)
    expect(drawableStarSlots(5 * slot + 1, 3, 4)).toBe(2)
    expect(drawableStarSlots(3 * slot, 3, 4)).toBe(0)
  })

  it('draws nothing from an empty or missing buffer and everything from a long one', () => {
    expect(drawableStarSlots(0, 0, 4)).toBe(0)
    expect(drawableStarSlots(undefined, 0, 4)).toBe(0)
    expect(drawableStarSlots(100 * slot, 2, 4)).toBe(4)
    expect(drawableStarSlots(100 * slot, 2, 0)).toBe(0)
  })
})

describe('memory appearance', () => {
  it('settles a fetched history after a loading frame and animates a pending local birth', () => {
    const state = createStarAppearance()
    reconcileStarAppearance(state, [], [], new Float32Array(), false, new Set())
    const scales = new Float32Array(2)
    reconcileStarAppearance(state, ['history', 'local'], [2, 3], scales, false, new Set(['local']))
    expect([...scales]).toEqual([2, 0])
  })
  it('hydrates existing memories silently and reveals only a new birth', () => {
    const state = createStarAppearance()
    const initial = new Float32Array(1)
    reconcileStarAppearance(state, ['old'], [2], initial, false)
    expect([...initial]).toEqual([2])
    const scales = new Float32Array(2)
    reconcileStarAppearance(state, ['old', 'new'], [2, 3], scales, false)
    expect([...scales]).toEqual([2, 0])
    expect(advanceStarAppearance(state, 5, [2, 3], scales, true)).toBe(false)
    expect([...scales]).toEqual([2, 0])
    let previous = 0
    for (let frame = 0; frame < 40; frame++) {
      advanceStarAppearance(state, 0.05, [2, 3], scales)
      expect(scales[0]).toBe(2)
      expect(scales[1]).toBeGreaterThanOrEqual(previous)
      expect(scales[1]).toBeLessThanOrEqual(3)
      previous = scales[1]!
    }
    expect([...scales]).toEqual([2, 3])
    expect(advanceStarAppearance(state, 0.05, [2, 3], scales)).toBe(false)
  })

  it('does not replay a birth on a channel update and honors reduced motion mid-flight', () => {
    const state = createStarAppearance()
    reconcileStarAppearance(state, [], [], new Float32Array(), false)
    const scales = new Float32Array(1)
    reconcileStarAppearance(state, ['new'], [2], scales, false)
    advanceStarAppearance(state, 0.05, [2], scales)
    const progress = scales[0]
    reconcileStarAppearance(state, ['new'], [2], scales, false)
    expect(scales[0]).toBe(progress)
    reconcileStarAppearance(state, ['new'], [4], scales, true)
    expect([...scales]).toEqual([4])
    expect(advanceStarAppearance(state, 0.05, [4], scales)).toBe(false)
  })

  it('holds a birth whose slot has no coordinate and then runs its whole ease', () => {
    const targets = [2]
    const { state, scales } = births(['new'], targets)
    for (let frame = 0; frame < 120; frame++) {
      expect(advanceStarAppearance(state, FRAME, targets, scales, false, 0)).toBe(false)
      expect(scales[0]).toBe(0)
      expect(state.progress.get('new')).toBe(-0)
      expect(state.active).toBe(true)
    }
    const reference = births(['new'], targets)
    const expected = framesToSettle(reference.state, targets, reference.scales, 0)

    // 0.6 s waited, but the first scale drawn is one step into the ease: about 0.00068 of the
    // target (≈ 0.0014 here), where stepping through the wait would have drawn about 0.57.
    expect(advanceStarAppearance(state, FRAME, targets, scales, false, 1)).toBe(true)
    const first = scales[0]! / targets[0]!
    expect(first).toBeCloseTo(0.000_681_7, 6)
    expect(first).toBeLessThan(0.01)
    expect(1 + framesToSettle(state, targets, scales, 0, 1)).toBe(expected)
  })

  it('settles a drawable birth while a staggered one waits for its slot', () => {
    const targets = [2, 3]
    const { state, scales } = births(['a', 'b'], targets)
    const reference = births(['a', 'b'], targets)
    const expected = framesToSettle(reference.state, targets, reference.scales, 1)

    framesToSettle(state, targets, scales, 0, 1)
    expect(scales[1]).toBe(0)
    const waiting = state.progress.get('b')
    for (let frame = 0; frame < 30; frame++) {
      expect(advanceStarAppearance(state, FRAME, targets, scales, false, 1)).toBe(false)
      expect(state.active).toBe(true)
    }
    expect(state.progress.get('b')).toBe(waiting)
    expect(scales[1]).toBe(0)
    expect(framesToSettle(state, targets, scales, 1, 2)).toBe(expected)
    expect([...scales]).toEqual(targets)
    expect(advanceStarAppearance(state, FRAME, targets, scales, false, 2)).toBe(false)
  })

  it('holds a birth whose slot stops being drawable mid-ease and resumes where it stood', () => {
    const targets = [2]
    const { state, scales } = births(['new'], targets)
    const reference = births(['new'], targets)
    for (let frame = 0; frame < 20; frame++) {
      advanceStarAppearance(state, FRAME, targets, scales, false, 1)
      advanceStarAppearance(reference.state, FRAME, targets, reference.scales)
    }
    const held = scales[0]
    expect(held).toBeGreaterThan(0)
    for (let frame = 0; frame < 30; frame++) {
      expect(advanceStarAppearance(state, FRAME, targets, scales, false, 0)).toBe(false)
      expect(scales[0]).toBe(held)
    }
    advanceStarAppearance(state, FRAME, targets, scales, false, 1)
    advanceStarAppearance(reference.state, FRAME, targets, reference.scales)
    expect(scales[0]).toBe(reference.scales[0])
  })
})
