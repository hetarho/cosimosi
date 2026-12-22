import { describe, expect, it } from 'vitest'

import {
  ACCENT_BAND,
  BAND_DEPTH,
  DUST_BODY_STRIDE,
  DUST_CHROME_CEILING,
  DUST_LIFT,
  DUST_POINT_STRIDE,
  DUST_SEAT,
  DUST_SETTLED_CORE_ALPHA,
  HELD_BOOST,
  HELD_GLOW,
  DustChromeRoster,
  DustChromeSim,
  NORMAL_BAND,
  TEXT_CLOUD_GAP,
  TEXT_CLOUD_IN_MS,
  TEXT_CLOUD_MAX,
  TEXT_CLOUD_OUT_MS,
  allotDust,
  bandDepth,
  cloudShare,
  dustEnterMs,
  dustLiftOf,
  dustLeaveMs,
  dustRequest,
  overlap,
  rimPerimeter,
  rimPoint,
  type DustChromeKind,
  type DustChromeMeasure,
  type DustChromeRect,
  type DustChromeSurface,
  type DustFrameSurface,
} from './dust-chrome.ts'

const panel: DustChromeRect = { x: 100, y: 50, width: 400, height: 300, radii: [16, 16, 16, 16] }
const view = { width: 1280, height: 800 }

