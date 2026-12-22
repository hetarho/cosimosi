import { describe, expect, it } from 'vitest'

import { SPOTLIGHT_FADE_LAMBDA } from '@cosimosi/universe/scene'

import {
  ARRIVAL_LIGHT_MAX_STEP_SECONDS,
  ARRIVAL_LIGHT_SETTLE_SECONDS,
  accumulateArrivalLight,
  arrivalLightGain,
  createArrivalLight,
  stepArrivalLight,
} from './arrival-light.ts'

describe('arrivalLightGain', () => {
  it('starts exactly dark, rises monotonically, never passes 1 and is exactly 1 from the settle on', () => {
    expect(arrivalLightGain(0)).toBe(0)
    let previous = 0
    for (let t = 0; t <= ARRIVAL_LIGHT_SETTLE_SECONDS + 1; t += 1 / 240) {
      const gain = arrivalLightGain(t)
      expect(gain).toBeGreaterThanOrEqual(previous)
      expect(gain).toBeLessThanOrEqual(1)
      if (t >= ARRIVAL_LIGHT_SETTLE_SECONDS) expect(gain).toBe(1)
      previous = gain
    }
    expect(arrivalLightGain(ARRIVAL_LIGHT_SETTLE_SECONDS)).toBe(1)
    expect(arrivalLightGain(ARRIVAL_LIGHT_SETTLE_SECONDS * 0.999)).toBeLessThan(1)
    expect(arrivalLightGain(1e6)).toBe(1)
  })

  it('reaches 95% and settles at the times the result records', () => {
    const to95 = Math.log(20) / SPOTLIGHT_FADE_LAMBDA
    expect(arrivalLightGain(to95)).toBeCloseTo(0.95, 12)
    // λ = 3.4 (`rendering.spotlight_fade_lambda`): 95% at ≈0.881 s, settled at ≈2.032 s.
    expect(to95).toBeCloseTo(0.8811, 4)
    expect(ARRIVAL_LIGHT_SETTLE_SECONDS).toBeCloseTo(2.0317, 4)
  })

  it('is fully lit at every elapsed time under reduced motion', () => {
    for (const t of [0, 1 / 60, 0.5, ARRIVAL_LIGHT_SETTLE_SECONDS, 10]) {
      expect(arrivalLightGain(t, true)).toBe(1)
    }
  })
})

describe('accumulateArrivalLight', () => {
  it('gives the same gain for the same accumulated time whatever frame sizes summed to it', () => {
    const sum = (deltas: readonly number[]) => deltas.reduce(accumulateArrivalLight, 0)
    // 0.5 s three ways: 1/30 steps, 1/60 steps, and a mix of 1/120 and 1/40 steps.
    const a = sum(Array.from({ length: 15 }, () => 1 / 30))
    const b = sum(Array.from({ length: 30 }, () => 1 / 60))
    const c = sum(Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 1 / 120 : 1 / 40)))
    expect(a).toBeCloseTo(0.5, 12)
    expect(b).toBeCloseTo(0.5, 12)
    expect(c).toBeCloseTo(0.5, 12)
    expect(arrivalLightGain(b)).toBeCloseTo(arrivalLightGain(a), 12)
    expect(arrivalLightGain(c)).toBeCloseTo(arrivalLightGain(a), 12)
  })

  it('adds 1/30 s for one very long frame and no more', () => {
    expect(accumulateArrivalLight(0, 5)).toBe(ARRIVAL_LIGHT_MAX_STEP_SECONDS)
    expect(accumulateArrivalLight(0.25, 1)).toBe(0.25 + 1 / 30)
    expect(accumulateArrivalLight(0, 1 / 60)).toBe(1 / 60)
  })
})

describe('stepArrivalLight', () => {
  it('applies the gain of the frames before the current one, so the mounting frame is dark', () => {
    const light = createArrivalLight(false)
    expect(light.gain).toBe(0)
    stepArrivalLight(light, 2, false) // a compile hitch on the mounting frame
    expect(light.gain).toBe(0)
    stepArrivalLight(light, 1 / 60, false)
    expect(light.gain).toBe(1 - Math.exp(-SPOTLIGHT_FADE_LAMBDA / 30))
    stepArrivalLight(light, 1 / 60, false)
    expect(light.gain).toBe(1 - Math.exp(-SPOTLIGHT_FADE_LAMBDA * (1 / 30 + 1 / 60)))
  })

  it('stays at 1 once settled, even if reduced motion is switched off afterwards', () => {
    const light = createArrivalLight(true)
    expect(light.gain).toBe(1)
    stepArrivalLight(light, 1 / 60, false)
    expect(light.gain).toBe(1)
    expect(light.elapsed).toBe(0)
  })
})
