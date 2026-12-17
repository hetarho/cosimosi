import { describe, expect, it } from 'vitest'

import { webDustGlow } from './WebDust.tsx'

// VIS-53 / VIS-7: the web dust's light, measured on the CPU mirror of the twinkle its
// material builds. Placement belongs to `generateLatentWeb`; this layer decides only how a grain is
// lit and that it draws behind every body (renderOrder −1, no depth, pinned in `WebDust.test.ts`).

const SAMPLE_SECONDS = 60
const SAMPLE_STEP = 0.25
const GOLDEN = 0.618033988749895

function sampleGlow(count: number, softness: number) {
  let peak = 0
  let sum = 0
  let samples = 0
  let trough = 1
  let weakestPeak = 1
  for (let index = 0; index < count; index++) {
    // The web seeds its grains on the golden ratio, so the sample does the same.
    const seed = (index * GOLDEN) % 1
    let grainPeak = 0
    for (let time = 0; time < SAMPLE_SECONDS; time += SAMPLE_STEP) {
      const glow = webDustGlow(seed, time, softness)
      peak = Math.max(peak, glow)
      grainPeak = Math.max(grainPeak, glow)
      trough = Math.min(trough, glow)
      sum += glow
      samples++
    }
    weakestPeak = Math.min(weakestPeak, grainPeak)
  }
  return { peak, mean: sum / samples, trough, weakestPeak }
}

describe('web dust light', () => {
  it('sparks the dust: full at the peak, most of the time well under it, every grain sparking', () => {
    const glow = sampleGlow(2000, 0)
    expect(glow.peak).toBeLessThanOrEqual(1)
    expect(glow.peak).toBeGreaterThan(0.99)
    expect(glow.trough).toBeCloseTo(0.45, 2)
    expect(glow.mean).toBeCloseTo(0.648, 3)
    // Every grain reaches a spark within the sampled minute: no grain is stuck dim.
    expect(glow.weakestPeak).toBeGreaterThan(0.95)
  })

  it('breathes a knot’s glow shallowly and under half the dust’s peak', () => {
    const glow = sampleGlow(500, 1)
    expect(glow.peak).toBeLessThanOrEqual(0.45)
    expect(glow.trough).toBeCloseTo(0.369, 3)
    expect(glow.mean).toBeCloseTo(0.398, 3)
  })

  it('never lights a grain past full, on any platform clock', () => {
    for (let index = 0; index < 200; index++) {
      for (const time of [0, 1.7, 12.5, 600, 86_400]) {
        const glow = webDustGlow((index * GOLDEN) % 1, time)
        expect(glow).toBeGreaterThan(0)
        expect(glow).toBeLessThanOrEqual(1)
      }
    }
  })
})