/** Signed distance from a point to the rounded rectangle's boundary: negative inside it. */
function signedDistance(rect: DustChromeRect, px: number, py: number): number {
  const r = rect.radii[0]
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  const qx = Math.abs(px - cx) - (rect.width / 2 - r)
  const qy = Math.abs(py - cy) - (rect.height / 2 - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return outside + inside - r
}

/** Distance from a point to the rounded rectangle's boundary (0 on it). */
function boundaryDistance(rect: DustChromeRect, px: number, py: number): number {
  return Math.abs(signedDistance(rect, px, py))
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
    expect(dustRequest('tooltip', 10_000).request).toBe(260)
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

  it('gives a cue a dense ring within bounds, served ahead of the surface it circles', () => {
    // Round a button: more points a px than any surface's own boundary, so it reads as the cue.
    const ring = dustRequest('cue', 340)
    expect(ring.request).toBe(Math.round(340 * 1.4))
    expect(ring.request / 340).toBeGreaterThan(dustRequest('button-contained', 340).request / 340)
    expect(dustRequest('cue', 40).request).toBe(160)
    expect(dustRequest('cue', 10_000).request).toBe(640)
    expect(ring.weight).toBeGreaterThan(dustRequest('button-contained', 340).weight)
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

  it('matches freshly sampled rims through motion, corner changes, pointer movement and cue orbits', () => {
    const sim = new DustChromeSim(128)
    const fresh = new DustChromeSim(128)
    const radii: [number, number, number, number] = [12, 18, 5, 7]
    const rect = { ...panel, radii }
    let now = 0
    const compare = (kind: DustChromeKind = 'panel') => {
      const surface = open(1, rect, { kind, arrived: true })
      // Both clocks and the point allotments match. Only the reference rim moves
      // between comparisons, forcing a fresh sample on each frame we compare.
      for (let frame = 0; frame < 4; frame++) {
        now += 32
        const pointer = { x: rect.x + (now % 260), y: rect.y + 4 }
        sim.step([surface], now, false, view, pointer)
        const other = frame === 3 ? surface : { ...surface, rect: { ...rect, x: rect.x + 1 } }
        fresh.step([other], now, false, view, pointer)
      }
      expect(sim.points).toEqual(fresh.points)
      expect(sim.falloff).toEqual(fresh.falloff)
    }
    compare()
    compare()
    rect.x += 0.125
    compare()
    rect.y -= 0.75
    compare()
    rect.width += 20
    compare()
    rect.height -= 10
    compare()
    for (const index of [0, 1, 2, 3] as const) {
      radii[index] += 2.5
      compare()
    }
    compare('cue')
    compare('cue')
    compare()
  })

  it('assigns fresh seats to slots joining a settled rim from another surface', () => {
    const sim = new DustChromeSim(128)
    const expected = new DustChromeSim(128)
    const first = open(1)
    const second = open(2, { ...panel, x: 700 })
    run(sim, [first, second], 0, 1600)
    expect(sim.heldBy(1)).toBe(64)
    expect(sim.heldBy(2)).toBe(64)
    sim.step([first], 1616, false, view)
    expect(sim.heldBy(1)).toBe(128)
    // New seats still join from the halo even though their owner is settled.
    expect(spread(sim, panel).far).toBeGreaterThan(0)
    run(sim, [first], 1632, 2400)
    run(expected, [first], 0, 2400)
    expect(sim.points).toEqual(expected.points)
    expect(sim.falloff).toEqual(expected.falloff)
  })

  /** How many flight directions `step` works out: the halo flight is the module's one atan2. */
  const directionsWorkedOut = (step: () => void): number => {
    const atan2 = Math.atan2
    let calls = 0
    Math.atan2 = (y, x) => {
      calls++
      return atan2(y, x)
    }
    try {
      step()
    } finally {
      Math.atan2 = atan2
    }
    return calls
  }

  /**
   * A sim beside a reference whose boxes sit a pixel off on every other frame: the reference's
   * rims never rest, so each flight it draws works its direction out afresh. `pair` steps both
   * through two frames, compares the second, where the boxes agree, and returns how many
   * directions the sim worked out on each.
   */
  const besideFresh = () => {
    const sim = new DustChromeSim(128)
    const fresh = new DustChromeSim(128)
    let now = 0
    const pair = (surfaces: readonly DustFrameSurface[]) => {
      const nudged = surfaces.map((s) => ({ ...s, rect: { ...s.rect, x: s.rect.x + 1 } }))
      const worked = [nudged, surfaces].map((reference) => {
        now += 16
        fresh.step(reference, now, false, view)
        return directionsWorkedOut(() => sim.step(surfaces, now, false, view))
      })
      expect(sim.points).toEqual(fresh.points)
      expect(sim.falloff).toEqual(fresh.falloff)
      return worked
    }
    return { sim, pair }
  }

  it('reads a flight direction back while its rim rests, and works it out again once the rim changes', () => {
    const { sim, pair } = besideFresh()
    const surface = open(1)
    // The rim is first seen, then sampled: both frames work every direction out.
    expect(pair([surface])).toEqual([128, 128])
    expect(pair([surface])).toEqual([0, 0])
    // Turned on its side mid-gather: the same perimeter, other normals at most seats.
    const turned = open(1, { ...panel, width: panel.height, height: panel.width })
    expect(pair([turned])).toEqual([128, 128])
    expect(pair([turned])).toEqual([0, 0])
    const cornered = open(1, { ...turned.rect, radii: [60, 4, 60, 4] })
    expect(pair([cornered])).toEqual([128, 128])
    expect(pair([cornered])).toEqual([0, 0])
    // The scatter flies the same directions back out.
    expect(sim.readout(1)?.phase).toBe('gathering')
    expect(pair([{ ...cornered, leaving: true }])).toEqual([0, 0])
    expect(sim.readout(1)?.phase).toBe('scattering')
  })

  it('works a flight direction out again for a slot that takes another seat on a resting rim', () => {
    const { sim, pair } = besideFresh()
    const first = open(1)
    const second = open(2, { ...panel, x: 700 })
    pair([first, second])
    expect(pair([first, second])).toEqual([0, 0])
    expect(sim.heldBy(1)).toBe(64)
    expect(sim.heldBy(2)).toBe(64)
    // The second is gone at once and the first takes its slots, each at a new seat on a rim that
    // has not moved: those alone work their directions out, once.
    expect(pair([first])).toEqual([64, 0])
    expect(sim.heldBy(1)).toBe(128)
    expect(pair([first])).toEqual([0, 0])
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

  it('never starves newly opened controls behind a full pool of departing points', () => {
    const sim = new DustChromeSim(900)
    const source = open(1)
    run(sim, [source], 0, 1500)
    expect(sim.slotsInUse).toBe(sim.capacity)
    const modal = open(2, panel, { scrim: true })
    const field = open(3, panel, { kind: 'field', parentId: 2 })
    sim.step([modal, field, { ...source, leaving: true }], 1516, false, view)
    const perimeter = rimPerimeter(panel)
    expect(sim.heldBy(2)).toBeGreaterThanOrEqual(dustRequest('panel', perimeter).min)
    expect(sim.heldBy(3)).toBeGreaterThanOrEqual(dustRequest('field', perimeter).min)
    expect(sim.slotsInUse).toBeLessThanOrEqual(sim.capacity)
  })

  it('recirculates slots through rapid owner changes, interrupted transitions and long presence holds', () => {
    const sim = new DustChromeSim(360)
    const { points, tints, bodies } = sim
    let now = 0
    for (let id = 1; id <= 200; id++) {
      const incoming = open(id, panel, { arrived: true, tone: id % 2 ? 'secondary' : 'danger' })
      const old = open(id - 1, panel, { leaving: true })
      now += 16
      sim.step([old, incoming], now, false, view)
      expect(sim.slotsInUse).toBe(sim.heldBy(id) + sim.heldBy(id - 1))
      expect(sim.slotsInUse).toBeLessThanOrEqual(sim.capacity)
      expect(sim.readout(id - 2)).toBeNull()
    }
    run(sim, [open(200, panel, { leaving: true })], now + 16, now + 1200)
    expect(sim.slotsInUse).toBe(0)
    expect(sim.pointCount).toBe(0)
    expect(sim.bodyCount).toBe(0)
    sim.step([], now + 1216, false, view)
    expect(sim.readout(200)).toBeNull()
    expect(sim.points).toBe(points)
    expect(sim.tints).toBe(tints)
    expect(sim.bodies).toBe(bodies)
    sim.step([open(201)], now + 1232, false, view)
    expect(sim.heldBy(201)).toBe(sim.capacity)
  })

  it('clips covered motes, dims the exposed HUD, and spares the guide above the scrim', () => {
    const sim = new DustChromeSim()
    const hudRect = { ...panel, width: 160, x: 420, height: 40, y: 180 }
    const hud = open(1, hudRect, { kind: 'button-contained' })
    const guide = open(2, { ...hudRect, y: 250 }, { kind: 'button-contained', aboveScrim: true })
    const modal = open(3, panel, { scrim: true })
    const outer = open(4, { ...hudRect, x: 900 })
    run(sim, [hud, guide, modal, outer], 0, 2000)
    expect(sim.readout(2)?.content).toBe(1)
    expect(sim.readout(4)?.content).toBeCloseTo(0.2)
    expect(sim.bodies[11]).toBeCloseTo(0.88)
    let hidden = 0,
      visible = 0,
      skipped = 0
    for (let slot = 0; slot < sim.heldBy(1) + sim.heldBy(2); slot++) {
      const i = slot * DUST_POINT_STRIDE
      const x = sim.points[i]!
      const alpha = sim.points[i + 3]!
      if (slot >= sim.heldBy(1)) {
        if (x < 490 && alpha > 0.2) skipped++
      } else if (x < 500) {
        expect(alpha).toBe(0)
        hidden++
      } else if (alpha > 0) visible++
    }
    expect(hidden).toBeGreaterThan(0)
    expect(visible).toBeGreaterThan(0)
    expect(skipped).toBeGreaterThan(0)
  })

  it('seats portal feedback above the dialog and its fields regardless of registration order', () => {
    const sim = new DustChromeSim()
    const modal = open(1, panel, { scrim: true })
    const field = open(2, { ...panel, width: 300 }, { kind: 'field', parentId: 1 })
    const toast = open(3, { ...panel, width: 160 }, { kind: 'toast', aboveScrim: true })
    run(sim, [toast, field, modal], 0, 1800)
    expect(sim.readout(3)?.content).toBe(1)
    expect(sim.bodyCount).toBe(4)
    expect(sim.bodies[3 * DUST_BODY_STRIDE + 2]).toBe(toast.rect.width)
  })

  it('keeps the foreground dialog legible through a swap and clips behind it until the dim recedes', () => {
    const sim = new DustChromeSim()
    const hud = open(1, panel, { kind: 'button-contained' })
    const first = open(2, panel, { scrim: true })
    const last = open(3, panel, { scrim: true })
    run(sim, [hud, first, last], 0, 1800)
    expect(sim.readout(3)?.content).toBe(1)
    expect(sim.readout(2)?.content).toBeLessThan(0.05)
    const leaving = { ...last, leaving: true }
    run(sim, [hud, leaving], 1816, 1900)
    expect(sim.readout(1)?.content).toBeLessThan(0.05)
    run(sim, [hud, leaving], 1916, 3600)
    expect(sim.readout(1)?.content).toBeCloseTo(1)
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

  it('points only: no body or scrim quad, the chrome behind a modal still thins, and the pool holds', () => {
    const hud = open(1, { x: 1000, y: 20, width: 160, height: 40, radii: [8, 8, 8, 8] })
    const modal = open(3, panel, { scrim: true })
    const inside = open(
      4,
      { x: 150, y: 300, width: 120, height: 36, radii: [8, 8, 8, 8] },
      {
        parentId: 3,
      },
    )
    // Enough chrome to overrun the pool, so the ceiling is what decides.
    const crowd = Array.from({ length: 40 }, (_, i) =>
      open(10 + i, {
        x: 20 + (i % 8) * 150,
        y: 420 + Math.floor(i / 8) * 70,
        width: 140,
        height: 60,
        radii: [8, 8, 8, 8],
      }),
    )
    const full = new DustChromeSim(DUST_CHROME_CEILING, 3)
    const sparse = new DustChromeSim(DUST_CHROME_CEILING, 3, { pointsOnly: true })
    expect(sparse.pointsOnly).toBe(true)
    for (const sim of [full, sparse]) run(sim, [hud, ...crowd], 0, 1200)
    for (const sim of [full, sparse]) run(sim, [hud, ...crowd, modal, inside], 1216, 3200)

    expect(full.bodyCount).toBeGreaterThan(0)
    expect(sparse.bodyCount).toBe(0)
    // The thinning behind the modal is the same as under a viewport host's full pass.
    const perimeter = rimPerimeter(hud.rect)
    expect(sparse.heldBy(1)).toBeLessThanOrEqual(
      dustRequest('panel', perimeter, { dimmed: true }).request,
    )
    expect(sparse.heldBy(1)).toBeLessThan(dustRequest('panel', perimeter).request)
    expect(sparse.heldBy(1)).toBe(full.heldBy(1))
    expect(sparse.heldBy(4)).toBe(full.heldBy(4))
    expect(sparse.slotsInUse).toBeLessThanOrEqual(DUST_CHROME_CEILING)
    expect(sparse.pointCount).toBeLessThanOrEqual(DUST_CHROME_CEILING)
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

  // ── Reading surfaces and fields ───────────────────────────────────────────────────────────────

  /** The body instance written for `rect`, as named fields. */
  const bodyAt = (sim: DustChromeSim, rect: DustChromeRect) => {
    for (let i = 0; i < sim.bodyCount; i++) {
      const base = i * DUST_BODY_STRIDE
      const b = sim.bodies
      if (b[base] !== rect.x || b[base + 1] !== rect.y || b[base + 2] !== rect.width) continue
      return {
        index: i,
        tint: [b[base + 8]!, b[base + 9]!, b[base + 10]!],
        alpha: b[base + 11]!,
        feather: b[base + 12]!,
        margin: b[base + 13]!,
        lift: { y: b[base + 14]!, blur: b[base + 15]!, alpha: b[base + 16]! },
      }
    }
    return null
  }
  const fieldRect: DustChromeRect = {
    x: 140,
    y: 120,
    width: 300,
    height: 40,
    radii: [12, 12, 12, 12],
  }

  it('draws just the well under a field and its individual motes', () => {
    const sim = new DustChromeSim()
    sim.setChromeColors({ well: [0.12, 0.15, 0.24] })
    const field = open(1, fieldRect, { kind: 'field' })
    run(sim, [field], 0, 80)
    expect(spread(sim, fieldRect).far).toBeGreaterThan(0)
    expect(sim.readout(1)?.content).toBe(0)
    run(sim, [field], 96, 1500)
    const seated = bodyAt(sim, fieldRect)!
    expect(DUST_BODY_STRIDE).toBe(18)
    expect(seated.tint[0]).toBeCloseTo(0.12)
    expect(seated.tint[2]).toBeCloseTo(0.24)
    expect(seated.margin).toBeGreaterThan(0)
    expect(seated.feather).toBeGreaterThan(0)
    expect(spread(sim, fieldRect).far).toBe(0)
    run(sim, [{ ...field, leaving: true }], 1516, 1700)
    expect(spread(sim, fieldRect).far).toBeGreaterThan(0)
  })

  it('lifts every body off the sky at its distance step, one quad per surface', () => {
    const steps: Record<DustChromeKind, ReturnType<typeof dustLiftOf>> = {
      field: 'sm',
      'button-outlined': 'sm',
      'button-contained': 'sm',
      panel: 'md',
      popover: 'lg',
      toast: 'lg',
      tooltip: 'lg',
      'button-text': null,
      cue: null,
    }
    for (const [kind, step] of Object.entries(steps) as [DustChromeKind, typeof steps.panel][]) {
      expect(dustLiftOf(kind, false), kind).toBe(step)
    }
    // A panel that interrupts (a dialog over its scrim) floats at the farthest step.
    expect(dustLiftOf('panel', true)).toBe('lg')
    expect(dustLiftOf('cue', true)).toBeNull()
    // Reach and alpha grow with the step.
    const order = [DUST_LIFT.sm, DUST_LIFT.md, DUST_LIFT.lg]
    for (let i = 1; i < order.length; i++) {
      expect(order[i]!.y + order[i]!.blur).toBeGreaterThan(order[i - 1]!.y + order[i - 1]!.blur)
      expect(order[i]!.alpha).toBeGreaterThan(order[i - 1]!.alpha)
    }

    // Written into the body instance itself: no second quad per surface.
    const kinds: DustChromeKind[] = [
      'field',
      'panel',
      'popover',
      'toast',
      'tooltip',
      'button-text',
      'cue',
    ]
    const surfaces = kinds.map((kind, i) =>
      open(
        i + 1,
        { x: 20 + i * 170, y: 300, width: 160, height: 60, radii: [8, 8, 8, 8] },
        { kind, hovered: kind === 'button-text' },
      ),
    )
    const sim = new DustChromeSim()
    run(sim, surfaces, 0, 1500)
    expect(sim.bodyCount).toBe(kinds.length - 2)
    for (const surface of surfaces) {
      const seated = bodyAt(sim, surface.rect)
      const step = dustLiftOf(surface.kind, false)
      if (!step) {
        expect(seated, surface.kind).toBeNull()
        continue
      }
      expect(seated!.lift.y, surface.kind).toBe(DUST_LIFT[step].y)
      expect(seated!.lift.blur, surface.kind).toBe(DUST_LIFT[step].blur)
      expect(seated!.lift.alpha, surface.kind).toBeCloseTo(DUST_LIFT[step].alpha, 2)
    }

    // Reduced motion shows the lift on the first frame, as it does the body.
    const still = new DustChromeSim()
    still.step([open(1, panel)], 0, true, view)
    expect(bodyAt(still, panel)!.lift.alpha).toBeGreaterThan(0)
  })

  it('judges the seat at the core of a typical settled mote', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 3)
    run(sim, [open(1, panel)], 0, 2000)
    const alphas: number[] = []
    for (let slot = 0; slot < sim.pointCount; slot++) {
      if (sim.glint[slot]) continue
      const a = sim.points[slot * DUST_POINT_STRIDE + 3]!
      if (a > 0) alphas.push(a)
    }
    alphas.sort((a, b) => a - b)
    const median = alphas[alphas.length >> 1]!
    expect(Math.abs(median - DUST_SETTLED_CORE_ALPHA)).toBeLessThan(0.08)
    expect(DUST_SEAT.reach).toBeGreaterThan(0)
    expect(DUST_SEAT.alpha).toBeLessThan(1)
  })

  it('updates the existing field points for focus and validity, keeping validation ahead of colour', () => {
    const sim = new DustChromeSim()
    sim.setChromeColors({ danger: [0.9, 0.4, 0.4], success: [0.2, 0.9, 0.3], tertiary: [0, 0, 1] })
    const field = open(1, fieldRect, { kind: 'field', tone: 'tertiary' })
    run(sim, [field], 0, 1200)
    const rest = spread(sim, fieldRect)
    const i = sim.glint.indexOf(0) * 3
    expect(sim.tints[i + 2]).toBe(1)
    run(sim, [{ ...field, focused: true, invalid: true }], 1216, 2400)
    const focused = spread(sim, fieldRect)
    expect(focused.alpha).toBeGreaterThan(rest.alpha)
    expect(focused.radius).toBeGreaterThan(rest.radius)
    expect(sim.tints[i]).toBeGreaterThan(sim.tints[i + 1]!)
    sim.step([{ ...field, valid: true }], 2416, false, view)
    expect(sim.tints[i]).toBeLessThan(sim.tints[i + 1]!)
    sim.step([field], 2432, false, view)
    expect(sim.tints[i + 2]).toBe(1)
    expect(sim.readout(1)?.phase).toBe('settled')
  })

  it('draws a field after the panel it sits in, whichever registered first', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    // A child mounts — and registers — before its parent.
    const surfaces = [open(2, fieldRect, { kind: 'field', parentId: 1 }), open(1)]
    run(sim, surfaces, 0, 2500)
    expect(bodyAt(sim, panel)!.index).toBeLessThan(bodyAt(sim, fieldRect)!.index)
  })

  it('keeps the points seated under reduced motion, fading in with the surface', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    const field = open(1, fieldRect, { kind: 'field' })
    run(sim, [field], 0, 1000, true)
    expect(spread(sim, fieldRect).far).toBe(0)
    expect(spread(sim, fieldRect).alpha).toBeGreaterThan(0.5)
  })

  // ── A surface the viewer has already seen whole ─────────────────────────────────────────────

  it('seats a surface that was already seen whole: no gather, content present at once, points fading in at their seats', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    const surface = open(1, panel, { arrived: true })
    sim.step([surface], 0, false, view)
    // Never scattered → gathering: it is settled from the frame it is taken up on.
    expect(sim.readout(1)).toMatchObject({ phase: 'settled', gather: 1, content: 1 })
    // The body stands in for the CSS one on that same frame, at full strength.
    expect(sim.bodyCount).toBe(1)
    expect(sim.bodies[11]).toBeCloseTo(0.99, 2)

    sim.step([surface], 16, false, view)
    const first = spread(sim, panel)
    expect(first.far).toBe(0)
    expect(first.alpha).toBeLessThan(0.1)

    run(sim, [surface], 32, 600)
    const later = spread(sim, panel)
    expect(later.far).toBe(0)
    expect(later.alpha).toBeGreaterThan(0.4)
    expect(sim.readout(1)?.phase).toBe('settled')

    // It still scatters like any other surface when it closes.
    run(sim, [{ ...surface, leaving: true }], 616, 800)
    expect(sim.readout(1)?.phase).toBe('scattering')
    expect(spread(sim, panel).far).toBeGreaterThan(0)
  })

  it('seats an already-seen surface under reduced motion too, and gathers one that was never seen', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    sim.step([open(1, panel, { arrived: true })], 0, true, view)
    expect(sim.readout(1, true)).toMatchObject({ phase: 'settled', content: 1 })

    const fresh = new DustChromeSim(DUST_CHROME_CEILING, 5)
    fresh.step([open(1, panel, { arrived: false })], 0, false, view)
    expect(fresh.readout(1)).toMatchObject({ phase: 'gathering', content: 0 })
  })

  // ── Hand-off ────────────────────────────────────────────────────────────────────────────────

  const control: DustChromeRect = { x: 80, y: 700, width: 160, height: 44, radii: [8, 8, 8, 8] }
  const next: DustChromeRect = { x: 900, y: 120, width: 220, height: 56, radii: [8, 8, 8, 8] }
  const button = (id: number, rect: DustChromeRect, extra: Partial<DustFrameSurface> = {}) =>
    open(id, rect, { kind: 'button-outlined', ...extra })

  /** How many points are within `reach` px of `rect`'s boundary — wide enough to take in the
   *  band's strays, far too narrow to reach the other surface. */
  const around = (sim: DustChromeSim, rect: DustChromeRect, reach = 80) => {
    let count = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      if (sim.points[slot * DUST_POINT_STRIDE + 2]! === 0) continue
      const x = sim.points[slot * DUST_POINT_STRIDE]!
      const y = sim.points[slot * DUST_POINT_STRIDE + 1]!
      if (boundaryDistance(rect, x, y) <= reach) count++
    }
    return count
  }

  /** The largest distance any point moved between two frames. */
  const largestMove = (before: Float32Array, sim: DustChromeSim) => {
    let largest = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (before[base + 2]! === 0 || sim.points[base + 2]! === 0) continue
      largest = Math.max(
        largest,
        Math.hypot(sim.points[base]! - before[base]!, sim.points[base + 1]! - before[base + 1]!),
      )
    }
    return largest
  }

  it('carries the pressed surface\u2019s own points to what the press brought up, when it goes', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 6)
    const pressed = button(1, control)
    run(sim, [pressed], 0, 1200)
    const had = sim.heldBy(1)
    expect(had).toBeGreaterThan(0)

    // One commit: the pressed control goes, the next one comes up from it.
    const going = { ...pressed, leaving: true }
    const arriving = button(2, next, { originId: 1 })
    sim.step([going, arriving], 1216, false, view)
    const wants = dustRequest('button-outlined', rimPerimeter(next)).request
    expect(sim.heldBy(2)).toBe(wants)
    // Its points came out of the pressed control's, not out of the pool on top of them.
    expect(sim.heldBy(1)).toBe(Math.max(0, had - wants))
    expect(sim.slotsInUse).toBe(Math.max(had, wants))
    // On the first frame every point is still where the pressed control is; none is at the new one.
    expect(around(sim, control)).toBe(sim.slotsInUse)
    expect(around(sim, next)).toBe(0)

    // Midway they are in between, and no point ever jumps.
    let before = sim.points.slice()
    let worst = 0
    for (let t = 1232; t <= 1216 + 420; t += 16) {
      sim.step([going, arriving], t, false, view)
      worst = Math.max(worst, largestMove(before, sim))
      before = sim.points.slice()
    }
    expect(worst).toBeLessThan(60)
    expect(around(sim, control)).toBeLessThan(wants)

    // Landed: every point is on the new control's rim, and it is settled.
    run(sim, [arriving], 1216 + 436, 1216 + 2600)
    expect(sim.heldBy(1)).toBe(0)
    expect(around(sim, next)).toBe(wants)
    expect(sim.readout(2)?.phase).toBe('settled')
  })

  it('leaves the timing of the arriving surface alone: it is present exactly when it would have been', () => {
    const handed = new DustChromeSim(DUST_CHROME_CEILING, 6)
    const plain = new DustChromeSim(DUST_CHROME_CEILING, 6)
    // The gather, the phase and the content are a function of the frames stepped, not of where
    // the dust comes from — the hand-off runs on a clock of its own.
    for (let t = 0; t <= 1200; t += 16) {
      handed.step([button(1, control), button(2, next, { originId: 1 })], t, false, view)
      plain.step([button(1, control), button(2, next)], t, false, view)
      expect(handed.readout(2)).toEqual(plain.readout(2))
    }
    expect(handed.readout(2)?.phase).toBe('settled')
  })

  it('emits the new surface\u2019s dust from the pressed surface\u2019s rim when that one stays', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 7)
    const pressed = button(1, control)
    run(sim, [pressed], 0, 1200)
    const had = sim.heldBy(1)
    const settledAround = around(sim, control)

    const arriving = button(2, next, { originId: 1 })
    sim.step([pressed, arriving], 1216, false, view)
    const wants = dustRequest('button-outlined', rimPerimeter(next)).request
    // The pressed control keeps every point it had; the new one's start on its rim, unseen.
    expect(sim.heldBy(1)).toBe(had)
    expect(sim.heldBy(2)).toBe(wants)
    expect(around(sim, control)).toBe(settledAround + wants)
    expect(around(sim, next)).toBe(0)
    let hidden = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      if (sim.points[slot * DUST_POINT_STRIDE + 3]! === 0) hidden++
    }
    expect(hidden).toBeGreaterThanOrEqual(wants)

    run(sim, [pressed, arriving], 1232, 1216 + 2600)
    expect(around(sim, next)).toBe(wants)
    expect(around(sim, control)).toBe(settledAround)
    expect(sim.heldBy(1)).toBe(had)
  })

  it('shares a going surface\u2019s points among everything its press brought up, and emits the rest', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 8)
    const pressed = button(1, control)
    run(sim, [pressed], 0, 1200)
    const had = sim.heldBy(1)

    const dialog = open(2, panel, { originId: 1 })
    const field = open(
      3,
      { x: 150, y: 120, width: 300, height: 40, radii: [8, 8, 8, 8] },
      {
        kind: 'field',
        parentId: 2,
        originId: 1,
      },
    )
    sim.step([{ ...pressed, leaving: true }, dialog, field], 1216, false, view)
    const dialogWants = dustRequest('panel', rimPerimeter(panel)).request
    const fieldWants = dustRequest('field', rimPerimeter(field.rect)).request
    expect(sim.heldBy(2)).toBe(dialogWants)
    expect(sim.heldBy(3)).toBe(fieldWants)
    // Everything the pressed control had went to the two of them, bar the rounding.
    expect(sim.heldBy(1)).toBeLessThanOrEqual(1)
    expect(had - sim.heldBy(1)).toBeGreaterThan(0)
    // All of it starts at the pressed control: carried over, or emitted at its rim.
    expect(around(sim, control)).toBe(sim.slotsInUse)
  })

  it('pairs a swap made in one commit without a press, nearest first, and nothing that left earlier', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 9)
    const old = button(1, control)
    const far: DustChromeRect = { x: 1000, y: 700, width: 160, height: 44, radii: [8, 8, 8, 8] }
    const farther = button(3, far)
    run(sim, [old, farther], 0, 1200)

    // The same frame: one goes, one comes — the new one takes the going one's points.
    const arriving = button(2, { ...control, x: 300 })
    sim.step([{ ...old, leaving: true }, farther, arriving], 1216, false, view)
    expect(sim.heldBy(1)).toBe(0)
    expect(around(sim, control)).toBe(sim.heldBy(2))

    // A surface that has been scattering for a while is not a source: the arrival flies in from
    // the halo exactly as it always has.
    const late = new DustChromeSim(DUST_CHROME_CEILING, 9)
    run(late, [old], 0, 1200)
    run(late, [{ ...old, leaving: true }], 1216, 1216 + 160)
    const heldByOld = late.heldBy(1)
    late.step([{ ...old, leaving: true }, arriving], 1216 + 176, false, view)
    expect(late.heldBy(1)).toBe(heldByOld)
    expect(late.heldBy(2)).toBe(dustRequest('button-outlined', rimPerimeter(arriving.rect)).request)
  })

  it('hands nothing off under reduced motion: the old fades where it is, the new fades in seated', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 10)
    const pressed = button(1, control)
    run(sim, [pressed], 0, 1200, true)
    const had = sim.heldBy(1)
    const arriving = button(2, next, { originId: 1 })
    sim.step([{ ...pressed, leaving: true }, arriving], 1216, true, view)
    expect(sim.heldBy(1)).toBe(had)
    expect(around(sim, next)).toBe(sim.heldBy(2))
    expect(around(sim, control)).toBe(had)
  })

  it('turns a hand-off back without a jump when its surface closes first, and scatters normally once it has landed', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 11)
    const pressed = button(1, control)
    run(sim, [pressed], 0, 1200)
    const arriving = button(2, next, { originId: 1 })
    run(sim, [pressed, arriving], 1216, 1216 + 240)

    let before = sim.points.slice()
    let worst = 0
    for (let t = 1216 + 256; t <= 1216 + 900; t += 16) {
      sim.step([pressed, { ...arriving, leaving: true }], t, false, view)
      worst = Math.max(worst, largestMove(before, sim))
      before = sim.points.slice()
    }
    // Faster on the way back, as a scatter is, but a flight all the same: a point that was
    // re-seated in one frame would cross most of the screen at once.
    expect(worst).toBeLessThan(140)
    expect(sim.readout(2)?.phase).toBe('scattered')

    // A second surface that lands, then closes long after: an ordinary scatter out to the halo,
    // not a flight back to where its dust first came from.
    const landed = new DustChromeSim(DUST_CHROME_CEILING, 11)
    run(landed, [pressed], 0, 1200)
    run(landed, [pressed, arriving], 1216, 1216 + 3000)
    const resting = around(landed, control)
    run(landed, [pressed, { ...arriving, leaving: true }], 4232, 4232 + 120)
    expect(around(landed, control)).toBe(resting)
    expect(around(landed, next)).toBeLessThan(landed.heldBy(2))
  })
  // ── A cue ───────────────────────────────────────────────────────────────────────────────────
  /** The box a cue stands on: `rect` grown by its stand-off. */
  const stood = (rect: DustChromeRect, off = 8): DustChromeRect => ({
    x: rect.x - off,
    y: rect.y - off,
    width: rect.width + off * 2,
    height: rect.height + off * 2,
    radii: [12, 12, 12, 12],
  })
  /** A cue round the surface `targetId`, which sits at `rect`. */
  const cue = (
    id: number,
    rect: DustChromeRect,
    targetId: number | null,
    extra: Partial<DustFrameSurface> = {},
  ) => open(id, stood(rect), { kind: 'cue', parentId: targetId, ...extra })
  /** How many points are showing at all. */
  const lit = (sim: DustChromeSim) => {
    let count = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (sim.points[base + 2]! > 0 && sim.points[base + 3]! > 0) count++
    }
    return count
  }
  /** The largest any point moves in one frame while `surfaces` is stepped from `from` to `to`. */
  const worstMove = (
    sim: DustChromeSim,
    surfaces: readonly DustFrameSurface[],
    from: number,
    to: number,
  ) => {
    let before = sim.points.slice()
    let worst = 0
    for (let t = from; t <= to; t += 16) {
      sim.step(surfaces, t, false, view)
      worst = Math.max(worst, largestMove(before, sim))
      before = sim.points.slice()
    }
    return worst
  }

  it('holds a cue back until the control it circles and what that control sits in are nearly in, and never lets it run ahead of them', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 12)
    const inner: DustChromeRect = { x: 340, y: 280, width: 120, height: 40, radii: [8, 8, 8, 8] }
    const surfaces = [open(1), button(2, inner, { parentId: 1 }), cue(3, inner, 2)]
    let began = false
    for (let t = 0; t <= 2400; t += 16) {
      sim.step(surfaces, t, false, view)
      const chain = Math.min(sim.readout(1)!.gather, sim.readout(2)!.gather)
      const mine = sim.readout(3)!
      // The button is in long before its dialog is: the cue waits for the dialog all the same,
      // and until then is not on screen at all — not even as a haze out in the sky.
      if (chain < 0.7) {
        expect(mine.gather).toBe(0)
        expect(lit(sim)).toBeLessThanOrEqual(sim.heldBy(1) + sim.heldBy(2))
      }
      expect(mine.gather).toBeLessThanOrEqual(chain)
      if (mine.phase === 'settled') expect(sim.readout(1)?.phase).toBe('settled')
      began ||= mine.gather > 0
    }
    expect(began).toBe(true)
    expect(sim.readout(3)?.phase).toBe('settled')
  })

  it('seats a cue’s points clear of the control, in a wider band than a normal surface', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 13)
    const ring = cue(1, control, null)
    run(sim, [ring], 0, 1600)
    expect(sim.readout(1)?.phase).toBe('settled')
    const own = new DustChromeSim(DUST_CHROME_CEILING, 13)
    const plain = button(1, ring.rect)
    run(own, [plain], 0, 1600)

    const reach = (from: DustChromeSim) => {
      let inward = 0
      let sum = 0
      let n = 0
      for (let slot = 0; slot < from.pointCount; slot++) {
        const base = slot * DUST_POINT_STRIDE
        if (from.points[base + 2]! === 0) continue
        const d = signedDistance(ring.rect, from.points[base]!, from.points[base + 1]!)
        inward = Math.min(inward, d)
        sum += Math.abs(d)
        n++
      }
      return { inward, mean: sum / n }
    }
    // Stood 8px off, no point comes nearer the control than about 4px (3px of band, and a px of
    // the settled current): the gap is what makes it a ring round the control rather than a
    // thicker edge of it.
    expect(reach(sim).inward).toBeGreaterThanOrEqual(-4.2)
    expect(reach(sim).mean).toBeGreaterThan(reach(own).mean * 4)
    // Larger and brighter than the same rim's own dust — read where the pulse crosses its rest.
    sim.step([ring], 1800, false, view)
    own.step([plain], 1800, false, view)
    expect(spread(sim, ring.rect).radius).toBeGreaterThan(spread(own, ring.rect).radius * 1.1)
    expect(spread(sim, ring.rect).alpha).toBeGreaterThan(spread(own, ring.rect).alpha * 1.2)
  })

  it('drifts a seated cue round its rim and pulses it at the period its owner names, and does neither under reduced motion', () => {
    const ring = cue(1, control, null, { pulseMs: 1000 })
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 14)
    run(sim, [ring], 0, 2000)
    const before = sim.points.slice()
    run(sim, [ring], 2016, 2512)
    expect(largestMove(before, sim)).toBeGreaterThan(5)
    // Brightest a quarter of the way through the period, dimmest at three quarters.
    sim.step([ring], 3250, false, view)
    const high = spread(sim, ring.rect).alpha
    sim.step([ring], 3750, false, view)
    const low = spread(sim, ring.rect).alpha
    expect(high).toBeGreaterThan(low * 1.3)

    const still = new DustChromeSim(DUST_CHROME_CEILING, 14)
    run(still, [ring], 0, 2000, true)
    const rest = still.points.slice()
    still.step([ring], 3250, true, view)
    const restHigh = spread(still, ring.rect).alpha
    still.step([ring], 3750, true, view)
    expect(largestMove(rest, still)).toBeLessThan(0.01)
    expect(spread(still, ring.rect).alpha).toBeCloseTo(restHigh, 5)
  })

  it('hands a going cue’s own points to the cue that takes over, and they cross without a jump', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 15)
    const a = button(1, control)
    const b = button(2, next)
    const first = cue(3, control, 1)
    run(sim, [a, b, first], 0, 1600)
    const ownA = around(sim, control) - sim.heldBy(3)
    const ownB = around(sim, next)

    const second = cue(4, next, 2)
    const going = { ...first, leaving: true }
    sim.step([a, b, going, second], 1616, false, view)
    // Everything the old cue had is the new one's, with the rest emitted beside it: on the first
    // frame the whole of the new cue is still round the old control.
    expect(sim.heldBy(3)).toBe(0)
    expect(sim.heldBy(4)).toBe(dustRequest('cue', rimPerimeter(second.rect)).request)
    expect(around(sim, control)).toBe(ownA + sim.heldBy(4))
    expect(around(sim, next)).toBe(ownB)

    expect(worstMove(sim, [a, b, going, second], 1632, 1616 + 2600)).toBeLessThan(140)
    expect(around(sim, next)).toBe(ownB + sim.heldBy(4))
    expect(around(sim, control)).toBe(ownA)
    expect(sim.readout(4)?.phase).toBe('settled')
  })

  it('brings a cue’s dust from where the last one stood while that is recent, and from the sky once it is not', () => {
    const a = button(1, control)
    const b = button(2, next)
    const first = cue(3, control, 1)
    const second = cue(4, next, 2)
    const wants = dustRequest('cue', rimPerimeter(second.rect)).request

    // The old cue is dropped outright and the new one mounts three frames later (a step whose
    // ring is re-created rather than moved).
    const soon = new DustChromeSim(DUST_CHROME_CEILING, 16)
    run(soon, [a, b, first], 0, 1600)
    run(soon, [a, b], 1616, 1648)
    const ownA = around(soon, control)
    soon.step([a, b, second], 1664, false, view)
    expect(soon.heldBy(4)).toBe(wants)
    expect(around(soon, control)).toBe(ownA + wants)

    // A second later there is no trail to follow: an ordinary gather out of the sky.
    const late = new DustChromeSim(DUST_CHROME_CEILING, 16)
    run(late, [a, b, first], 0, 1600)
    run(late, [a, b], 1616, 1616 + 1000)
    const lateA = around(late, control)
    late.step([a, b, second], 1616 + 1016, false, view)
    expect(late.heldBy(4)).toBe(wants)
    expect(around(late, control)).toBe(lateA)
  })

  it('flies a cue that is pointed at another control from where it stands, rather than re-seating it', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 17)
    const a = button(1, control)
    const b = button(2, next)
    run(sim, [a, b, cue(3, control, 1)], 0, 1600)
    const held = sim.heldBy(3)
    const ownA = around(sim, control) - held
    const ownB = around(sim, next)

    const moved = [a, b, cue(3, next, 2)]
    sim.step(moved, 1616, false, view)
    // The points it had are still round the control they were on…
    expect(around(sim, control)).toBeGreaterThanOrEqual(ownA + held)
    expect(worstMove(sim, moved, 1632, 1616 + 2600)).toBeLessThan(140)
    // …and round the new one once they have crossed.
    expect(around(sim, next)).toBe(ownB + sim.heldBy(3))
    expect(around(sim, control)).toBe(ownA)
  })

  it('holds a going cue’s seats for a moment before it scatters, so the cue that takes over finds them', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 18)
    const ring = cue(1, control, null)
    const going = { ...ring, leaving: true }
    run(sim, [ring], 0, 1600)
    run(sim, [going], 1616, 1616 + 112)
    expect(sim.readout(1)?.gather).toBe(1)
    run(sim, [going], 1616 + 128, 1616 + 400)
    expect(sim.readout(1)!.gather).toBeLessThan(1)

    // Reduced motion has no travel to wait for: the fade starts at once.
    const reduced = new DustChromeSim(DUST_CHROME_CEILING, 18)
    run(reduced, [ring], 0, 1600, true)
    run(reduced, [going], 1616, 1632, true)
    expect(reduced.readout(1)!.gather).toBeLessThan(1)
  })

  it('carries no cue across under reduced motion: the old fades where it is, the new fades in seated', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 19)
    const a = button(1, control)
    const b = button(2, next)
    const first = cue(3, control, 1)
    run(sim, [a, b, first], 0, 1600, true)
    const had = sim.heldBy(3)
    const ownB = around(sim, next)
    sim.step([a, b, { ...first, leaving: true }, cue(4, next, 2)], 1616, true, view)
    expect(sim.heldBy(3)).toBe(had)
    expect(around(sim, next)).toBe(ownB + sim.heldBy(4))
  })

  // ── Normal and accented particles ────────────────────────────────────────────────
  const contained = (id: number, rect: DustChromeRect, extra: Partial<DustFrameSurface> = {}) =>
    open(id, rect, { kind: 'button-contained', ...extra })
  /** How far from `rect`'s boundary its points sit: the furthest outside, and the mean. */
  const hold = (sim: DustChromeSim, rect: DustChromeRect) => {
    let outward = 0
    let sum = 0
    let alpha = 0
    let n = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (sim.points[base + 2]! === 0) continue
      const d = signedDistance(rect, sim.points[base]!, sim.points[base + 1]!)
      outward = Math.max(outward, d)
      sum += Math.abs(d)
      alpha += sim.points[base + 3]!
      n++
    }
    return { outward, mean: sum / n, alpha: alpha / n, n }
  }

  it('keeps all button faces on the same dark and colours the actual particles', () => {
    const sim = new DustChromeSim()
    sim.setChromeColors({
      dust: [
        [0.6, 0.5, 1],
        [0.7, 0.6, 1],
        [0.8, 0.7, 1],
      ],
      danger: [0.9, 0.4, 0.4],
      secondary: [0.78, 0.92, 0.33],
      tertiary: [0, 0.82, 0.65],
      neutral: [0.72, 0.72, 0.72],
      warning: [1, 0.62, 0.2],
      success: [0.4, 1, 0.45],
    })
    const action = contained(1, control, { tone: 'danger' })
    const ringRect = { ...control, y: 600 }
    const ring = button(2, ringRect, { tone: 'secondary' })
    run(sim, [action, ring], 0, 2000)
    const body = bodyAt(sim, control)!
    const other = bodyAt(sim, ringRect)!
    expect(body.alpha).toBeCloseTo(other.alpha)
    expect(body.tint).toEqual(other.tint)
    const glint = sim.glint.indexOf(1) * 3
    expect([...sim.tints.slice(glint, glint + 3)]).toEqual([1, 1, 1])
    const i = sim.glint.indexOf(0) * 3
    const shades = new Set<string>()
    for (const tone of [
      'primary',
      'secondary',
      'tertiary',
      'neutral',
      'warning',
      'danger',
      'success',
    ] as const) {
      sim.step([{ ...action, tone }, ring], 2016, false, view)
      shades.add(sim.tints.slice(i, i + 3).join(','))
    }
    expect(shades.size).toBe(7)
    expect(sim.readout(1)?.phase).toBe('settled')
  })

  it('uploads tint only after changes and blends it across a hand-off', () => {
    const sim = new DustChromeSim()
    sim.setChromeColors({ secondary: [0, 1, 0], danger: [1, 0, 0] })
    const source = button(1, control, { tone: 'danger' })
    const destination = button(2, next, { tone: 'secondary', originId: 1 })
    run(sim, [source], 0, 1200)
    const version = sim.tintVersion
    const i = sim.glint.indexOf(0) * 3
    const initial = sim.tints[i]!
    run(sim, [{ ...source, hovered: true, brightness: 0.5 }], 1216, 2000)
    expect(sim.tintVersion).toBe(version)
    sim.step([{ ...source, leaving: true }, destination], 2016, false, view)
    expect(sim.tints[i]).toBe(initial)
    run(sim, [destination], 2032, 2464)
    const midway = sim.tints[i]!
    expect(midway).toBeLessThan(initial)
    run(sim, [destination], 2480, 3600)
    expect(sim.tints[i]).toBeLessThan(midway)
    const landed = sim.tintVersion
    sim.step([destination], 3616, false, view)
    expect(sim.tintVersion).toBe(landed)
    sim.setChromeColors({ secondary: [1, 0, 0] })
    sim.step([destination], 3632, false, view)
    expect(sim.tints[i]).toBe(1)
    expect(sim.tintVersion).toBeGreaterThan(landed)
  })

  it('applies brightness to points alone and contains invalid multipliers', () => {
    const sim = new DustChromeSim()
    const measure = (brightness: number) => {
      run(sim, [contained(1, control, { brightness })], 0, 800, true)
      expect(bodyAt(sim, control)!.alpha).toBeCloseTo(0.8)
      return spread(sim, control).alpha
    }
    const base = measure(1)
    expect(measure(0.5)).toBeCloseTo(base / 2)
    expect(measure(-1)).toBe(0)
    expect(measure(Number.NaN)).toBeCloseTo(base)
    expect(measure(Number.POSITIVE_INFINITY)).toBeCloseTo(base)
    expect(measure(2)).toBeGreaterThan(base)
    expect(measure(8)).toBeCloseTo(measure(2))
  })

  it('gives normal controls a fine broken edge while an explicit accent spreads across a band', () => {
    const rect = { ...control, width: 120, height: 32 }
    const sim = new DustChromeSim()
    const normal = contained(1, rect, { primary: true, emphasis: 'normal' })
    run(sim, [normal], 0, 1500)
    const plain = hold(sim, rect)
    expect(plain.mean).toBeGreaterThan(0.15)
    expect(plain.mean).toBeLessThan(0.55)
    expect(plain.outward).toBeGreaterThan(1)
    // Sample the point discs at the boundary. Thin breaks are intentional and a long bare
    // stretch means a control has lost its outline. Exercise the motion and the pointer too.
    const sample = { x: 0, y: 0, nx: 0, ny: 0 }
    const samples = Math.ceil(rimPerimeter(rect) * 2)
    let bare = 0
    for (let t = 1504; t < 2500; t += 128) {
      sim.step([normal], t, false, view, { x: rect.x + 20, y: rect.y })
      let gap = 0
      let longest = 0
      for (let n = 0; n < samples; n++) {
        rimPoint(rect, n / samples, sample)
        let covered = false
        for (let slot = 0; slot < sim.pointCount; slot++) {
          const i = slot * DUST_POINT_STRIDE
          const dx = sim.points[i]! - sample.x
          const dy = sim.points[i + 1]! - sample.y
          if (dx * dx + dy * dy <= sim.points[i + 2]! ** 2) {
            covered = true
            break
          }
        }
        if (!covered) bare++
        gap = covered ? 0 : gap + 1
        longest = Math.max(gap, longest)
      }
      expect(longest).toBeLessThan(8)
    }
    expect(bare).toBeGreaterThan(0)
    expect(bare).toBeLessThan(samples * 8 * 0.16)

    const accent = contained(1, rect, { primary: false, emphasis: 'accent' })
    run(sim, [accent], 2512, 3600)
    const broad = hold(sim, rect)
    expect(broad.mean).toBeGreaterThan(plain.mean * 4)
    expect(broad.outward).toBeGreaterThan(6)
    expect(broad.n).toBeGreaterThan(plain.n)
    expect(broad.alpha).toBeGreaterThan(plain.alpha)
    for (let i = 0; i < sim.pointCount * DUST_POINT_STRIDE; i += DUST_POINT_STRIDE) {
      expect(signedDistance(rect, sim.points[i]!, sim.points[i + 1]!)).toBeGreaterThan(-4)
    }
  })

  it('fades the inner edge completely under a cue while keeping the label and backing', () => {
    const sim = new DustChromeSim()
    const target = contained(1, control, { primary: true })
    run(sim, [target], 0, 1600)
    const alone = hold(sim, control)
    const ring = cue(2, control, 1)
    run(sim, [target, ring], 1616, 3200)
    expect(sim.readout(2)?.phase).toBe('settled')
    const count = sim.pointCount
    // The target registered first and owns the initial slots.
    let max = 0,
      alpha = 0
    for (let slot = 0; slot < sim.heldBy(1); slot++) {
      const i = slot * DUST_POINT_STRIDE
      max = Math.max(max, signedDistance(control, sim.points[i]!, sim.points[i + 1]!))
      alpha += sim.points[i + 3]!
    }
    expect(count).toBeGreaterThan(alone.n)
    expect(max).toBeLessThan(4)
    expect(alpha).toBe(0)
    expect(sim.readout(1)?.content).toBe(1)
    expect(bodyAt(sim, control)?.alpha).toBeCloseTo(0.8)
    run(sim, [target, { ...ring, leaving: true }], 3216, 4000)
    run(sim, [target], 4016, 5000)
    const reference = new DustChromeSim()
    run(reference, [target], 0, 5000)
    expect(hold(sim, control)).toEqual(hold(reference, control))
  })
  // ── Text controls ─────────────────────────────────────────────────────────────────────────────

  const label: DustChromeRect = { x: 400, y: 300, width: 96, height: 32, radii: [6, 6, 6, 6] }
  // The label is smaller than its hit target. The small Button has 12px horizontal padding
  // and 14px type. Protect a little extra room for the glyphs and the motes' own radii.
  const ink: DustChromeRect = { x: 410, y: 307, width: 76, height: 18, radii: [3, 3, 3, 3] }
  const text = (id: number, extra: Partial<DustFrameSurface> = {}) =>
    open(id, label, { kind: 'button-text', ...extra })
  /** The drawn motes of a sim that holds only one surface: position and alpha by slot. */
  const motes = (sim: DustChromeSim) => {
    const out: { slot: number; x: number; y: number; alpha: number }[] = []
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const i = slot * DUST_POINT_STRIDE
      if (sim.points[i + 2]! === 0) continue
      out.push({ slot, x: sim.points[i]!, y: sim.points[i + 1]!, alpha: sim.points[i + 3]! })
    }
    return out
  }
  const inside = (rect: DustChromeRect, x: number, y: number) =>
    x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height

  it('holds no points on a text control at rest, and a dense cloud in its padding on hover or focus', () => {
    const rest = new DustChromeSim()
    run(rest, [text(1)], 0, 1500)
    expect(rest.heldBy(1)).toBe(0)
    expect(motes(rest)).toEqual([])
    expect(dustRequest('button-text', rimPerimeter(label)).request).toBe(0)
    expect(dustRequest('button-text', rimPerimeter(label)).min).toBe(0)

    for (const state of [{ hovered: true }, { focused: true }]) {
      const sim = new DustChromeSim()
      run(sim, [text(1, state)], 0, 1500)
      const held = sim.heldBy(1)
      expect(held).toBeGreaterThan(140)
      expect(held).toBeLessThanOrEqual(TEXT_CLOUD_MAX)
      expect(held).toBeLessThanOrEqual(sim.capacity)
      expect(held).toBe(dustRequest('button-text', rimPerimeter(label), { lit: true }).request)
      const drawn = motes(sim)
      expect(drawn.length).toBe(held)
      let sum = 0
      let sumSq = 0
      for (const { slot, x, y, alpha } of drawn) {
        expect(alpha).toBeGreaterThan(0)
        expect(sim.falloff[slot * 2 + 1]).toBeGreaterThan(0)
        expect(sim.falloff[slot * 2 + 1]).toBeLessThan(DUST_SEAT.reach / 2)
        // Never on the glyphs: every mote keeps its gap off the label's box.
        const away = signedDistance(ink, x, y)
        expect(away).toBeGreaterThanOrEqual(TEXT_CLOUD_GAP - 1e-6)
        sum += away
        sumSq += away * away
      }
      // Motes, not a seam: the spread across the rim is far wider than a normal seam's band.
      const mean = sum / drawn.length
      const deviation = Math.sqrt(sumSq / drawn.length - mean * mean)
      expect(deviation).toBeGreaterThan(NORMAL_BAND * 4)
      expect(drawn.filter(({ x, y }) => inside(label, x, y)).length).toBeGreaterThan(held * 0.75)
    }

    // A disabled control under the pointer does not answer it.
    const disabled = new DustChromeSim()
    run(disabled, [text(1, { hovered: true, disabled: true })], 0, 1500)
    expect(disabled.heldBy(1)).toBe(0)
  })

  it('keeps the full-width sign-up switch cloud over its centred text', () => {
    const sim = new DustChromeSim()
    const full = { ...label, width: 336, height: 40 }
    const center = full.x + full.width / 2
    run(sim, [text(1, { rect: full, labelWidth: 80, hovered: true })], 0, 1500)
    const drawn = motes(sim)
    expect(drawn.length).toBeGreaterThan(140)
    expect(Math.max(...drawn.map(({ x }) => Math.abs(x - center)))).toBeLessThan(58)
    expect(full.width).toBe(336)
  })

  it('drifts each mote on its own, parts the cloud around the pointer, and drifts it off when the hand leaves', () => {
    const sim = new DustChromeSim()
    const hovered = text(1, { hovered: true })
    run(sim, [hovered], 0, 1500)
    const before = motes(sim)
    sim.step([hovered], 1516, false, view)
    const after = motes(sim)
    // Each drifts: the cloud moves between frames, and not as one rigid shift.
    const moves = after.map((m, i) => Math.hypot(m.x - before[i]!.x, m.y - before[i]!.y))
    expect(Math.max(...moves)).toBeGreaterThan(0)
    expect(new Set(moves.map((m) => m.toFixed(4))).size).toBeGreaterThan(1)

    // The pointer over the label parts the motes within its reach, frame after frame.
    const pointer = { x: label.x + label.width / 2, y: label.y + label.height / 2 }
    const free = new DustChromeSim()
    const parted = new DustChromeSim()
    run(free, [hovered], 0, 1500)
    run(parted, [hovered], 0, 1500)
    for (let t = 1516; t <= 1800; t += 16) {
      free.step([hovered], t, false, view)
      parted.step([hovered], t, false, view, pointer)
      const loose = motes(free)
      const pushed = motes(parted)
      let near = 0
      loose.forEach((m, i) => {
        const d = Math.hypot(m.x - pointer.x, m.y - pointer.y)
        if (d >= 110) return
        near++
        const p = pushed[i]!
        expect(Math.hypot(p.x - pointer.x, p.y - pointer.y)).toBeGreaterThan(d)
        expect(signedDistance(ink, p.x, p.y)).toBeGreaterThanOrEqual(TEXT_CLOUD_GAP - 1e-6)
      })
      expect(near).toBeGreaterThan(0)
      expect(pushed.filter(({ x, y }) => inside(label, x, y)).length).toBeGreaterThan(
        pushed.length * 0.7,
      )
    }

    // The hand leaves: the cloud drifts outward as it fades, then gives every mote back.
    const away = text(1)
    const settledMean =
      motes(sim).reduce((sum, m) => sum + signedDistance(label, m.x, m.y), 0) / motes(sim).length
    run(sim, [away], 1532, 1700)
    const going = motes(sim)
    expect(going.length).toBeGreaterThan(0)
    const goingMean =
      going.reduce((sum, m) => sum + signedDistance(label, m.x, m.y), 0) / going.length
    expect(goingMean).toBeGreaterThan(settledMean)
    run(sim, [away], 1716, 2400)
    expect(sim.heldBy(1)).toBe(0)
    expect(motes(sim)).toEqual([])
  })

  // ── A text control's cloud is as visible as it is gathered, and leaves nothing behind (UI-65) ──

  /** The points are Float32: a bound is met to its rounding. */
  const F32 = 1e-6
  /** Three neighbouring toolbar controls, far enough apart that no mote can belong to two. */
  const toolbar: readonly DustChromeRect[] = [0, 1, 2].map((i) => ({
    ...label,
    x: 100 + i * 160,
  }))
  /** The cloud clock a control's hand drives, as the sim walks it: up over `TEXT_CLOUD_IN_MS`,
   *  down over `TEXT_CLOUD_OUT_MS`, one frame at a time. */
  const walk = (cloud: number, lit: boolean, dt: number) =>
    Math.min(1, Math.max(0, cloud + (lit ? dt / TEXT_CLOUD_IN_MS : -dt / TEXT_CLOUD_OUT_MS)))
  /** The drawn motes that belong to `rect`: those within reach of its box. */
  const motesOf = (sim: DustChromeSim, rect: DustChromeRect) =>
    motes(sim).filter(({ x, y }) => signedDistance(rect, x, y) < 30)
  const peak = (list: readonly { alpha: number }[]) =>
    list.reduce((most, { alpha }) => Math.max(most, alpha), 0)
  /** What a control's motes show once it is wholly gathered, by slot: the resting light. */
  const resting = (extra: Partial<DustFrameSurface> = {}) => {
    const sim = new DustChromeSim()
    run(sim, [text(1, { hovered: true, ...extra })], 0, 1500)
    const alpha = new Map<number, number>()
    const reach = new Map<number, number>()
    for (const mote of motes(sim)) {
      alpha.set(mote.slot, mote.alpha)
      reach.set(mote.slot, sim.falloff[mote.slot * 2 + 1]!)
    }
    return { alpha, reach }
  }

  it('draws no mote or seat stronger than its resting light times the share of the cloud gathered', () => {
    const rest = resting()
    const restMax = Math.max(...rest.alpha.values())
    expect(restMax).toBeGreaterThan(0.5)
    expect(cloudShare(0)).toBe(0)
    expect(cloudShare(1)).toBe(1)

    for (const source of ['hover', 'focus'] as const) {
      const on = source === 'hover' ? { hovered: true } : { focused: true }
      // Gathering, one frame at a time, then dispersing: the same bound at every frame of both.
      const sim = new DustChromeSim()
      let cloud = 0
      sim.step([text(1)], 0, false, view)
      let seen = 0
      for (let frame = 1; frame <= 40; frame++) {
        const lit = frame <= 20
        cloud = walk(cloud, lit, 16)
        sim.step([text(1, lit ? on : {})], frame * 16, false, view)
        const share = cloudShare(cloud)
        for (const mote of motes(sim)) {
          seen++
          // The core: never above its own resting alpha times the share.
          expect(mote.alpha).toBeLessThanOrEqual(rest.alpha.get(mote.slot)! * share + F32)
          // The seat: the ring under the core grows with the cloud the same way.
          expect(sim.falloff[mote.slot * 2 + 1]!).toBeLessThanOrEqual(
            rest.reach.get(mote.slot)! * share + F32,
          )
        }
      }
      expect(seen).toBeGreaterThan(1000)
    }

    // Half gathered, the strongest mote shows at most half the light a gathered cloud does, even
    // though its own stagger has long since brought it in.
    const half = new DustChromeSim()
    half.step([text(1)], 0, false, view)
    let cloud = 0
    for (let t = 16; cloud < 0.45; t += 16) {
      cloud = walk(cloud, true, 16)
      half.step([text(1, { hovered: true })], t, false, view)
    }
    expect(peak(motes(half))).toBeLessThanOrEqual(restMax * cloudShare(cloud) + F32)
    expect(peak(motes(half))).toBeLessThan(restMax * 0.5)
  })

  it('shows the pointer’s brightening only on top of the cloud’s share', () => {
    const rest = resting()
    const restMax = Math.max(...rest.alpha.values())
    const sim = new DustChromeSim()
    const pointer = { x: label.x + label.width / 2, y: label.y + label.height / 2 }
    let cloud = 0
    sim.step([text(1)], 0, false, view)
    for (let frame = 1; frame <= 11; frame++) {
      cloud = walk(cloud, true, 16)
      sim.step([text(1, { hovered: true })], frame * 16, false, view, pointer)
      // The pointer lifts a mote by at most 55%, never past what the cloud has gathered.
      expect(peak(motes(sim))).toBeLessThanOrEqual(restMax * 1.55 * cloudShare(cloud) + F32)
    }
  })

  it('holds no point on a text control once the disperse has run, however briefly or often it was crossed', () => {
    const settled = (sim: DustChromeSim, id = 1) => {
      expect(sim.heldBy(id)).toBe(0)
    }
    // One crossing shorter than the gather: three frames, then the hand leaves.
    const brief = new DustChromeSim()
    brief.step([text(1)], 0, false, view)
    for (let frame = 1; frame <= 3; frame++) {
      brief.step([text(1, { hovered: true })], frame * 16, false, view)
    }
    expect(brief.heldBy(1)).toBeGreaterThan(0)
    let leftAt = 48
    let gone = 0
    for (let t = 64; t <= 48 + TEXT_CLOUD_OUT_MS * 2; t += 16) {
      brief.step([text(1)], t, false, view)
      if (gone === 0 && brief.heldBy(1) === 0) gone = t - leftAt
    }
    settled(brief)
    expect(motes(brief)).toEqual([])
    // Three frames up is 48 ms of a 180 ms gather: it only has that much to take back.
    expect(gone).toBeGreaterThan(0)
    expect(gone).toBeLessThanOrEqual(Math.ceil((48 / TEXT_CLOUD_IN_MS) * TEXT_CLOUD_OUT_MS) + 32)

    // Keyboard focus ends the same way.
    const focus = new DustChromeSim()
    run(focus, [text(1, { focused: true })], 0, 400)
    leftAt = 416
    run(focus, [text(1)], leftAt, leftAt + TEXT_CLOUD_OUT_MS + 32)
    settled(focus)
    expect(motes(focus)).toEqual([])

    // Repeated rapid crossings, each cut at a different frame, the hand returning before the
    // last one has gone: no frame is brighter than its share, and nothing is left at the end.
    const rest = resting()
    const restMax = Math.max(...rest.alpha.values())
    const rapid = new DustChromeSim()
    rapid.step([text(1)], 0, false, view)
    const crossings = [1, 4, 2, 9, 1, 6, 3, 12, 2, 5, 1, 8]
    const gaps = [1, 2, 5, 1, 3, 8, 2, 1, 4, 2, 6, 1]
    let t = 0
    let cloud = 0
    const frame = (lit: boolean) => {
      t += 16
      cloud = walk(cloud, lit, 16)
      rapid.step([text(1, lit ? { hovered: true } : {})], t, false, view)
      for (const mote of motes(rapid)) {
        expect(mote.alpha).toBeLessThanOrEqual(restMax * cloudShare(cloud) + F32)
      }
      // Nothing is held at the end of a frame on which the cloud is empty.
      if (cloud === 0) expect(rapid.heldBy(1)).toBe(0)
    }
    crossings.forEach((up, i) => {
      for (let n = 0; n < up; n++) frame(true)
      for (let n = 0; n < gaps[i]!; n++) frame(false)
    })
    for (let n = 0; n < Math.ceil(TEXT_CLOUD_OUT_MS / 16) + 3; n++) frame(false)
    settled(rapid)
    expect(motes(rapid)).toEqual([])
    expect(rapid.pointCount === 0 || peak(motes(rapid)) === 0).toBe(true)
  })

  it('lets each neighbouring text control’s cloud rise and fall on its own hand alone', () => {
    const sim = new DustChromeSim()
    const clouds = [0, 0, 0]
    const before = [0, 0, 0]
    const rest = resting()
    const restMax = Math.max(...rest.alpha.values())
    let t = 0
    /** One frame with control `lit` under the hand (or none): each control moves on its own. */
    const frame = (lit: number | null) => {
      t += 16
      const surfaces = toolbar.map((rect, i) => text(i + 1, { rect, hovered: i === lit }))
      sim.step(surfaces, t, false, view)
      toolbar.forEach((rect, i) => {
        const was = clouds[i]!
        clouds[i] = walk(was, i === lit, 16)
        const light = peak(motesOf(sim, rect))
        // Brighter only while this control is the one under the hand, dimmer otherwise.
        if (i === lit) expect(light).toBeGreaterThanOrEqual(before[i]! - F32)
        else expect(light).toBeLessThanOrEqual(before[i]! + F32)
        expect(light).toBeLessThanOrEqual(restMax * cloudShare(clouds[i]!) + F32)
        // A control the hand never reached, or has left for good, holds nothing.
        if (clouds[i] === 0) expect(sim.heldBy(i + 1)).toBe(0)
        before[i] = light
      })
    }
    frame(null)
    // Sweep left to right: each control for a few frames, a frame between them with no hand.
    const stays = [14, 5, 3, 9, 2]
    ;[0, 1, 2, 1, 0].forEach((i, step) => {
      for (let n = 0; n < stays[step]!; n++) frame(i)
      frame(null)
    })
    // A neighbour under the hand never lights the others while it is there.
    for (let n = 0; n < 40; n++) frame(2)
    expect(sim.heldBy(1)).toBe(0)
    expect(sim.heldBy(2)).toBe(0)
    expect(sim.heldBy(3)).toBeGreaterThan(0)
    expect(motesOf(sim, toolbar[0]!)).toEqual([])
    expect(motesOf(sim, toolbar[1]!)).toEqual([])
    // The hand leaves the toolbar: every control is empty once its disperse has run.
    for (let n = 0; n < Math.ceil(TEXT_CLOUD_OUT_MS / 16) + 3; n++) frame(null)
    for (const id of [1, 2, 3]) expect(sim.heldBy(id)).toBe(0)
    expect(motes(sim)).toEqual([])
  })

  it('gives a thinned cloud’s motes back on a crowded screen without leaving one brighter than its share', () => {
    // A pool that cannot hold three lit clouds: each control's share shrinks as the next lights.
    const sim = new DustChromeSim(260)
    const clouds = [0, 0, 0]
    const restMax = Math.max(...resting().alpha.values())
    let t = 0
    const frame = (lit: number | null) => {
      t += 16
      sim.step(
        toolbar.map((rect, i) => text(i + 1, { rect, hovered: i === lit })),
        t,
        false,
        view,
      )
      clouds.forEach((was, i) => (clouds[i] = walk(was, i === lit, 16)))
      expect(sim.heldBy(1) + sim.heldBy(2) + sim.heldBy(3)).toBeLessThanOrEqual(sim.capacity)
      toolbar.forEach((rect, i) => {
        for (const mote of motesOf(sim, rect)) {
          expect(mote.alpha).toBeLessThanOrEqual(restMax * cloudShare(clouds[i]!) + F32)
        }
        if (clouds[i] === 0) expect(sim.heldBy(i + 1)).toBe(0)
      })
    }
    frame(null)
    // Each control is left before its cloud is whole, so all three are lit and thinned at once.
    for (const i of [0, 1, 2, 1, 0, 2]) for (let n = 0; n < 8; n++) frame(i)
    expect(sim.heldBy(1) + sim.heldBy(2) + sim.heldBy(3)).toBeGreaterThan(0)
    for (let n = 0; n < Math.ceil(TEXT_CLOUD_OUT_MS / 16) + 3; n++) frame(null)
    for (const id of [1, 2, 3]) expect(sim.heldBy(id)).toBe(0)
    expect(motes(sim)).toEqual([])
  })

  it('lets a keyboard-focused control keep its cloud while the hand sweeps its neighbours', () => {
    const sim = new DustChromeSim()
    const draw = (hover: number | null, t: number) =>
      sim.step(
        toolbar.map((rect, i) => text(i + 1, { rect, hovered: i === hover, focused: i === 1 })),
        t,
        false,
        view,
      )
    for (let t = 0; t <= 400; t += 16) draw(null, t)
    const kept = peak(motesOf(sim, toolbar[1]!))
    expect(kept).toBeGreaterThan(0.3)
    // Sweeping the others neither dims nor brightens the focused one beyond its own light.
    for (let t = 416; t <= 1200; t += 16) {
      draw(t < 800 ? 0 : 2, t)
      expect(peak(motesOf(sim, toolbar[1]!))).toBeLessThanOrEqual(
        Math.max(...resting().alpha.values()) + F32,
      )
      expect(sim.heldBy(2)).toBeGreaterThan(0)
    }
    for (let t = 1216; t <= 2000; t += 16) draw(null, t)
    // The hovered ones are gone; the focused one stays, as keyboard focus should.
    expect(sim.heldBy(1)).toBe(0)
    expect(sim.heldBy(3)).toBe(0)
    expect(sim.heldBy(2)).toBeGreaterThan(0)
  })

  it('keeps the whole cloud on the first frame under reduced motion, as it was', () => {
    const rest = resting()
    const sim = new DustChromeSim()
    sim.step([text(1, { hovered: true })], 0, true, view)
    const first = motes(sim)
    expect(first.length).toBe(rest.alpha.size)
    for (const mote of first) {
      expect(mote.alpha).toBeCloseTo(rest.alpha.get(mote.slot)!, 9)
      expect(sim.falloff[mote.slot * 2 + 1]).toBeCloseTo(rest.reach.get(mote.slot)!, 9)
    }
  })

  it('shows a text control’s cloud still under reduced motion, and draws no body or lift for it', () => {
    const sim = new DustChromeSim()
    const hovered = text(1, { hovered: true })
    sim.step([hovered], 0, true, view)
    const first = motes(sim)
    expect(first.length).toBeGreaterThan(0)
    for (const mote of first) expect(mote.alpha).toBeGreaterThan(0)
    // No drift between frames, and no parting around the pointer.
    sim.step([hovered], 400, true, view)
    expect(motes(sim)).toEqual(first)
    sim.step([hovered], 800, true, view, { x: label.x + 10, y: label.y - 4 })
    expect(motes(sim)).toEqual(first)
    expect(sim.bodyCount).toBe(0)
    // The hand leaves: gone on that frame.
    sim.step([text(1)], 816, true, view)
    expect(sim.heldBy(1)).toBe(0)

    // Moving, hovered or not: a text control casts no body quad and no lift.
    for (const extra of [{}, { hovered: true }, { focused: true }]) {
      const moving = new DustChromeSim()
      run(moving, [text(1, extra)], 0, 1500)
      expect(moving.bodyCount).toBe(0)
    }
    expect(dustLiftOf('button-text', false)).toBeNull()
  })

  // ── A surface under an open Dialog or Sheet (UI-70) ──────────────────────────────────────────

  describe('a covered surface', () => {
    const spot: DustChromeRect = { x: 600, y: 120, width: 160, height: 40, radii: [8, 8, 8, 8] }
    const covering = (surface: DustFrameSurface): DustFrameSurface => ({
      ...surface,
      covered: true,
    })

    /** Every kind and state the cover has to reach, each as it would be drawn uncovered. */
    const cases: readonly [string, DustFrameSurface][] = [
      ['in-flow panel', open(1, panel)],
      ['field', open(1, spot, { kind: 'field' })],
      ['hovered contained button', open(1, spot, { kind: 'button-contained', hovered: true })],
      ['primary contained button', open(1, spot, { kind: 'button-contained', primary: true })],
      ['held control', open(1, spot, { kind: 'button-outlined', held: true })],
      ['pressed outlined button', open(1, spot, { kind: 'button-outlined', pressed: true })],
      ['accent outlined button', open(1, spot, { kind: 'button-outlined', emphasis: 'accent' })],
      ['hovered text button', text(1, { hovered: true })],
      ['keyboard-focused text button', text(1, { focused: true })],
    ]

    /** What the sim holds of one surface, frame by frame, as plain numbers a test can compare. */
    const frames = (
      sim: DustChromeSim,
      script: (t: number) => readonly DustFrameSurface[],
      to: number,
    ) => {
      const out: { points: number[]; bodies: number[]; readouts: (number | undefined)[] }[] = []
      for (let t = 0; t <= to; t += 16) {
        sim.step(script(t), t, false, view)
        out.push({
          points: Array.from(sim.points.subarray(0, sim.pointCount * DUST_POINT_STRIDE)),
          bodies: Array.from(sim.bodies.subarray(0, sim.bodyCount * DUST_BODY_STRIDE)),
          readouts: [sim.readout(1)?.content, sim.readout(2)?.content, sim.readout(3)?.content],
        })
      }
      return out
    }

    it('leaves every frame as it was when `covered` is left out or false', () => {
      const scene = (flag: boolean | undefined) => {
        const extra = flag === undefined ? {} : { covered: flag }
        const modal = open(9, panel, { scrim: true, ...extra })
        const hud = open(1, spot, { kind: 'button-contained', hovered: true, ...extra })
        const under = open(
          2,
          { x: 200, y: 150, width: 160, height: 40, radii: [8, 8, 8, 8] },
          extra,
        )
        const inside = open(
          3,
          { x: 150, y: 300, width: 120, height: 36, radii: [8, 8, 8, 8] },
          {
            parentId: 9,
            kind: 'field',
            ...extra,
          },
        )
        const plain = text(4, { hovered: true, ...extra })
        return (t: number) =>
          t < 1000
            ? [hud, under, plain]
            : t < 2600
              ? [hud, under, plain, modal, inside]
              : [hud, under, plain]
      }
      const record = (flag: boolean | undefined) => {
        const sim = new DustChromeSim(DUST_CHROME_CEILING, 3)
        return frames(sim, scene(flag), 3600)
      }
      const reference = record(undefined)
      expect(reference.length).toBeGreaterThan(200)
      expect(record(false)).toEqual(reference)
    })

    it.each(cases)(
      'draws none of a %s once the cover has eased in, and reports no content',
      (_, surface) => {
        const sim = new DustChromeSim()
        run(sim, [surface], 0, 1500)
        const shown = surface.kind === 'button-text' ? 'cloud' : 'seam'
        expect(sim.heldBy(1), shown).toBeGreaterThan(0)
        expect(sim.readout(1)?.content).toBe(1)

        // The cover eases in, it does not cut: a few frames on, some of it is still there.
        run(sim, [covering(surface)], 1516, 1580)
        expect(sim.readout(1)?.content).toBeGreaterThan(0)
        expect(sim.readout(1)?.content).toBeLessThan(1)

        run(sim, [covering(surface)], 1596, 3000)
        expect(sim.heldBy(1)).toBe(0)
        expect(sim.slotsInUse).toBe(0)
        expect(motes(sim)).toEqual([])
        expect(sim.bodyCount).toBe(0)
        // The surface is not scattered: it is still whole, just out of sight.
        expect(sim.readout(1)?.content).toBe(0)
        expect(sim.readout(1)?.gather).toBe(1)
        expect(sim.readout(1)?.phase).toBe('settled')
      },
    )

    it('draws no face or lift for a covered Sheet, whose own scrim still dims the sky', () => {
      const sim = new DustChromeSim()
      const sheet = open(2, { ...panel, x: 900, width: 300 }, { scrim: true, covered: true })
      const behind = open(1, panel)
      run(sim, [behind, sheet], 0, 2500)
      // A Dialog above the Sheet covers it: its face, lift, dust and content are gone.
      expect(bodyAt(sim, sheet.rect)).toBeNull()
      expect(sim.heldBy(2)).toBe(0)
      expect(sim.readout(2)?.content).toBe(0)
      // What is left is the one dim ahead of the bodies and the face of the chrome behind it.
      expect(sim.bodyCount).toBe(2)
      expect(sim.bodies[2]).toBeGreaterThan(view.width)
      expect(bodyAt(sim, behind.rect)).not.toBeNull()
    })

    it('treats a covered text button as neither hovered nor focused, whatever the DOM last said', () => {
      const sim = new DustChromeSim()
      run(sim, [text(1, { hovered: true, focused: true, pressed: true, covered: true })], 0, 1500)
      expect(sim.heldBy(1)).toBe(0)
      expect(motes(sim)).toEqual([])
      // Uncovered under the same hand, the cloud lights as it always did.
      run(sim, [text(1, { hovered: true, focused: true })], 1516, 2600)
      expect(sim.heldBy(1)).toBeGreaterThan(140)
    })

    it('takes a cue down with the surface it circles, and a cue alone is not told', () => {
      const sim = new DustChromeSim()
      const target = open(1, spot, { kind: 'button-contained' })
      const ring = open(2, stood(spot), { kind: 'cue', parentId: 1, aboveScrim: true })
      run(sim, [target, ring], 0, 2500)
      expect(sim.heldBy(2)).toBeGreaterThan(0)
      expect(sim.readout(2)?.content).toBe(1)

      run(sim, [covering(target), ring], 2516, 4200)
      expect(sim.heldBy(1)).toBe(0)
      expect(sim.heldBy(2)).toBe(0)
      expect(sim.readout(2)?.content).toBe(0)
      expect(sim.slotsInUse).toBe(0)

      // The ring's own flag never covers it while what it circles is not covered.
      const free = new DustChromeSim()
      run(free, [target, covering(ring)], 0, 2500)
      expect(free.heldBy(2)).toBeGreaterThan(0)
      expect(free.readout(2)?.content).toBe(1)
    })

    it.each([
      ['toast', { kind: 'toast' as const }],
      ['tooltip', { kind: 'tooltip' as const }],
      ['surface above the scrim', { kind: 'button-contained' as const, aboveScrim: true }],
    ])('leaves a %s alone: the registry never covers one, and this is the backstop', (_, extra) => {
      const sim = new DustChromeSim()
      const shown = open(1, spot, { ...extra, covered: true })
      run(sim, [shown], 0, 3000)
      expect(sim.heldBy(1)).toBe(dustRequest(extra.kind, rimPerimeter(spot)).request)
      expect(sim.readout(1)?.content).toBe(1)
      expect(sim.bodyCount).toBe(1)
      expect(spread(sim, spot).alpha).toBeGreaterThan(0.1)
    })

    it('comes back seated in place when the cover lifts: never scattered, never gathered again', () => {
      const sim = new DustChromeSim()
      const reference = new DustChromeSim()
      const shown = open(1, panel)
      run(sim, [shown], 0, 1500)
      run(reference, [shown], 0, 4400)
      const request = dustRequest('panel', rimPerimeter(panel)).request
      expect(sim.heldBy(1)).toBe(request)
      const seated = spread(sim, panel)
      run(sim, [covering(shown)], 1516, 3000)
      expect(sim.heldBy(1)).toBe(0)

      const phases = new Set<string>()
      let before = 0
      let first = true
      for (let t = 3016; t <= 4400; t += 16) {
        sim.step([shown], t, false, view)
        const readout = sim.readout(1)!
        phases.add(readout.phase)
        expect(readout.gather).toBe(1)
        // No mote ever flies in from the halo.
        expect(spread(sim, panel).far).toBe(0)
        expect(readout.content).toBeGreaterThanOrEqual(before)
        if (first) {
          // The same frame it lifts, the surface is on its way back, not still gone.
          expect(sim.heldBy(1)).toBe(request)
          expect(readout.content).toBeGreaterThan(0)
          first = false
        }
        before = readout.content
      }
      expect([...phases]).toEqual(['settled'])
      expect(before).toBeCloseTo(1, 2)
      expect(spread(sim, panel).n).toBe(seated.n)
      expect(spread(sim, panel).alpha).toBeCloseTo(seated.alpha, 1)
      expect(bodyAt(sim, panel)?.alpha).toBeCloseTo(bodyAt(reference, panel)!.alpha, 2)
    })

    it('turns back from where it is when the cover lifts before it has eased in', () => {
      const sim = new DustChromeSim()
      const shown = open(1, spot, { kind: 'button-contained' })
      run(sim, [shown], 0, 1500)
      const held = sim.heldBy(1)
      run(sim, [covering(shown)], 1516, 1596)
      const partway = sim.readout(1)!.content
      expect(partway).toBeGreaterThan(0)
      expect(partway).toBeLessThan(1)
      // Nothing was given back yet, so nothing has to be taken up again.
      expect(sim.heldBy(1)).toBe(held)
      run(sim, [shown], 1612, 2400)
      expect(sim.heldBy(1)).toBe(held)
      expect(sim.readout(1)?.content).toBeCloseTo(1, 2)
      expect(sim.readout(1)?.phase).toBe('settled')
    })

    it('gives a surface first seen under a cover its seat, whole, once the cover lifts', () => {
      const sim = new DustChromeSim()
      const shown = open(1, panel)
      run(sim, [covering(shown)], 0, 2400)
      expect(sim.heldBy(1)).toBe(0)
      expect(sim.readout(1)?.gather).toBe(1)
      sim.step([shown], 2416, false, view)
      expect(sim.readout(1)?.phase).toBe('settled')
      run(sim, [shown], 2432, 3600)
      expect(spread(sim, panel).far).toBe(0)
      expect(sim.readout(1)?.content).toBeCloseTo(1, 2)
    })

    it('hands the freed points back to the shared pool, and takes them from it on return', () => {
      const request = dustRequest('panel', rimPerimeter(panel)).request
      // A pool that cannot serve two panels in full.
      const sim = new DustChromeSim(Math.round(request * 1.4), 5)
      const other = open(2, { ...panel, x: 700 })
      const kept = open(1, panel)
      // `other` is served first, so `kept` is the one the crowd thins.
      run(sim, [other, kept], 0, 1500)
      expect(sim.heldBy(1) + sim.heldBy(2)).toBeLessThanOrEqual(sim.capacity)
      expect(sim.heldBy(1)).toBeLessThan(request)

      run(sim, [covering(other), kept], 1516, 3200)
      expect(sim.heldBy(2)).toBe(0)
      expect(sim.heldBy(1)).toBe(request)
      expect(sim.slotsInUse).toBe(request)

      run(sim, [other, kept], 3216, 5000)
      expect(sim.heldBy(2)).toBeGreaterThan(0)
      expect(sim.heldBy(1) + sim.heldBy(2)).toBeLessThanOrEqual(sim.capacity)
      expect(sim.slotsInUse).toBe(sim.heldBy(1) + sim.heldBy(2))
    })

    it('is complete on the frame the flag changes under reduced motion, both ways', () => {
      const request = dustRequest('panel', rimPerimeter(panel)).request
      const reference = new DustChromeSim()
      const sim = new DustChromeSim()
      const shown = open(1, panel)
      for (const each of [reference, sim]) {
        each.step([shown], 0, true, view)
        each.step([shown], 16, true, view)
      }
      expect(sim.heldBy(1)).toBe(request)
      expect(sim.readout(1)?.content).toBe(1)

      sim.step([covering(shown)], 32, true, view)
      expect(sim.heldBy(1)).toBe(0)
      expect(motes(sim)).toEqual([])
      expect(sim.bodyCount).toBe(0)
      expect(sim.readout(1)?.content).toBe(0)

      sim.step([shown], 48, true, view)
      // A surface that was never covered has long since finished its own fade-in.
      reference.step([shown], 600, true, view)
      expect(sim.heldBy(1)).toBe(request)
      expect(sim.readout(1)?.content).toBe(1)
      expect(sim.readout(1)?.phase).toBe('settled')
      // Every point is fully there, not fading in: as bright as one that was never covered.
      expect(spread(sim, panel).alpha).toBeCloseTo(spread(reference, panel).alpha, 2)
      expect(bodyAt(sim, panel)?.alpha).toBeCloseTo(bodyAt(reference, panel)!.alpha, 6)
    })

    it('does the same for a hovered text button under reduced motion', () => {
      const sim = new DustChromeSim()
      const hovered = text(1, { hovered: true })
      sim.step([hovered], 0, true, view)
      expect(motes(sim).length).toBeGreaterThan(140)
      sim.step([covering(hovered)], 16, true, view)
      expect(sim.heldBy(1)).toBe(0)
      expect(motes(sim)).toEqual([])
      sim.step([hovered], 32, true, view)
      const back = motes(sim)
      expect(back.length).toBeGreaterThan(140)
      for (const mote of back) expect(mote.alpha).toBeGreaterThan(0)
    })
  })
})

