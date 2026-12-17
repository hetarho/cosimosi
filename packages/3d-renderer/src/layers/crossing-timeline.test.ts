import { describe, expect, it } from 'vitest'

import { CROSSING_SWAP_AT, createCrossingSample, sampleCrossing } from './crossing-timeline.ts'

const at = (t: number, direction: 'in' | 'out') =>
  sampleCrossing(t, direction, createCrossingSample())

describe('crossing through the light', () => {
  it('goes in: outside pose → into the light → swap under full light → inside pose', () => {
    const start = at(0, 'in')
    expect(start).toMatchObject({
      leg: 'outside',
      outsideMix: 0,
      veil: 0,
      spread: 0,
      swapped: false,
    })
    const swap = at(CROSSING_SWAP_AT, 'in')
    expect(swap).toMatchObject({ leg: 'inside', insideMix: 1, veil: 1, spread: 0, swapped: true })
    expect(at(CROSSING_SWAP_AT - 1e-6, 'in').outsideMix).toBeCloseTo(1)
    expect(at(CROSSING_SWAP_AT - 1e-6, 'in').veil).toBeCloseTo(1)
    const end = at(1, 'in')
    expect(end).toMatchObject({ leg: 'inside', insideMix: 0, veil: 0, spread: 1, done: true })
  })

  it('comes out as the mirror image, gathering the bodies before the light closes', () => {
    expect(at(0, 'out')).toMatchObject({ leg: 'inside', insideMix: 0, veil: 0, spread: 1 })
    const beforeSwap = at(CROSSING_SWAP_AT - 1e-6, 'out')
    expect(beforeSwap.spread).toBe(0)
    expect(beforeSwap.veil).toBeCloseTo(1)
    expect(at(CROSSING_SWAP_AT, 'out')).toMatchObject({ leg: 'outside', outsideMix: 1, veil: 1 })
    expect(at(1, 'out')).toMatchObject({ leg: 'outside', outsideMix: 0, veil: 0, done: true })
  })

  it('only moves forward: each leg is monotone, and the light never dips before the swap', () => {
    let previous = at(0, 'in')
    for (let i = 1; i <= 100; i++) {
      const sample = at(i / 100, 'in')
      if (sample.leg === previous.leg && sample.leg === 'outside')
        expect(sample.outsideMix).toBeGreaterThanOrEqual(previous.outsideMix)
      if (sample.leg === previous.leg && sample.leg === 'inside')
        expect(sample.insideMix).toBeLessThanOrEqual(previous.insideMix)
      if (!sample.swapped) expect(sample.veil).toBeGreaterThanOrEqual(previous.veil)
      expect(sample.spread).toBeGreaterThanOrEqual(previous.spread)
      previous = { ...sample }
    }
  })
})
