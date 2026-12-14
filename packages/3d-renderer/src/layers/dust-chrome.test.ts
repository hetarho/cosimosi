import { describe, expect, it } from 'vitest'

import {
  DUST_CHROME_CEILING,
  DUST_ENTER_MS,
  DUST_LEAVE_MS,
  DUST_POINT_STRIDE,
  DustChromeSim,
  allotDust,
  dustRequest,
  rimPerimeter,
  rimPoint,
  type DustChromeRect,
  type DustFrameSurface,
} from './dust-chrome.ts'

const panel: DustChromeRect = { x: 100, y: 50, width: 400, height: 300, radii: [16, 16, 16, 16] }
const view = { width: 1280, height: 800 }

/** Distance from a point to the rounded rectangle's boundary (0 on it). */
function boundaryDistance(rect: DustChromeRect, px: number, py: number): number {
  const r = rect.radii[0]
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  const qx = Math.abs(px - cx) - (rect.width / 2 - r)
  const qy = Math.abs(py - cy) - (rect.height / 2 - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return Math.abs(outside + inside - r)
}

describe('rim geometry', () => {
  it('walks the whole boundary at uniform density, corners included', () => {
    const expected = 2 * (400 - 32) + 2 * (300 - 32) + 2 * Math.PI * 16
    expect(rimPerimeter(panel)).toBeCloseTo(expected, 6)

    const out = { x: 0, y: 0, nx: 0, ny: 0 }
    let onTop = 0
    for (let i = 0; i < 1000; i++) {
      rimPoint(panel, i / 1000, out)
      expect(boundaryDistance(panel, out.x, out.y)).toBeLessThan(1e-6)
      expect(Math.hypot(out.nx, out.ny)).toBeCloseTo(1, 6)
      if (Math.abs(out.y - panel.y) < 1e-6) onTop++
    }
    // The straight top edge is its share of the perimeter, so the walk is uniform.
    expect(onTop / 1000).toBeCloseTo((400 - 32) / expected, 1)
  })

  it('clamps radii that would overlap on a small box', () => {
    const pill: DustChromeRect = { x: 0, y: 0, width: 120, height: 40, radii: [999, 999, 999, 999] }
    expect(rimPerimeter(pill)).toBeCloseTo(2 * 80 + 2 * Math.PI * 20, 6)
  })
})

describe('allotment', () => {
  it('grants every request under the ceiling and thins all of them evenly over it', () => {
    expect(allotDust([300, 40, 12], 1536)).toEqual([300, 40, 12])
    const thinned = allotDust([1200, 600, 200], 1000)
    expect(thinned.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1000)
    expect(thinned[0]! / thinned[1]!).toBeCloseTo(2, 1)
    expect(thinned[2]).toBeGreaterThan(0)
  })

  it('bounds each kind between its floor and cap', () => {
    expect(dustRequest('tooltip', 10_000)).toBe(22)
    expect(dustRequest('panel', 10)).toBe(48)
    expect(dustRequest('panel', rimPerimeter(panel))).toBe(Math.round(rimPerimeter(panel) * 0.16))
  })
})

describe('DustChromeSim', () => {
  const open = (id: number, enteredAt: number, rect = panel): DustFrameSurface => ({
    id,
    kind: 'panel',
    scrim: false,
    enteredAt,
    leftAt: null,
    rect,
  })

  it('seats a surface on its rim after the gather and frees the slots after the scatter', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 1)
    const surface = open(1, 0)
    sim.step([surface], 0, false, view)
    const held = sim.heldBy(1)
    expect(held).toBe(dustRequest('panel', rimPerimeter(panel)))

    // Settled: every point is close to the boundary.
    sim.step([surface], DUST_ENTER_MS * 3, false, view)
    let far = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const alpha = sim.points[slot * DUST_POINT_STRIDE + 3]!
      if (alpha === 0) continue
      const x = sim.points[slot * DUST_POINT_STRIDE]!
      const y = sim.points[slot * DUST_POINT_STRIDE + 1]!
      if (boundaryDistance(panel, x, y) > 40) far++
    }
    expect(far).toBe(0)

    // Mid-gather the points are still on their way in from the sky.
    const fresh = new DustChromeSim(DUST_CHROME_CEILING, 1)
    fresh.step([surface], 0, false, view)
    fresh.step([surface], 40, false, view)
    let flying = 0
    for (let slot = 0; slot < fresh.pointCount; slot++) {
      const x = fresh.points[slot * DUST_POINT_STRIDE]!
      const y = fresh.points[slot * DUST_POINT_STRIDE + 1]!
      if (boundaryDistance(panel, x, y) > 40) flying++
    }
    expect(flying).toBeGreaterThan(held / 2)

    // Gone: the slots return to the pool and the attribute is zeroed.
    const leaving = { ...surface, leftAt: 3000 }
    sim.step([leaving], 3000 + DUST_LEAVE_MS, false, view)
    sim.step([], 3000 + DUST_LEAVE_MS + 1, false, view)
    expect(sim.heldBy(1)).toBe(0)
    expect(sim.pointCount).toBe(0)
  })

  it('shares the ceiling without dropping a surface, and reduced motion seats points at once', () => {
    const sim = new DustChromeSim(100, 2)
    const a = open(1, 0)
    const b = open(2, 0, { ...panel, x: 600 })
    sim.step([a, b], 0, true, view)
    expect(sim.heldBy(1) + sim.heldBy(2)).toBeLessThanOrEqual(100)
    expect(sim.heldBy(1)).toBeGreaterThan(0)
    expect(sim.heldBy(2)).toBeGreaterThan(0)

    sim.step([a, b], 1, true, view)
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const alpha = sim.points[slot * DUST_POINT_STRIDE + 3]!
      if (alpha === 0) continue
      const x = sim.points[slot * DUST_POINT_STRIDE]!
      const y = sim.points[slot * DUST_POINT_STRIDE + 1]!
      const near = Math.min(
        boundaryDistance(panel, x, y),
        boundaryDistance({ ...panel, x: 600 }, x, y),
      )
      expect(near).toBeLessThan(40)
    }
  })

  it('writes one dim per interrupting surface ahead of the bodies', () => {
    const sim = new DustChromeSim(64, 3)
    sim.step([{ ...open(1, 0), scrim: true }], 1000, false, view)
    expect(sim.bodyCount).toBe(2)
    // The dim covers the view; the body is the surface's own box.
    expect(sim.bodies[2]).toBeGreaterThan(view.width)
    expect(sim.bodies[13]).toBe(panel.x)
  })
})