describe('DustChromeRoster', () => {
  const box = { left: 0, top: 0, width: 1280, height: 800 }
  const rect: DustChromeRect = { x: 100, y: 100, width: 200, height: 60, radii: [8, 8, 8, 8] }

  const surface = (
    id: number,
    extra: Partial<DustChromeSurface> & { rect?: DustChromeRect | null } = {},
  ) => {
    const record = {
      id,
      kind: 'panel' as const,
      scrim: false,
      primary: false,
      parentId: null as number | null,
      leaving: false,
      arrived: false,
      originId: null as number | null,
      rect: (extra.rect === undefined ? rect : extra.rect) as DustChromeRect | null,
      measure(): DustChromeMeasure | null {
        return record.rect
          ? { rect: record.rect, hovered: false, pressed: false, focused: false, disabled: false }
          : null
      },
      report() {},
    }
    return Object.assign(record, extra, { rect: record.rect })
  }

  const frame = (
    roster: DustChromeRoster,
    surfaces: readonly DustChromeSurface[],
    now: number,
    options: { coversViewport?: boolean; gather?: number | null } = {},
  ) => {
    const claims = new Map<number, boolean>()
    const list = roster.frame(
      surfaces,
      box,
      options.coversViewport ?? true,
      now,
      (id, drawn) => claims.set(id, drawn),
      () => (options.gather === undefined ? 0.5 : options.gather),
    )
    return { list: [...list], claims }
  }

  it('a viewport canvas keeps a surface that is half off its edge, and lets go only of what does not show', () => {
    const roster = new DustChromeRoster()
    const half = surface(1, { rect: { ...rect, y: 780 } })
    const gone = surface(2, { rect: { ...rect, y: 900 } })
    const { list, claims } = frame(roster, [half, gone], 0)
    expect(claims.get(1)).toBe(true)
    expect(claims.get(2)).toBe(false)
    expect(list.map((item) => item.id)).toEqual([1])
  })

  it('a specimen canvas draws only what sits wholly inside it, and never a surface that dims the page', () => {
    const roster = new DustChromeRoster()
    const inside = surface(1)
    const half = surface(2, { rect: { ...rect, y: 780 } })
    const modal = surface(3, { scrim: true })
    const { list, claims } = frame(roster, [inside, half, modal], 0, { coversViewport: false })
    expect([...claims]).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ])
    expect(list.map((item) => item.id)).toEqual([1])
  })

  it('neither claims nor declines a surface with no box, and scatters it from where it was if it was drawn', () => {
    const roster = new DustChromeRoster()
    const hud = surface(1)
    expect(frame(roster, [hud], 0).list[0]).toMatchObject({ id: 1, leaving: false })

    hud.rect = null
    const hidden = frame(roster, [hud], 16)
    expect(hidden.claims.has(1)).toBe(false)
    expect(hidden.list).toHaveLength(1)
    expect(hidden.list[0]).toMatchObject({ id: 1, leaving: true, rect })
    expect(roster.drawn.has(1)).toBe(false)

    // Back before the scatter is over: one entry again, live, so the same state carries on.
    hud.rect = rect
    const back = frame(roster, [hud], 32)
    expect(back.list).toHaveLength(1)
    expect(back.list[0]).toMatchObject({ id: 1, leaving: false })
    expect(roster.drawn.has(1)).toBe(true)

    // Hidden again and scattered out: the ghost is let go.
    hud.rect = null
    frame(roster, [hud], 48)
    expect(frame(roster, [hud], 64, { gather: 0 }).list).toHaveLength(0)
    // A surface that never had a box is simply not there.
    expect(frame(new DustChromeRoster(), [surface(9, { rect: null })], 0).list).toHaveLength(0)
  })

  it('carries the registry\u2019s cover verdict to the frame, and false when the registry says nothing (UI-70)', () => {
    const roster = new DustChromeRoster()
    const told = (covered: boolean | undefined) => ({
      rect,
      hovered: false,
      pressed: false,
      focused: false,
      disabled: false,
      ...(covered === undefined ? {} : { covered }),
    })
    const under = surface(1, { measure: () => told(true) })
    const free = surface(2, { measure: () => told(false), rect: { ...rect, y: 300 } })
    const silent = surface(3, { measure: () => told(undefined), rect: { ...rect, y: 500 } })
    // A cue's own box is read for its place only: the sim decides it from the surface it circles.
    const ring = surface(4, {
      kind: 'cue',
      measure: () => ({
        ...told(true),
        rect: {
          ...rect,
          x: rect.x - 8,
          y: rect.y - 8,
          width: rect.width + 16,
          height: rect.height + 16,
        },
      }),
    })
    const { list } = frame(roster, [under, free, silent, ring], 0)
    expect(list.find((item) => item.id === 1)?.covered).toBe(true)
    expect(list.find((item) => item.id === 2)?.covered).toBe(false)
    expect(list.find((item) => item.id === 3)?.covered).toBe(false)
    expect(list.find((item) => item.id === 4)).toMatchObject({ kind: 'cue', parentId: 1 })
    expect(list.find((item) => item.id === 4)?.covered).toBeUndefined()
    // The ghost of a surface the DOM has dropped keeps what it was last told.
    const after = frame(roster, [free, silent], 16)
    expect(after.list.find((item) => item.id === 1)).toMatchObject({ leaving: true, covered: true })
  })

  it('carries a button\u2019s role to the frame, and keeps it on the ghost of one the DOM has dropped', () => {
    const roster = new DustChromeRoster()
    const action = surface(1, { kind: 'button-contained', tone: 'danger' })
    const plain = surface(2, { kind: 'button-outlined', rect: { ...rect, y: 300 } })
    const { list } = frame(roster, [action, plain], 0)
    expect(list.find((item) => item.id === 1)?.tone).toBe('danger')
    expect(list.find((item) => item.id === 2)?.tone).toBeNull()
    // Going, it scatters in the tone it had: a danger band does not turn to plain dust on its way out.
    const after = frame(roster, [plain], 16)
    expect(after.list.find((item) => item.id === 1)).toMatchObject({
      leaving: true,
      tone: 'danger',
    })
  })

  it('keeps the scrim on the ghost of a dialog the DOM has dropped, so its dim fades with its dust', () => {
    const roster = new DustChromeRoster()
    const dialog = surface(1, { scrim: true })
    expect(frame(roster, [dialog], 0).list[0]?.scrim).toBe(true)
    const after = frame(roster, [], 16)
    expect(after.list).toHaveLength(1)
    expect(after.list[0]).toMatchObject({ id: 1, leaving: true, scrim: true })

    // The dim it draws goes down with the gather instead of cutting out on that frame.
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 12)
    const live = frame(new DustChromeRoster(), [dialog], 0).list
    for (let t = 0; t <= 1600; t += 16) sim.step(live, t, false, view)
    const dimBefore = sim.bodies[11]!
    expect(dimBefore).toBeCloseTo(0.88, 2)
    sim.step(after.list, 1616, false, view)
    sim.step(after.list, 1632, false, view)
    expect(sim.bodies[2]).toBeGreaterThan(view.width)
    expect(sim.bodies[11]).toBeGreaterThan(dimBefore * 0.8)
    expect(sim.bodies[11]).toBeLessThan(dimBefore)
  })

  it('sends what sits inside a going surface out with it, from the same frame', () => {
    const roster = new DustChromeRoster()
    const dialog = surface(1, { scrim: true })
    const action = surface(2, { parentId: 1, kind: 'button-contained' })
    const nested = surface(3, { parentId: 2, kind: 'tooltip' })
    const hud = surface(4)
    frame(roster, [dialog, action, nested, hud], 0)
    dialog.leaving = true
    const { list } = frame(roster, [dialog, action, nested, hud], 16)
    expect(list.map((item) => [item.id, item.leaving])).toEqual([
      [1, true],
      [2, true],
      [3, true],
      [4, false],
    ])
    // Reopened mid-leave: they come back with it.
    dialog.leaving = false
    expect(frame(roster, [dialog, action, nested, hud], 32).list.some((i) => i.leaving)).toBe(false)
  })

  it('declines a surface that leaves the canvas without a ghost, and takes it back as already seen', () => {
    const roster = new DustChromeRoster()
    const card = surface(1)
    frame(roster, [card], 0, { coversViewport: false })
    card.rect = { ...rect, y: 780 }
    const out = frame(roster, [card], 16, { coversViewport: false })
    expect(out.claims.get(1)).toBe(false)
    expect(out.list).toHaveLength(0)
    // The registry marks it arrived once it paints in CSS; the roster passes that through.
    card.rect = rect
    card.arrived = true
    card.originId = 7
    expect(frame(roster, [card], 32, { coversViewport: false }).list[0]).toMatchObject({
      id: 1,
      arrived: true,
      originId: 7,
    })
  })

  it('forgets what went while no frame ran instead of scattering it late', () => {
    const roster = new DustChromeRoster()
    const stays = surface(1)
    const goes = surface(2)
    frame(roster, [stays, goes], 0)
    roster.resume([stays])
    const { list } = frame(roster, [stays], 5000)
    expect(list.map((item) => item.id)).toEqual([1])
  })

  // ── A cue ───────────────────────────────────────────────────────────────────────────────────
  const ringBox = (around: DustChromeRect, off = 8): DustChromeRect => ({
    x: around.x - off,
    y: around.y - off,
    width: around.width + off * 2,
    height: around.height + off * 2,
    radii: [12, 12, 12, 12],
  })
  const cueOf = (list: readonly DustFrameSurface[], id: number): DustFrameSurface | undefined =>
    list.find((item) => item.id === id)

  it('draws explicit text cues on viewport hosts only and retires a closing anchor', () => {
    const cue = surface(2, {
      kind: 'cue',
      rect,
      emphasis: 'accent',
      tone: 'secondary',
      brightness: 1.25,
    })
    const roster = new DustChromeRoster()
    const first = frame(roster, [cue], 0)
    expect(first.claims.get(2)).toBe(true)
    expect(cueOf(first.list, 2)).toMatchObject({
      rect,
      parentId: null,
      standalone: true,
      aboveScrim: true,
      tone: 'secondary',
      brightness: 1.25,
    })
    const modal = surface(1, { scrim: true, rect: { ...panel, x: 40 } })
    const inside = frame(roster, [cue, modal], 16)
    expect(cueOf(inside.list, 2)).toMatchObject({ rect, parentId: 1, standalone: true })
    modal.leaving = true
    expect(cueOf(frame(roster, [cue, modal], 32).list, 2)?.leaving).toBe(true)
    expect(cueOf(frame(roster, [cue], 800, { gather: 0 }).list, 2)).toBeUndefined()
    expect(cueOf(frame(roster, [cue], 816).list, 2)).toBeUndefined()
    // A new target with the same cue component is eligible again.
    cue.rect = { ...rect, x: 700 }
    expect(cueOf(frame(roster, [cue], 832).list, 2)?.standalone).toBe(true)
    const specimen = new DustChromeRoster()
    frame(specimen, [cue], 0, { coversViewport: false })
    expect(frame(specimen, [cue], 250, { coversViewport: false }).claims.get(2)).toBe(false)
  })

  it('does not repurpose a paired cue as a standalone accent when its control leaves', () => {
    const roster = new DustChromeRoster()
    const control = surface(1, { kind: 'button-contained' })
    const cue = surface(2, { kind: 'cue', emphasis: 'accent', rect: ringBox(rect) })
    expect(cueOf(frame(roster, [cue, control], 0).list, 2)?.parentId).toBe(1)
    expect(cueOf(frame(roster, [cue], 16).list, 2)?.leaving).toBe(true)
    expect(frame(roster, [cue], 1000, { gather: 0 }).list).toEqual([])
    expect(frame(roster, [cue], 1200).list).toEqual([])
  })

  it('stands a cue round the surface its box holds, and draws it where that surface is rather than where its own box says', () => {
    const roster = new DustChromeRoster()
    const control = surface(1, { kind: 'button-contained' })
    const ring = surface(2, { kind: 'cue', rect: ringBox(rect), pulseMs: 1200 })
    // The cue is registered first: it is still placed after what it could circle.
    const { list, claims } = frame(roster, [ring, control], 0)
    expect(claims.get(2)).toBe(true)
    expect(list.map((item) => item.id)).toEqual([1, 2])
    expect(cueOf(list, 2)).toMatchObject({ parentId: 1, rect: ringBox(rect), pulseMs: 1200 })

    // The control moves; whoever measures the cue's own box has not caught up. The cue is drawn
    // round the control.
    control.rect = { ...rect, y: 118 }
    const moved = frame(roster, [ring, control], 16)
    expect(cueOf(moved.list, 2)?.rect).toEqual(ringBox({ ...rect, y: 118 }))
  })

  it('reads a box that is off on one side as stale: the cue stands evenly, at the stand-off most sides show', () => {
    const roster = new DustChromeRoster()
    const control = surface(1, { kind: 'button-contained' })
    // Measured while the control was 12.5px wider on the left (its label has since re-set).
    const stale = { ...ringBox(rect), x: rect.x - 20.5, width: rect.width + 28.5 }
    const { list, claims } = frame(roster, [control, surface(2, { kind: 'cue', rect: stale })], 0)
    expect(claims.get(2)).toBe(true)
    expect(cueOf(list, 2)?.rect).toEqual(ringBox(rect))
  })

  it('pairs a cue with what its box fits, the most even fit first, and with nothing its box does not fit', () => {
    const roster = new DustChromeRoster()
    const loose = surface(1, { rect: { ...rect, x: rect.x + 6, width: rect.width - 10 } })
    const snug = surface(2, { kind: 'button-contained' })
    const ring = surface(3, { kind: 'cue', rect: ringBox(rect) })
    expect(cueOf(frame(roster, [loose, snug, ring], 0).list, 3)?.parentId).toBe(2)

    // The dialog the control sits in holds the box, not the other way round; and a box far larger
    // than a surface is not about that surface.
    const dialog = surface(1, {
      rect: { x: 40, y: 40, width: 600, height: 400, radii: [16, 16, 16, 16] },
    })
    const speck = surface(2, {
      rect: { x: 180, y: 120, width: 20, height: 20, radii: [4, 4, 4, 4] },
    })
    const other = new DustChromeRoster()
    const { list, claims } = frame(other, [dialog, speck, ring], 0)
    expect(cueOf(list, 3)).toBeUndefined()
    expect(claims.has(3)).toBe(false)
  })

  it('declines a cue with nothing to circle only after a moment, and takes one whose control turns up in time', () => {
    const ring = surface(2, { kind: 'cue', rect: ringBox(rect) })
    const roster = new DustChromeRoster()
    // Unanswered at first: the control may simply not have registered yet.
    expect(frame(roster, [ring], 0).claims.has(2)).toBe(false)
    expect(frame(roster, [ring], 192).claims.has(2)).toBe(false)
    // Declined: the ring its CSS form draws is the highlight.
    const late = frame(roster, [ring], 208)
    expect(late.claims.get(2)).toBe(false)
    expect(late.list).toEqual([])

    const other = new DustChromeRoster()
    frame(other, [ring], 0)
    const got = frame(other, [ring, surface(1, { kind: 'button-contained' })], 96)
    expect(got.claims.get(2)).toBe(true)
    expect(cueOf(got.list, 2)?.parentId).toBe(1)
  })

  it('follows the cue’s own box to another control, so its dust is sent across rather than re-seated', () => {
    const roster = new DustChromeRoster()
    const far: DustChromeRect = { x: 700, y: 500, width: 160, height: 48, radii: [8, 8, 8, 8] }
    const first = surface(1, { kind: 'button-contained' })
    const second = surface(2, { kind: 'button-contained', rect: far })
    const ring = surface(3, { kind: 'cue', rect: ringBox(rect) })
    expect(cueOf(frame(roster, [first, second, ring], 0).list, 3)?.parentId).toBe(1)
    ring.rect = ringBox(far)
    const moved = cueOf(frame(roster, [first, second, ring], 16).list, 3)
    expect(moved).toMatchObject({ parentId: 2, rect: ringBox(far), leaving: false })
  })

  it('keeps a cue the DOM dropped round its control while it scatters, and lets one go whose control goes', () => {
    const roster = new DustChromeRoster()
    const control = surface(1, { kind: 'button-contained' })
    const ring = surface(2, { kind: 'cue', rect: ringBox(rect) })
    frame(roster, [control, ring], 0)
    // The commit that drops the cue also moves its control (a step that ends re-lays the dialog
    // out): what is still on screen of the cue stays round the control.
    control.rect = { ...rect, y: 82 }
    const dropped = cueOf(frame(roster, [control], 16).list, 2)
    expect(dropped).toMatchObject({ leaving: true, rect: ringBox({ ...rect, y: 82 }) })
    expect(frame(roster, [control], 32, { gather: 0 }).list.map((item) => item.id)).toEqual([1])

    // The control goes and the cue is still registered: it scatters from where it stood, with
    // the control, and is not handed back to CSS half way.
    const other = new DustChromeRoster()
    const going = surface(1, { kind: 'button-contained' })
    frame(other, [going, ring], 0)
    going.leaving = true
    const { list, claims } = frame(other, [going, ring], 16)
    expect(cueOf(list, 2)).toMatchObject({ leaving: true, rect: ringBox(rect) })
    expect(claims.get(2)).not.toBe(false)
  })
})

