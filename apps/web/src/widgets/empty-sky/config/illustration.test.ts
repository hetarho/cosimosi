import { describe, expect, it } from 'vitest'

import { DEFAULT_SKY_EFFECT, resolveSkyEffect } from '@cosimosi/3d-renderer'

import {
  EMPTY_SKY_LATENT_DRIFT,
  EMPTY_SKY_MOODS,
  EMPTY_SKY_PACE_FLOOR,
  EMPTY_SKY_RATE,
  EMPTY_SKY_WEIGHTS,
} from './illustration.ts'
// `?raw`: the module is judged as written, through the same bundler the app uses.
import illustrationSource from './illustration.ts?raw'

// The empty sky's canvas looks down -Z (no camera controls, MKT-20), so the frame centre sits on -Z.
const VIEW: readonly [number, number, number] = [0, 0, -1]

/** Radians per real second the wash turns past the frame centre at the public pace. */
function washTurnAtFrameCentre(): number {
  const effect = resolveSkyEffect(DEFAULT_SKY_EFFECT)
  const spin = 'spin' in effect ? effect.spin : undefined
  if (spin === undefined) return 0
  const [x, y, z] = spin.axis
  const length = Math.hypot(x, y, z)
  // |axis x view| for unit vectors is the sine of the angle between them.
  const cross = Math.hypot(
    y * VIEW[2] - z * VIEW[1],
    z * VIEW[0] - x * VIEW[2],
    x * VIEW[1] - y * VIEW[0],
  )
  return spin.rate * EMPTY_SKY_RATE * (cross / length)
}

describe('the public pace', () => {
  it('turns the wash past the frame centre fast enough to see and slow enough to read over', () => {
    const turn = washTurnAtFrameCentre()
    expect(turn).toBeGreaterThanOrEqual(EMPTY_SKY_PACE_FLOOR.washTurn)
    expect(turn).toBeLessThanOrEqual(EMPTY_SKY_PACE_FLOOR.washTurnCeiling)
  })

  it('carries the near latent points at least as far as their floor', () => {
    expect(EMPTY_SKY_LATENT_DRIFT).toBeGreaterThanOrEqual(EMPTY_SKY_PACE_FLOOR.latentDrift)
  })

  it('speeds a drift only: plain numbers, with no memory, strength or decay behind them', () => {
    for (const pace of [EMPTY_SKY_RATE, EMPTY_SKY_LATENT_DRIFT]) {
      expect(typeof pace).toBe('number')
      expect(Number.isFinite(pace) && pace > 1).toBe(true)
    }
    // The ramp is authored content: every mood it names carries an authored weight.
    for (const mood of EMPTY_SKY_MOODS) expect(EMPTY_SKY_WEIGHTS[mood]).toBeGreaterThan(0)
    // The pace cannot read a memory, a strength or a decay: the module's only import is a type.
    const imports = illustrationSource.split('\n').filter((line) => /^import\b/.test(line))
    expect(imports).toEqual(["import type { Mood } from '@cosimosi/emotion'"])
  })
})
