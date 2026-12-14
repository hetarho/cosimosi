import { describe, expect, it } from 'vitest'

import {
  DUST_CHROME_CEILING,
  DUST_POINT_STRIDE,
  DustChromeSim,
  allotDust,
  dustEnterMs,
  dustLeaveMs,
  dustRequest,
  overlap,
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

  it('measures how much of one box another covers', () => {
    expect(overlap(panel, panel)).toBe(1)
    expect(overlap(panel, { ...panel, x: 300 })).toBeCloseTo(0.5, 6)
    expect(overlap(panel, { ...panel, x: 2000 })).toBe(0)
  })
})

describe('allotment', () => {
  it('grants every request under the ceiling', () => {
    const requests = [
      dustRequest('panel', rimPerimeter(panel)),
      dustRequest('toast', 600),
      dustRequest('tooltip', 200),
    ]
    expect(allotDust(requests, DUST_CHROME_CEILING)).toEqual(requests.map((r) => r.request))
  })

  it('over the ceiling keeps every floor and serves the rest by importance', () => {
    const modal = dustRequest('panel', 2000, { modal: true })
    const behind = dustRequest('panel', 2000, { dimmed: true })
    const tip = dustRequest('tooltip', 300)
    const granted = allotDust([behind, modal, tip], modal.request + 200)
    expect(granted.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(modal.request + 200)
    // The modal is served first and in full; the chrome behind keeps its floor and takes the rest.
    expect(granted[1]).toBe(modal.request)
    expect(granted[0]).toBeGreaterThanOrEqual(behind.min)
    expect(granted[0]).toBeLessThan(behind.request)
    expect(granted[2]).toBe(tip.min)
  })

  it('scales the floors evenly when even they do not fit', () => {
    const a = dustRequest('panel', 2000)
    const b = dustRequest('panel', 2000)
    const granted = allotDust([a, b], a.min)
    expect(granted[0]! + granted[1]!).toBeLessThanOrEqual(a.min)
    expect(granted[0]).toBe(granted[1])
  })

  it('bounds each kind, boosts the primary action and thins the chrome behind a modal', () => {
    expect(dustRequest('tooltip', 10_000).request).toBe(96)
    expect(dustRequest('panel', 10).request).toBe(160)
    expect(dustRequest('panel', rimPerimeter(panel)).request).toBe(
      Math.round(rimPerimeter(panel) * 0.9),
    )
    const plain = dustRequest('button-contained', 300)
    const primary = dustRequest('button-contained', 300, { primary: true })
    expect(primary.request).toBeGreaterThan(plain.request)
    expect(primary.weight).toBeGreaterThan(plain.weight)
    expect(dustRequest('panel', 1000, { dimmed: true }).request).toBe(
      Math.round(dustRequest('panel', 1000).request * 0.6),
    )
  })

  it('scales the gather with size on one curve family', () => {
    expect(dustEnterMs(200)).toBe(280)
    expect(dustEnterMs(1400)).toBeGreaterThan(dustEnterMs(600))
    expect(dustEnterMs(10_000)).toBe(1100)
    expect(dustLeaveMs(1400)).toBeLessThan(dustEnterMs(1400))
  })
})

describe('DustChromeSim', () => {
  const open = (
    id: number,
    rect = panel,
    extra: Partial<DustFrameSurface> = {},
  ): DustFrameSurface => ({
    id,
    kind: 'panel',
    scrim: false,
    primary: false,
    parentId: null,
    leaving: false,
    rect,
    hovered: false,
    pressed: false,
    focused: false,
    disabled: false,
    ...extra,
  })

  /** Step in 16ms frames from `from` to `to`. */
  const run = (
    sim: DustChromeSim,
    surfaces: readonly DustFrameSurface[],
    from: number,
    to: number,
    reduced = false,
  ) => {
    for (let t = from; t <= to; t += 16) sim.step(surfaces, t, reduced, view)
  }

  /** Where the points are relative to `rect`; with `nearOnly`, the averages count only the points
   *  within reach of it, so one surface can be read on a screen that holds several. */
  const spread = (sim: DustChromeSim, rect: DustChromeRect, nearOnly = false) => {
    let far = 0
    let near = 0
    let alphaSum = 0
    let radiusSum = 0
    let n = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const alpha = sim.points[slot * DUST_POINT_STRIDE + 3]!
      const radius = sim.points[slot * DUST_POINT_STRIDE + 2]!
      if (radius === 0) continue
      const x = sim.points[slot * DUST_POINT_STRIDE]!
      const y = sim.points[slot * DUST_POINT_STRIDE + 1]!
      const isFar = boundaryDistance(rect, x, y) > 40
      if (isFar) far++
      else near++
      if (nearOnly && isFar) continue
      alphaSum += alpha
      radiusSum += radius
      n++
    }
    return { far, near, alpha: alphaSum / n, radius: radiusSum / n, n }
  }

  it('starts scattered, soft and faint, and gathers into a sharp band on the rim', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 1)
    const surface = open(1)
    sim.step([surface], 0, false, view)
    expect(sim.heldBy(1)).toBe(dustRequest('panel', rimPerimeter(panel)).request)
    expect(sim.readout(1)?.phase).toBe('gathering')

    // First frames: most points are out in the sky, large and faint.
    sim.step([surface], 16, false, view)
    const early = spread(sim, panel)
    expect(early.far).toBeGreaterThan(early.n * 0.6)
    expect(early.alpha).toBeLessThan(0.2)
    expect(early.radius).toBeGreaterThan(2)
    expect(sim.readout(1)?.content).toBe(0)

    // Settled: every point is in the band, small and bright, and the content is fully present.
    run(sim, [surface], 32, dustEnterMs(rimPerimeter(panel)) + 400)
    const late = spread(sim, panel)
    expect(late.far).toBe(0)
    expect(late.alpha).toBeGreaterThan(0.4)
    expect(late.radius).toBeLessThan(1.4)
    expect(sim.readout(1)?.phase).toBe('settled')
    expect(sim.readout(1)?.content).toBe(1)
  })

  it('reverses from where it is when interrupted, with no restart', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 1)
    const surface = open(1)
    run(sim, [surface], 0, 240)
    const midway = sim.readout(1)!.gather
    expect(midway).toBeGreaterThan(0.2)
    expect(midway).toBeLessThan(0.8)

    // Close mid-gather: the next frame is a step back from the same place.
    const leaving = { ...surface, leaving: true }
    sim.step([leaving], 256, false, view)
    const after = sim.readout(1)!
    expect(after.phase).toBe('scattering')
    expect(after.gather).toBeLessThan(midway)
    expect(after.gather).toBeGreaterThan(midway - 0.1)

    // Reopen mid-scatter: it climbs again from there.
    sim.step([surface], 272, false, view)
    expect(sim.readout(1)!.gather).toBeGreaterThan(after.gather)
    expect(sim.readout(1)!.phase).toBe('gathering')
  })

  it('scatters out, then frees the slots once the surface is gone', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 1)
    const surface = open(1)
    run(sim, [surface], 0, 2000)
    const leaving = { ...surface, leaving: true }
    run(sim, [leaving], 2016, 2016 + dustLeaveMs(rimPerimeter(panel)) + 100)
    expect(sim.readout(1)?.phase).toBe('scattered')
    expect(sim.readout(1)?.gather).toBe(0)
    sim.step([], 3000, false, view)
    expect(sim.heldBy(1)).toBe(0)
    expect(sim.pointCount).toBe(0)
  })

  it('under reduced motion fades in seated and never travels', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 2)
    const surface = open(1)
    sim.step([surface], 0, true, view)
    sim.step([surface], 16, true, view)
    const first = spread(sim, panel)
    expect(first.far).toBe(0)
    expect(first.alpha).toBeLessThan(0.1)
    run(sim, [surface], 32, 600, true)
    expect(spread(sim, panel).alpha).toBeGreaterThan(0.4)
    expect(sim.readout(1, true)?.content).toBe(1)
  })

  it('keeps every surface on a crowded screen', () => {
    const sim = new DustChromeSim(100, 2)
    const a = open(1)
    const b = open(2, { ...panel, x: 600 })
    sim.step([a, b], 0, true, view)
    expect(sim.heldBy(1) + sim.heldBy(2)).toBeLessThanOrEqual(100)
    expect(sim.heldBy(1)).toBeGreaterThan(0)
    expect(sim.heldBy(2)).toBeGreaterThan(0)
  })

  it('loosens and dims the chrome behind a modal, releases what it covers, and spares its own', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 3)
    const hud = open(1, { x: 1000, y: 20, width: 160, height: 40, radii: [8, 8, 8, 8] })
    const covered = open(2, { x: 200, y: 150, width: 160, height: 40, radii: [8, 8, 8, 8] })
    run(sim, [hud, covered], 0, 1200)
    const restingHud = spread(sim, hud.rect, true)
    const restingCovered = spread(sim, covered.rect, true)

    const modal = open(3, panel, { scrim: true })
    const inside = open(
      4,
      { x: 150, y: 300, width: 120, height: 36, radii: [8, 8, 8, 8] },
      {
        parentId: 3,
      },
    )
    run(sim, [hud, covered, modal, inside], 1216, 3200)
    expect(sim.heldBy(1)).toBeLessThan(restingHud.n)
    expect(spread(sim, hud.rect, true).alpha).toBeLessThan(restingHud.alpha * 0.7)
    expect(spread(sim, covered.rect, true).alpha).toBeLessThan(restingCovered.alpha * 0.1)
    // The modal's own control keeps full dust.
    expect(sim.heldBy(4)).toBe(
      dustRequest('panel', rimPerimeter(inside.rect), { modal: true }).request,
    )
    // One dim ahead of the bodies, covering the view.
    expect(sim.bodies[2]).toBeGreaterThan(view.width)

    // Closing the modal gives the chrome back.
    run(sim, [hud, covered, { ...modal, leaving: true }], 3216, 4400)
    run(sim, [hud, covered], 4416, 5600)
    expect(spread(sim, hud.rect, true).alpha).toBeGreaterThan(restingHud.alpha * 0.85)
  })

  it('tightens and brightens a hovered control and thins a disabled one', () => {
    const rect = { x: 300, y: 600, width: 200, height: 48, radii: [8, 8, 8, 8] } as const
    const rest = new DustChromeSim(DUST_CHROME_CEILING, 4)
    run(rest, [open(1, rect)], 0, 1500)
    const resting = spread(rest, rect, true)

    const hovered = new DustChromeSim(DUST_CHROME_CEILING, 4)
    run(hovered, [open(1, rect, { hovered: true })], 0, 1500)
    expect(spread(hovered, rect, true).alpha).toBeGreaterThan(resting.alpha * 1.15)

    const disabled = new DustChromeSim(DUST_CHROME_CEILING, 4)
    run(disabled, [open(1, rect, { disabled: true })], 0, 1500)
    expect(spread(disabled, rect, true).alpha).toBeLessThan(resting.alpha * 0.5)
  })
})