describe('first impression', () => {
  const surfaceOf = (
    id: number,
    kind: DustFrameSurface['kind'],
    rect: DustChromeRect,
    extra: Partial<DustFrameSurface> = {},
  ): DustFrameSurface => ({
    id,
    kind,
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
  const settle = (
    sim: DustChromeSim,
    surfaces: readonly DustFrameSurface[],
    from: number,
    to: number,
    reduced = false,
    frame = 16,
  ) => {
    for (let t = from; t <= to; t += frame) sim.step(surfaces, t, reduced, view)
  }
  /** Signed offsets from `rect`'s rim of every drawn point inside `slots` (all points without). */
  const offsets = (sim: DustChromeSim, rect: DustChromeRect, near = 40) => {
    const out: number[] = []
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (sim.points[base + 2]! === 0 || sim.points[base + 3]! === 0) continue
      const d = signedDistance(rect, sim.points[base]!, sim.points[base + 1]!)
      if (Math.abs(d) <= near) out.push(d)
    }
    return out
  }
  const stats = (values: readonly number[]) => {
    const n = values.length
    const mean = values.reduce((s, v) => s + v, 0) / n
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n)
    const sorted = [...values].sort((a, b) => a - b)
    const at = (q: number) => sorted[Math.min(n - 1, Math.floor(q * n))]!
    return { n, mean, sd, at, sorted }
  }

  const button: DustChromeRect = { x: 200, y: 300, width: 120, height: 40, radii: [10, 10, 10, 10] }
  /** One-pixel bins across the central 95% of `values`: none empty, and one peak. */
  const contiguous = (values: readonly number[]) => {
    const { at } = stats(values)
    const lo = Math.floor(at(0.025))
    const hi = Math.floor(at(0.975))
    const bins = Array.from({ length: hi - lo + 1 }, () => 0)
    for (const v of values) if (v >= lo && v < hi + 1) bins[Math.floor(v) - lo]!++
    const peak = bins.indexOf(Math.max(...bins))
    // A dip: a bin under a third of the fullest bins on both sides of it, the trace of two bands.
    // A second band is a cluster, so a side of a few stray points is noise, not a band.
    let dips = 0
    for (let i = 1; i < bins.length - 1; i++) {
      const side = Math.min(Math.max(...bins.slice(0, i)), Math.max(...bins.slice(i + 1)))
      if (side >= 8 && bins[i]! < side / 3) dips++
    }
    return { empty: bins.filter((b) => b === 0).length, dips, peak, bins }
  }

  /** Mean alpha of the drawn points within reach of `rect`. */
  const litOf = (sim: DustChromeSim, rect: DustChromeRect) => {
    let sum = 0
    let n = 0
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (sim.points[base + 2]! === 0 || sim.points[base + 3]! === 0) continue
      if (Math.abs(signedDistance(rect, sim.points[base]!, sim.points[base + 1]!)) > 40) continue
      sum += sim.points[base + 3]!
      n++
    }
    return sum / n
  }

  it('seats a held control denser and brighter in its own near-line, and composes held with hover', () => {
    const perimeter = rimPerimeter(button)
    for (const seed of [1, 7, 19]) {
      const rest = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(rest, [surfaceOf(1, 'button-outlined', button)], 0, 3000)
      const held = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(held, [surfaceOf(1, 'button-outlined', button, { held: true })], 0, 3000)
      const hovered = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(hovered, [surfaceOf(1, 'button-outlined', button, { hovered: true })], 0, 3000)
      const both = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(
        both,
        [surfaceOf(1, 'button-outlined', button, { held: true, hovered: true })],
        0,
        3000,
      )
      expect(held.readout(1)?.phase).toBe('settled')

      // Denser by `HELD_BOOST`, one rounding either way.
      expect(rest.heldBy(1)).toBe(dustRequest('button-outlined', perimeter).request)
      expect(held.heldBy(1)).toBe(dustRequest('button-outlined', perimeter, { held: true }).request)
      expect(Math.abs(held.heldBy(1) - rest.heldBy(1) * HELD_BOOST)).toBeLessThanOrEqual(1)

      // Brighter by the named factor (a glint already at full alpha cannot rise, hence 0.8).
      const resting = litOf(rest, button)
      expect(litOf(held, button)).toBeGreaterThan(resting * (1 + HELD_GLOW * 0.8))
      // Held and hover compose: both is at least as lit as either alone.
      expect(litOf(both, button)).toBeGreaterThanOrEqual(litOf(held, button))
      expect(litOf(both, button)).toBeGreaterThanOrEqual(litOf(hovered, button))

      // Held is not accent: the seam stays the normal near-line.
      const seam = stats(offsets(held, button))
      expect(seam.sd).toBeLessThanOrEqual(NORMAL_BAND)
      expect(seam.sorted.filter((v) => Math.abs(v) <= 1).length / seam.n).toBeGreaterThanOrEqual(
        0.95,
      )
    }

    // Never past the kind's cap, nor the pool.
    expect(dustRequest('button-outlined', 4000, { held: true }).request).toBe(
      dustRequest('button-outlined', 4000).request,
    )
    const crowded = new DustChromeSim(100, 3)
    settle(crowded, [surfaceOf(1, 'button-outlined', button, { held: true })], 0, 3000)
    expect(crowded.heldBy(1)).toBeLessThanOrEqual(100)
    expect(crowded.slotsInUse).toBeLessThanOrEqual(100)

    // Reduced motion: held is there on the first frame drawn, at its full factor, while the
    // points themselves are still fading in in place.
    const still = new DustChromeSim(DUST_CHROME_CEILING, 5)
    settle(still, [surfaceOf(1, 'button-outlined', button)], 0, 16, true)
    const stillHeld = new DustChromeSim(DUST_CHROME_CEILING, 5)
    settle(stillHeld, [surfaceOf(1, 'button-outlined', button, { held: true })], 0, 16, true)
    expect(stillHeld.heldBy(1)).toBe(
      dustRequest('button-outlined', perimeter, { held: true }).request,
    )
    expect(litOf(stillHeld, button)).toBeGreaterThan(litOf(still, button) * (1 + HELD_GLOW * 0.9))
  })

  it('settles a normal seam into a near-line and an accent or a cue into one wide band', () => {
    for (const seed of [1, 3, 7, 11, 19]) {
      const sim = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(sim, [surfaceOf(1, 'button-outlined', button, { emphasis: 'normal' })], 0, 3000)
      expect(sim.readout(1)?.phase).toBe('settled')
      const normal = stats(offsets(sim, button))
      expect(normal.sd).toBeLessThanOrEqual(NORMAL_BAND)
      expect(
        normal.sorted.filter((v) => Math.abs(v) <= 1).length / normal.n,
      ).toBeGreaterThanOrEqual(0.95)

      const wide = new DustChromeSim(DUST_CHROME_CEILING, seed)
      settle(wide, [surfaceOf(1, 'button-outlined', button, { emphasis: 'accent' })], 0, 3000)
      const accent = offsets(wide, button)
      const shape = contiguous(accent)
      expect(shape.empty).toBe(0)
      expect(shape.dips).toBe(0)
      const { at } = stats(accent)
      // The central 68% of the band, a bell's ±1σ, spans at least `ACCENT_BAND`.
      expect(at(0.84) - at(0.16)).toBeGreaterThanOrEqual(ACCENT_BAND)
    }

    const ring: DustChromeRect = { x: 192, y: 292, width: 136, height: 56, radii: [12, 12, 12, 12] }
    const sim = new DustChromeSim()
    const target = surfaceOf(1, 'button-contained', button)
    settle(sim, [target, surfaceOf(2, 'cue', ring, { parentId: 1 })], 0, 4000)
    expect(sim.readout(2)?.phase).toBe('settled')
    const cue: number[] = []
    for (let slot = 0; slot < sim.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (sim.points[base + 3]! === 0) continue
      if (signedDistance(button, sim.points[base]!, sim.points[base + 1]!) < 3) continue
      cue.push(signedDistance(ring, sim.points[base]!, sim.points[base + 1]!))
    }
    expect(contiguous(cue).empty).toBe(0)
    expect(contiguous(cue).dips).toBe(0)
    const { at } = stats(cue)
    expect(at(0.84) - at(0.16)).toBeGreaterThanOrEqual(ACCENT_BAND)
  })

  it('gives a 320×44 field points closer than 2 px apart', () => {
    const field: DustChromeRect = {
      x: 100,
      y: 200,
      width: 320,
      height: 44,
      radii: [10, 10, 10, 10],
    }
    const sim = new DustChromeSim()
    settle(sim, [surfaceOf(1, 'field', field)], 0, 3000)
    const perimeter = rimPerimeter(field)
    expect(perimeter / sim.heldBy(1)).toBeLessThan(2)
  })

  /** The worst screen the product shows: the demo's HUD, a writing dialog, a tour cue, a toast. */
  const worstScreen = () => {
    const hud = Array.from({ length: 6 }, (_, i) =>
      surfaceOf(1 + i, 'button-outlined', {
        x: 1180,
        y: 120 + i * 56,
        width: 44,
        height: 44,
        radii: [22, 22, 22, 22],
      }),
    )
    const dialog = surfaceOf(
      10,
      'panel',
      { x: 340, y: 120, width: 600, height: 520, radii: [16, 16, 16, 16] },
      {
        scrim: true,
        emphasis: 'accent',
      },
    )
    const body = surfaceOf(
      11,
      'field',
      { x: 372, y: 200, width: 536, height: 220, radii: [10, 10, 10, 10] },
      { parentId: 10 },
    )
    const date = surfaceOf(
      12,
      'field',
      { x: 372, y: 440, width: 320, height: 44, radii: [10, 10, 10, 10] },
      { parentId: 10 },
    )
    const cancel = surfaceOf(
      13,
      'button-outlined',
      { x: 640, y: 576, width: 120, height: 44, radii: [10, 10, 10, 10] },
      { parentId: 10 },
    )
    const split = surfaceOf(
      14,
      'button-contained',
      { x: 776, y: 576, width: 132, height: 44, radii: [10, 10, 10, 10] },
      { parentId: 10, emphasis: 'accent' },
    )
    const cue = surfaceOf(
      15,
      'cue',
      { x: 768, y: 568, width: 148, height: 60, radii: [14, 14, 14, 14] },
      { parentId: 14 },
    )
    const toast = surfaceOf(16, 'toast', {
      x: 440,
      y: 700,
      width: 400,
      height: 56,
      radii: [12, 12, 12, 12],
    })
    return [...hud, dialog, body, date, cancel, split, cue, toast]
  }

  it('fits the worst screen in the pool, every surface at or above its floor, inside the frame budget', () => {
    const screen = worstScreen()
    const sim = new DustChromeSim()
    settle(sim, screen, 0, 4000)
    expect(sim.slotsInUse).toBeLessThanOrEqual(DUST_CHROME_CEILING)
    for (const surface of screen) {
      const behind = surface.parentId === null && !surface.scrim && surface.kind !== 'toast'
      const floor = dustRequest(surface.kind, rimPerimeter(surface.rect), {
        primary: surface.kind === 'cue' || surface.emphasis === 'accent',
        dimmed: behind,
      }).min
      expect(sim.heldBy(surface.id), `surface ${surface.id}`).toBeGreaterThanOrEqual(floor)
    }
    // The dialog's short field still reads in a still frame.
    expect(rimPerimeter(screen[8]!.rect) / sim.heldBy(12)).toBeLessThan(2)

    const times: number[] = []
    for (let frame = 0; frame < 600; frame++) {
      const t = 4016 + frame * 16
      const start = performance.now()
      sim.step(screen, t, false, view, { x: 700 + (frame % 40), y: 590 })
      times.push(performance.now() - start)
    }
    times.sort((a, b) => a - b)
    const median = times[300]!
    const p95 = times[570]!
    console.info(
      `worst screen step: median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, ${sim.slotsInUse} points`,
    )
    expect(median).toBeLessThan(1.5)
  })

  it('returns to rest after a hundred open-close cycles of a dialog, allocating no typed array', () => {
    const sim = new DustChromeSim()
    const hud = surfaceOf(1, 'button-outlined', button)
    const dialog = worstScreen().slice(6, 11)
    const going = dialog.map((s) => ({ ...s, leaving: true }))
    // Frames of 48 ms: the sim caps a step at 50, so each cycle still runs its whole gather and scatter.
    const cycle = (t: number) => {
      settle(sim, [hud, ...dialog], t, t + 1600, false, 48)
      settle(sim, [hud, ...going], t + 1648, t + 2600, false, 48)
      settle(sim, [hud], t + 2648, t + 2700, false, 48)
      return t + 2748
    }
    settle(sim, [hud], 0, 1500)
    const rest = { slots: sim.slotsInUse, bodies: sim.bodyCount, surfaces: sim.surfaceCount }
    let t = cycle(1516)

    const constructed = { count: 0 }
    const originals = { Float32Array, Float64Array, Uint8Array }
    const counting = <T extends object>(ctor: T): T =>
      new Proxy(ctor, {
        construct(target, args, newTarget) {
          constructed.count++
          return Reflect.construct(target as never, args, newTarget)
        },
      })
    globalThis.Float32Array = counting(originals.Float32Array)
    globalThis.Float64Array = counting(originals.Float64Array)
    globalThis.Uint8Array = counting(originals.Uint8Array)
    try {
      for (let i = 0; i < 100; i++) t = cycle(t)
    } finally {
      Object.assign(globalThis, originals)
    }
    expect(constructed.count).toBe(0)
    expect({ slots: sim.slotsInUse, bodies: sim.bodyCount, surfaces: sim.surfaceCount }).toEqual(
      rest,
    )
  })

  it('seats every surface on the first frame under reduced motion', () => {
    const screen = worstScreen()
    const sim = new DustChromeSim()
    sim.step(screen, 0, true, view)
    for (const surface of screen) {
      expect(sim.readout(surface.id, true), `surface ${surface.id}`).toMatchObject({
        phase: 'settled',
        gather: 1,
      })
    }
    sim.step(
      screen.map((s) => ({ ...s, leaving: true })),
      16,
      true,
      view,
    )
    for (const surface of screen) expect(sim.readout(surface.id, true)?.phase).toBe('scattering')
  })
})

