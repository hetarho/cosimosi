import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { latentMoteGlow } from './LatentField.tsx'

// VIS-53 / VIS-7: the latent field's light, measured on the CPU mirror of the glow its material
// builds. The field's placement belongs to `generateLatentField` (VIS-7: it fills the hippocampus
// lens); this layer decides only how it is lit and that it draws behind every body (renderOrder −1,
// no depth test or write, pinned in `LatentField.test.ts`).

const SAMPLE_SECONDS = 60
const SAMPLE_STEP = 0.25

function sampleGlow(count: number) {
  let peak = 0
  let sum = 0
  let samples = 0
  let trough = 1
  let weakestPeak = 1
  for (let index = 0; index < count; index++) {
    let motePeak = 0
    for (let time = 0; time < SAMPLE_SECONDS; time += SAMPLE_STEP) {
      const glow = latentMoteGlow(index, time)
      peak = Math.max(peak, glow)
      motePeak = Math.max(motePeak, glow)
      trough = Math.min(trough, glow)
      sum += glow
      samples++
    }
    weakestPeak = Math.min(weakestPeak, motePeak)
  }
  return { peak, mean: sum / samples, trough, weakestPeak }
}

describe('latent field light', () => {
  it('pins the twinkle scalar over the web field: clamped peak, mean and trough', () => {
    const glow = sampleGlow(VALUES.rendering.latentStarCount)
    expect(glow.peak).toBe(1)
    expect(glow.mean).toBeCloseTo(0.554, 3)
    expect(glow.trough).toBeCloseTo(0.051, 3)
    // Every mote reaches a spark within the sampled minute: no mote is stuck dim.
    expect(glow.weakestPeak).toBeGreaterThan(0.95)
  })

  it('gives the mobile field the same light at its own count', () => {
    const glow = sampleGlow(VALUES.rendering.latentStarCountMobile)
    expect(glow.peak).toBe(1)
    expect(glow.mean).toBeCloseTo(0.554, 2)
    expect(glow.trough).toBeGreaterThan(0.05)
  })

  it('never lights a mote past full, on any platform clock', () => {
    for (let index = 0; index < 200; index++) {
      for (const time of [0, 1.7, 12.5, 600, 86_400]) {
        const glow = latentMoteGlow(index, time)
        expect(glow).toBeGreaterThan(0)
        expect(glow).toBeLessThanOrEqual(1)
      }
    }
  })
})
