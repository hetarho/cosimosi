import { describe, expect, it } from 'vitest'

import { ringLinePositions } from './RingLines.tsx'

describe('ring lines', () => {
  it('draws every ring at one radius around its own centre, across the given axis', () => {
    const centers = new Float32Array([0, 0, -10, 0, 0, -25])
    const positions = ringLinePositions(centers, 6, [0, 0, 1], 24)
    expect(positions).toHaveLength(2 * 24 * 6)
    for (let i = 0; i < positions.length; i += 3) {
      const ring = i < positions.length / 2 ? 0 : 1
      const z = centers[ring * 3 + 2]!
      expect(positions[i + 2]).toBeCloseTo(z)
      expect(Math.hypot(positions[i]!, positions[i + 1]!)).toBeCloseTo(6)
    }
  })

  it('has nothing to draw for no ring', () => {
    expect(ringLinePositions(new Float32Array(0), 6, [0, 0, 1], 24)).toHaveLength(0)
  })
})