describe('band depth', () => {
  const surfaceOf = (
    id: number,
    kind: DustFrameSurface['kind'],
    rect: DustChromeRect,
    extra: Partial<DustFrameSurface> = {},
  ): DustFrameSurface => ({
    id,
    kind,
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
  const button: DustChromeRect = { x: 200, y: 300, width: 120, height: 40, radii: [10, 10, 10, 10] }
  const ring: DustChromeRect = { x: 192, y: 292, width: 136, height: 56, radii: [12, 12, 12, 12] }

  interface Mote {
    readonly offset: number
    readonly radius: number
    readonly soft: number
    readonly alpha: number
    readonly glint: boolean
  }
  /** Every drawn point of one surface: its signed offset from `rect`'s rim and how it looks. The
   *  frames are read a little apart, so one twinkle phase does not decide a mean. */
  const sample = (
    sim: DustChromeSim,
    surfaces: readonly DustFrameSurface[],
    rect: DustChromeRect,
    from: number,
    keep: (x: number, y: number) => boolean = () => true,
  ) => {
    const out: Mote[] = []
    for (let frame = 0; frame < 8; frame++) {
      sim.step(surfaces, from + frame * 112, false, view)
      for (let slot = 0; slot < sim.pointCount; slot++) {
        const base = slot * DUST_POINT_STRIDE
        const alpha = sim.points[base + 3]!
        if (sim.points[base + 2]! === 0 || alpha === 0) continue
        const x = sim.points[base]!
        const y = sim.points[base + 1]!
        if (!keep(x, y)) continue
        out.push({
          offset: signedDistance(rect, x, y),
          radius: sim.points[base + 2]!,
          soft: sim.falloff[slot * 2]!,
          alpha,
          glint: sim.glint[slot] === 1,
        })
      }
    }
    return out
  }
  const mean = (motes: readonly Mote[], key: 'radius' | 'soft' | 'alpha') =>
    motes.reduce((s, m) => s + m[key], 0) / motes.length
  /** Motes in four offset quartiles, inside to outside, with their means. */
  const buckets = (motes: readonly Mote[]) => {
    const sorted = motes.filter((m) => !m.glint).sort((a, b) => a.offset - b.offset)
    return [0, 1, 2, 3].map((q) => {
      const part = sorted.slice(
        Math.floor((q * sorted.length) / 4),
        Math.floor(((q + 1) * sorted.length) / 4),
      )
      return {
        from: part[0]!.offset,
        to: part[part.length - 1]!.offset,
        radius: mean(part, 'radius'),
        soft: mean(part, 'soft'),
        alpha: mean(part, 'alpha'),
        n: part.length,
      }
    })
  }
  const table = (name: string, rows: ReturnType<typeof buckets>, glints: readonly Mote[]) =>
    console.info(
      [
        `${name}: offset px | radius | soft | alpha | n`,
        ...rows.map(
          (r) =>
            `  ${r.from.toFixed(2)}..${r.to.toFixed(2)} | ${r.radius.toFixed(3)} | ${r.soft.toFixed(3)} | ${r.alpha.toFixed(3)} | ${r.n}`,
        ),
        `  glints | ${mean(glints, 'radius').toFixed(3)} | ${mean(glints, 'soft').toFixed(3)} | ${mean(glints, 'alpha').toFixed(3)} | ${glints.length}`,
      ].join('\n'),
    )

  const accentBand = () => {
    const sim = new DustChromeSim()
    const surfaces = [surfaceOf(1, 'button-outlined', button, { emphasis: 'accent' })]
    for (let t = 0; t <= 3000; t += 16) sim.step(surfaces, t, false, view)
    return sample(sim, surfaces, button, 3016)
  }
  const cueBand = () => {
    const sim = new DustChromeSim()
    const surfaces = [
      surfaceOf(1, 'button-contained', button),
      surfaceOf(2, 'cue', ring, { parentId: 1 }),
    ]
    for (let t = 0; t <= 4000; t += 16) sim.step(surfaces, t, false, view)
    return sample(sim, surfaces, ring, 4016, (x, y) => signedDistance(button, x, y) >= 3)
  }

  it('shapes an accent band and a cue: fine and sharp inside the rim, larger, softer and dimmer outside', () => {
    // Recorded, four offset quartiles inside → outside, radius | soft | alpha:
    //   accent  before 0.848 0.859 0.848 0.837 | 0.760 ×4 | 0.681 0.711 0.712 0.727
    //           after  0.718 0.820 0.985 1.188 | 0.585 0.710 1.046 1.468 | 0.757 0.738 0.624 0.492
    //   cue     before 1.047 1.090 1.061 1.071 | 0.760 ×4 | 0.851 0.864 0.854 0.891
    //           after  0.892 1.051 1.304 1.606 | 0.591 0.733 1.152 1.610 | 0.906 0.870 0.727 0.587
    // Outside / inside means after: accent 1.413 | 1.932 | 0.759, cue 1.492 | 2.090 | 0.749.
    for (const [name, motes] of [
      ['accent', accentBand()],
      ['cue', cueBand()],
    ] as const) {
      const rows = buckets(motes)
      const glints = motes.filter((m) => m.glint)
      table(name, rows, glints)
      const inside = motes.filter((m) => !m.glint && m.offset < 0)
      const outside = motes.filter((m) => !m.glint && m.offset > 0)
      expect(mean(outside, 'radius') / mean(inside, 'radius'), name).toBeGreaterThanOrEqual(
        BAND_DEPTH.gap.radius,
      )
      expect(mean(outside, 'soft') / mean(inside, 'soft'), name).toBeGreaterThanOrEqual(
        BAND_DEPTH.gap.soft,
      )
      expect(mean(outside, 'alpha') / mean(inside, 'alpha'), name).toBeLessThanOrEqual(
        BAND_DEPTH.gap.alpha,
      )
      for (let b = 1; b < rows.length; b++) {
        expect(rows[b]!.radius, `${name} radius ${b}`).toBeGreaterThan(rows[b - 1]!.radius)
        expect(rows[b]!.soft, `${name} soft ${b}`).toBeGreaterThan(rows[b - 1]!.soft)
        expect(rows[b]!.alpha, `${name} alpha ${b}`).toBeLessThan(rows[b - 1]!.alpha)
      }

      // Glints stay the brightest and largest points, at their own softness, halo flag kept.
      expect(glints.length, name).toBeGreaterThan(0)
      for (const row of rows) {
        expect(mean(glints, 'alpha'), name).toBeGreaterThan(row.alpha)
        expect(mean(glints, 'radius'), name).toBeGreaterThan(row.radius)
      }
      const rest = glints[0]!.soft
      for (const glint of glints) expect(glint.soft).toBeCloseTo(rest, 6)
    }
  })

  it('applies the depth as a point seats: in flight it keeps its own softness, and reduced motion keeps the depth', () => {
    const surfaces = [surfaceOf(1, 'button-outlined', button, { emphasis: 'accent' })]
    // Which side of the rim each slot is seated on, read once the band has settled.
    const seated = new DustChromeSim()
    for (let t = 0; t <= 3000; t += 16) seated.step(surfaces, t, false, view)
    const side = new Map<number, number>()
    for (let slot = 0; slot < seated.pointCount; slot++) {
      const base = slot * DUST_POINT_STRIDE
      if (seated.points[base + 3]! === 0 || seated.glint[slot]) continue
      side.set(
        slot,
        Math.sign(signedDistance(button, seated.points[base]!, seated.points[base + 1]!)),
      )
    }
    /** Mean softness of the slots seated outside over those seated inside. */
    const softRatio = (sim: DustChromeSim) => {
      let inside = 0
      let outside = 0
      let ni = 0
      let no = 0
      for (const [slot, s] of side) {
        if (sim.points[slot * DUST_POINT_STRIDE + 3]! === 0) continue
        if (s > 0) {
          outside += sim.falloff[slot * 2]!
          no++
        } else if (s < 0) {
          inside += sim.falloff[slot * 2]!
          ni++
        }
      }
      return outside / no / (inside / ni)
    }

    // Gathering: the same slots in flight wear one softness on either side of the rim.
    const gathering = new DustChromeSim()
    gathering.step(surfaces, 0, false, view)
    gathering.step(surfaces, 32, false, view)
    expect(gathering.readout(1)?.phase).toBe('gathering')
    expect(Math.abs(softRatio(gathering) - 1)).toBeLessThan(0.01)

    // Scattering: the depth leaves with the seat.
    const leaving = [{ ...surfaces[0]!, leaving: true }]
    for (let t = 3016; t <= 3016 + dustLeaveMs(rimPerimeter(button)) * 0.7; t += 16)
      seated.step(leaving, t, false, view)
    expect(seated.readout(1)?.phase).toBe('scattering')
    // Recorded: 0.997 at 70% of the leave, against 1.93 seated.
    expect(Math.abs(softRatio(seated) - 1)).toBeLessThan(0.05)

    // Reduced motion seats at once and keeps the whole depth: nothing here moves.
    const still = new DustChromeSim()
    for (let t = 0; t <= 400; t += 16) still.step(surfaces, t, true, view)
    expect(softRatio(still)).toBeGreaterThanOrEqual(BAND_DEPTH.gap.soft)
    expect(bandDepth(0)).toBe(0)
  })

  it('leaves a normal seam a near-line whose light holds', () => {
    // Mean point alpha, before 0.6157 and after 0.6148 (−0.15%).
    const before = 0.6157
    for (const seed of [1, 3, 7, 11, 19]) {
      const sim = new DustChromeSim(DUST_CHROME_CEILING, seed)
      const surfaces = [surfaceOf(1, 'button-outlined', button, { emphasis: 'normal' })]
      for (let t = 0; t <= 3000; t += 16) sim.step(surfaces, t, false, view)
      const motes = sample(sim, surfaces, button, 3016)
      const offsets = motes.map((m) => m.offset)
      const average = offsets.reduce((a, v) => a + v, 0) / offsets.length
      const sd = Math.sqrt(offsets.reduce((a, v) => a + (v - average) ** 2, 0) / offsets.length)
      expect(sd).toBeLessThanOrEqual(NORMAL_BAND)
      expect(
        offsets.filter((v) => Math.abs(v) <= 1).length / offsets.length,
      ).toBeGreaterThanOrEqual(0.95)
      if (seed === 7) {
        console.info(`normal: mean alpha ${mean(motes, 'alpha').toFixed(4)} over ${motes.length}`)
        expect(Math.abs(mean(motes, 'alpha') / before - 1)).toBeLessThanOrEqual(0.1)
      }
    }
  })
})
