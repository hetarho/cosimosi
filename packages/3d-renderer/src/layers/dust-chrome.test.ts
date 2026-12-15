import { describe, expect, it } from 'vitest'

import {
  DUST_CHROME_CEILING,
  DUST_POINT_STRIDE,
  DustChromeRoster,
  DustChromeSim,
  allotDust,
  dustEnterMs,
  dustLeaveMs,
  dustRequest,
  overlap,
  rimPerimeter,
  rimPoint,
  type DustChromeMeasure,
  type DustChromeRect,
  type DustChromeSurface,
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

  // ── A surface the viewer has already seen whole ─────────────────────────────────────────────

  it('seats a surface that was already seen whole: no gather, content present at once, points fading in at their seats', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    const surface = open(1, panel, { arrived: true })
    sim.step([surface], 0, false, view)
    // Never scattered → gathering: it is settled from the frame it is taken up on.
    expect(sim.readout(1)).toMatchObject({ phase: 'settled', gather: 1, content: 1 })
    // The body stands in for the CSS one on that same frame, at full strength.
    expect(sim.bodyCount).toBe(1)
    expect(sim.bodies[11]).toBeCloseTo(0.93, 2)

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
    expect(dimBefore).toBeCloseTo(0.3, 2)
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
})
