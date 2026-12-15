import { describe, expect, it } from 'vitest'

import {
  DUST_BODY_STRIDE,
  DUST_CHROME_CEILING,
  DUST_POINT_STRIDE,
  DustChromeRoster,
  DustChromeSim,
  allotDust,
  dustEnterMs,
  dustLeaveMs,
  dustRequest,
  dustRim,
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

describe('seated rim', () => {
  const rest = {
    seated: 1,
    hover: 0,
    focus: 0,
    dim: 0,
    cover: 0,
    disabled: false,
    invalid: false,
    valid: false,
  }

  it('is carried by the small rim-defined controls only', () => {
    for (const kind of ['panel', 'popover', 'toast', 'tooltip', 'cue'] as const) {
      expect(dustRim(kind, rest).alpha).toBe(0)
    }
    expect(dustRim('field', rest).alpha).toBeGreaterThan(0.85)
    expect(dustRim('button-outlined', rest).alpha).toBeGreaterThan(0.7)
    expect(dustRim('button-contained', rest).alpha).toBe(1)
  })

  it('packs a contained control\u2019s ring into a band: wider, closed up, at full strength, lifted', () => {
    const ring = dustRim('button-outlined', rest)
    const band = dustRim('button-contained', rest)
    // The emphasis of a control is the density of its edge, readable in one still frame.
    expect(band.alpha).toBeGreaterThan(ring.alpha * 1.3)
    expect(band.half).toBeGreaterThan(ring.half * 2)
    expect(ring.grain).toBeLessThan(0.7)
    expect(band.grain).toBeGreaterThan(0.85)
    expect(ring.lift).toBe(0)
    expect(band.lift).toBeGreaterThan(0.1)
    // The screen's primary action carries the brightest band there is.
    const main = dustRim('button-contained', { ...rest, tone: 'primary', primary: true })
    expect(main.lift).toBeGreaterThan(band.lift * 1.5)
    expect(main.alpha).toBe(band.alpha)
  })

  it('shows a contained control\u2019s states on its band', () => {
    const resting = dustRim('button-contained', rest)
    const hovered = dustRim('button-contained', { ...rest, hover: 1 })
    const focused = dustRim('button-contained', { ...rest, focus: 1 })
    const pressed = dustRim('button-contained', { ...rest, hover: 1, pressed: true })
    const disabled = dustRim('button-contained', { ...rest, disabled: true })
    // Under the pointer: wider and lighter.
    expect(hovered.half).toBeGreaterThan(resting.half * 1.1)
    expect(hovered.lift).toBeGreaterThan(resting.lift)
    // Focus: wider still, lifted further.
    expect(focused.half).toBeGreaterThan(hovered.half)
    expect(focused.lift).toBeGreaterThan(hovered.lift)
    // Pressed: pushed in — narrower than at rest, one even line of the tone itself.
    expect(pressed.half).toBeLessThan(resting.half)
    expect(pressed.grain).toBe(1)
    expect(pressed.lift).toBe(0)
    expect(pressed.alpha).toBe(1)
    // Disabled keeps a trace.
    expect(disabled.alpha).toBeGreaterThan(0.3)
    expect(disabled.alpha).toBeLessThan(resting.alpha * 0.5)
    // A press is a contained control's alone: an outlined ring has no band to push in.
    expect(dustRim('button-outlined', { ...rest, pressed: true })).toEqual(
      dustRim('button-outlined', rest),
    )
  })

  it('says a button\u2019s role in the tone of its rim: the dust itself for the primary, the role\u2019s own colour otherwise', () => {
    for (const kind of ['button-outlined', 'button-contained'] as const) {
      expect(dustRim(kind, rest).tone).toBe('dust')
      expect(dustRim(kind, { ...rest, tone: 'primary' }).tone).toBe('dust')
      for (const tone of ['secondary', 'tertiary', 'neutral', 'danger'] as const) {
        expect(dustRim(kind, { ...rest, tone }).tone).toBe(tone)
      }
    }
    // A role's tone is darker than the dust, so a loose ring in one sits closer and is lifted;
    // the primary's ring, and a field's verdict, are left exactly as they were.
    const toned = dustRim('button-outlined', { ...rest, tone: 'danger' })
    const plain = dustRim('button-outlined', { ...rest, tone: 'primary' })
    expect(toned.grain).toBeGreaterThan(plain.grain)
    expect(toned.lift).toBeGreaterThan(0.1)
    expect(plain).toEqual(dustRim('button-outlined', rest))
    expect(dustRim('field', { ...rest, invalid: true }).lift).toBe(0)
    // What a value's verdict says wins over a role.
    expect(dustRim('field', { ...rest, tone: 'secondary', invalid: true }).tone).toBe('danger')
  })

  it('steps a contained band back while a cue stands round it, and gives it back as the cue goes', () => {
    const alone = dustRim('button-contained', { ...rest, primary: true })
    const cued = dustRim('button-contained', { ...rest, primary: true, cued: 1 })
    const half = dustRim('button-contained', { ...rest, primary: true, cued: 0.5 })
    // The ring is the one signal there: the band dims, narrows and gives up its lift.
    expect(cued.alpha).toBeLessThan(alone.alpha * 0.65)
    expect(cued.half).toBeLessThan(alone.half * 0.8)
    expect(cued.lift).toBe(0)
    // Its grains close into an even line, so no part of the dimmed band falls under 3:1.
    expect(cued.grain).toBe(1)
    // It eases with the cue rather than switching.
    expect(half.alpha).toBeGreaterThan(cued.alpha)
    expect(half.alpha).toBeLessThan(alone.alpha)
    expect(half.lift).toBeGreaterThan(0)
    expect(half.lift).toBeLessThan(alone.lift)
    // Its states still show through: the control is being pointed at, not switched off.
    expect(dustRim('button-contained', { ...rest, cued: 1, hover: 1 }).half).toBeGreaterThan(
      cued.half,
    )
    expect(dustRim('button-contained', { ...rest, cued: 1, pressed: true }).grain).toBe(1)
    // An outlined ring is already quieter than any cue: it does not move.
    expect(dustRim('button-outlined', { ...rest, cued: 1 })).toEqual(
      dustRim('button-outlined', rest),
    )
  })

  it('tells a field from an outlined button: heavier, and with a baseline', () => {
    const field = dustRim('field', rest)
    const button = dustRim('button-outlined', rest)
    expect(field.baseline).toBeGreaterThan(0)
    expect(button.baseline).toBe(0)
    expect(field.alpha).toBeGreaterThan(button.alpha)
    expect(field.half).toBeGreaterThan(button.half)
  })

  it('shows each state on the rim itself, so a still frame tells them apart', () => {
    const resting = dustRim('field', rest)
    const hovered = dustRim('field', { ...rest, hover: 1 })
    const focused = dustRim('field', { ...rest, focus: 1 })
    // Focus: the grains close up into a line, wider, at full strength, lifted toward the glint.
    expect(focused.alpha).toBe(1)
    expect(focused.half).toBeGreaterThan(resting.half * 1.4)
    expect(focused.grain).toBeGreaterThan(0.9)
    expect(focused.lift).toBeGreaterThan(0.5)
    // Hover sits between rest and focus, and never widens the rim.
    expect(hovered.alpha).toBeGreaterThan(resting.alpha)
    expect(hovered.alpha).toBeLessThan(focused.alpha)
    expect(hovered.half).toBe(resting.half)
    expect(hovered.lift).toBeGreaterThan(0)
    expect(hovered.lift).toBeLessThan(focused.lift)
    // Disabled keeps a trace.
    const disabled = dustRim('field', { ...rest, disabled: true })
    expect(disabled.alpha).toBeGreaterThan(0.3)
    expect(disabled.alpha).toBeLessThan(resting.alpha * 0.5)
  })

  it('puts a refused or accepted value in the rim\u2019s tone, and keeps the tone under focus', () => {
    const invalid = dustRim('field', { ...rest, invalid: true })
    expect(invalid.tone).toBe('danger')
    expect(invalid.grain).toBeGreaterThan(dustRim('field', rest).grain)
    expect(dustRim('field', { ...rest, valid: true }).tone).toBe('success')
    // Refused wins over accepted, and the focus lift stays small enough to leave the tone legible.
    expect(dustRim('field', { ...rest, invalid: true, valid: true }).tone).toBe('danger')
    const focused = dustRim('field', { ...rest, invalid: true, focus: 1 })
    expect(focused.tone).toBe('danger')
    expect(focused.lift).toBeLessThan(0.3)
  })

  it('arrives with the dust and goes with it: nothing seated, no rim', () => {
    expect(dustRim('field', { ...rest, seated: 0 }).alpha).toBe(0)
    expect(dustRim('field', { ...rest, seated: 0.5 }).alpha).toBeCloseTo(
      dustRim('field', rest).alpha / 2,
    )
    // Behind a modal it thins with the chrome; under one it is released with it.
    expect(dustRim('field', { ...rest, dim: 1 }).alpha).toBeLessThan(dustRim('field', rest).alpha)
    expect(dustRim('field', { ...rest, cover: 1 }).alpha).toBe(0)
  })

  it('clears 3:1 on the well with its weakest grain (WCAG 1.4.11), in the cosmic theme\u2019s colours', () => {
    // The theme's values at the time of writing, in the display encoding the pass blends in:
    // the rim's dust (primary lifted 30% toward specular) and the well (surface ↔ surface-raised).
    const dust = [0xca, 0xac, 0xff]
    const well = [0x1e, 0x26, 0x3d]
    const linear = (c: number) => {
      const v = c / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    const luminance = ([r, g, b]: number[]) =>
      0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!)
    const rim = dustRim('field', rest)
    const weakest = rim.alpha * rim.grain
    const grain = dust.map((c, i) => c * weakest + well[i]! * (1 - weakest))
    expect((luminance(grain) + 0.05) / (luminance(well) + 0.05)).toBeGreaterThan(3)
  })

  it('clears 3:1 with the weakest grain of a button\u2019s rim in every role, loose or packed, and with a cue round it', () => {
    // The theme's values at the time of writing, in the display encoding the pass blends in. The
    // ground is the darkest a button's own body leaves the lightest thing it stands on: the
    // depth at the body's 0.8 over a field's well.
    const tones = {
      primary: [0xca, 0xac, 0xff],
      secondary: [0xc6, 0xeb, 0x55],
      tertiary: [0x00, 0xe0, 0xa8],
      neutral: [0xba, 0xbb, 0xbe],
      danger: [0xed, 0x80, 0x7e],
    } as const
    const depth = [0x00, 0x01, 0x03]
    const well = [0x1f, 0x27, 0x3e]
    const ground = depth.map((c, i) => c * 0.8 + well[i]! * 0.2)
    const linear = (c: number) => {
      const v = c / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    const luminance = ([r, g, b]: readonly number[]) =>
      0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!)
    const contrast = (tone: readonly number[], rim: ReturnType<typeof dustRim>) => {
      const lifted = tone.map((c) => c + (255 - c) * rim.lift)
      const weakest = rim.alpha * rim.grain
      const grain = lifted.map((c, i) => c * weakest + ground[i]! * (1 - weakest))
      return (luminance(grain) + 0.05) / (luminance(ground) + 0.05)
    }
    for (const tone of ['primary', 'secondary', 'tertiary', 'neutral', 'danger'] as const) {
      const colour = tones[tone]
      const state = { ...rest, tone, primary: tone === 'primary' }
      const ring = contrast(colour, dustRim('button-outlined', state))
      const band = contrast(colour, dustRim('button-contained', state))
      const cued = contrast(colour, dustRim('button-contained', { ...state, cued: 1 }))
      expect(ring, `${tone} ring`).toBeGreaterThan(3)
      expect(cued, `${tone} cued band`).toBeGreaterThan(3)
      // A band is the stronger edge in every role, cued or not.
      expect(band, `${tone} band`).toBeGreaterThan(ring * 1.4)
      expect(band, `${tone} band over cued`).toBeGreaterThan(cued)
    }
    // The primary's band is brighter than the quiet role's, whatever the tones' own lightness.
    const lit = (tone: keyof typeof tones) =>
      contrast(
        tones[tone],
        dustRim('button-contained', { ...rest, tone, primary: tone === 'primary' }),
      )
    expect(lit('primary')).toBeGreaterThan(lit('neutral'))
    expect(lit('primary')).toBeGreaterThan(lit('danger'))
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

  // ── Bodies and the seated rim ───────────────────────────────────────────────────────────────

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
        rimTint: [b[base + 13]!, b[base + 14]!, b[base + 15]!],
        rimAlpha: b[base + 16]!,
        rimHalf: b[base + 17]!,
        baseline: b[base + 18]!,
        margin: b[base + 19]!,
        grain: b[base + 20]!,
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

  it('seats a field\u2019s rim only as its dust packs down: never ahead of the gather, gone before the scatter ends', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    sim.setChromeColors({ well: [0.12, 0.15, 0.24], rim: [0.8, 0.7, 1], glint: [1, 1, 1] })
    const field = open(1, fieldRect, { kind: 'field' })
    const enter = dustEnterMs(rimPerimeter(fieldRect))
    // Early in the gather the points are still in flight: there is no line on the boundary yet.
    run(sim, [field], 0, enter * 0.4)
    expect(sim.readout(1)?.phase).toBe('gathering')
    expect(bodyAt(sim, fieldRect)?.rimAlpha ?? 0).toBe(0)
    expect(sim.readout(1)?.content).toBe(0)
    // Settled: the well, the rim with its baseline and margin, and the content.
    run(sim, [field], enter * 0.4 + 16, enter + 400)
    const seated = bodyAt(sim, fieldRect)!
    expect(seated.tint[0]).toBeCloseTo(0.12)
    expect(seated.tint[2]).toBeCloseTo(0.24)
    expect(seated.rimAlpha).toBeGreaterThan(0.85)
    expect(seated.baseline).toBeGreaterThan(0)
    expect(seated.margin).toBeGreaterThan(0)
    expect(seated.grain).toBeLessThan(0.7)
    // Going: the rim loosens first, and is gone while points are still leaving.
    const leaving = { ...field, leaving: true }
    const leave = dustLeaveMs(rimPerimeter(fieldRect))
    run(sim, [leaving], enter + 416, enter + 416 + leave * 0.6)
    expect(sim.readout(1)?.phase).toBe('scattering')
    expect(bodyAt(sim, fieldRect)?.rimAlpha ?? 0).toBeLessThan(0.05)
  })

  it('writes focus and a refused value into the rim of the field that has them', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    sim.setChromeColors({ rim: [0.8, 0.7, 1], glint: [1, 1, 1], danger: [0.9, 0.5, 0.5] })
    const plain = open(1, fieldRect, { kind: 'field' })
    const focusedRect = { ...fieldRect, y: 220 }
    const invalidRect = { ...fieldRect, y: 320 }
    const surfaces = [
      plain,
      open(2, focusedRect, { kind: 'field', focused: true }),
      open(3, invalidRect, { kind: 'field', invalid: true }),
    ]
    run(sim, surfaces, 0, 2000)
    const rest = bodyAt(sim, fieldRect)!
    const focused = bodyAt(sim, focusedRect)!
    const invalid = bodyAt(sim, invalidRect)!
    expect(focused.rimAlpha).toBeGreaterThan(rest.rimAlpha)
    expect(focused.rimHalf).toBeGreaterThan(rest.rimHalf * 1.4)
    expect(focused.grain).toBeGreaterThan(0.9)
    // Lifted toward the glint.
    expect(focused.rimTint[1]).toBeGreaterThan(rest.rimTint[1]!)
    // The refused field's rim is the danger tone, not the dust.
    expect(invalid.rimTint[0]).toBeCloseTo(0.9)
    expect(invalid.rimTint[1]).toBeCloseTo(0.5)
  })

  it('draws a field after the panel it sits in, whichever registered first', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    // A child mounts — and registers — before its parent.
    const surfaces = [open(2, fieldRect, { kind: 'field', parentId: 1 }), open(1)]
    run(sim, surfaces, 0, 2500)
    expect(bodyAt(sim, panel)!.index).toBeLessThan(bodyAt(sim, fieldRect)!.index)
  })

  it('keeps the rim seated under reduced motion, fading in with the surface', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 5)
    const field = open(1, fieldRect, { kind: 'field' })
    run(sim, [field], 0, 1000, true)
    expect(bodyAt(sim, fieldRect)!.rimAlpha).toBeGreaterThan(0.85)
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

  it('seats a cue’s points clear of the control, in a band tighter than a surface’s own', () => {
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
    expect(reach(sim).mean).toBeLessThan(reach(own).mean * 0.6)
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

  // ── Buttons: one material at three densities ────────────────────────────────────────────────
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

  it('draws a contained control as a packed band in its role\u2019s tone, with no face of its own', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 21)
    sim.setChromeColors({
      rim: [0.8, 0.7, 1],
      glint: [1, 1, 1],
      danger: [0.9, 0.5, 0.5],
      secondary: [0.78, 0.92, 0.33],
    })
    const ringRect = { ...control, y: 600 }
    const plainRect = { ...control, y: 500 }
    run(
      sim,
      [
        contained(1, control, { tone: 'danger' }),
        button(2, ringRect, { tone: 'secondary' }),
        contained(3, plainRect, { tone: 'primary', primary: true }),
      ],
      0,
      2000,
    )
    const band = bodyAt(sim, control)!
    const ring = bodyAt(sim, ringRect)!
    const main = bodyAt(sim, plainRect)!
    // The body is the depth an outlined control stands on, at the same strength: the default
    // body colour (no well, no role colour), which over a dust dialog is nothing at all.
    expect(band.alpha).toBeCloseTo(ring.alpha, 5)
    expect(band.tint).toEqual(ring.tint)
    // The band: full strength, more than twice the ring's width, its grains closed up.
    expect(band.rimAlpha).toBe(1)
    expect(band.rimHalf).toBeGreaterThan(ring.rimHalf * 2)
    expect(band.grain).toBeGreaterThan(0.85)
    expect(ring.grain).toBeLessThan(0.81)
    // Each rim is its role's tone, lifted a little toward the glint: red stays the red channel's.
    expect(band.rimTint[0]).toBeGreaterThan(0.9)
    expect(band.rimTint[1]).toBeGreaterThan(0.5)
    expect(band.rimTint[1]).toBeLessThan(0.65)
    expect(ring.rimTint[1]).toBeGreaterThan(0.92)
    expect(ring.rimTint[2]).toBeLessThan(0.5)
    // The primary action is the dust itself, lifted furthest.
    expect(main.rimTint[1]).toBeGreaterThan(0.7 + 0.3 * 0.3)
    expect(main.rimTint[2]).toBe(1)
  })

  it('holds a contained control\u2019s loose dust tight against its band, where an outlined one lets it drift', () => {
    const packed = new DustChromeSim(DUST_CHROME_CEILING, 22)
    run(packed, [contained(1, control)], 0, 2000)
    const loose = new DustChromeSim(DUST_CHROME_CEILING, 22)
    run(loose, [button(1, control)], 0, 2000)
    // No point strays further out than a cue's stand-off leaves room for (4px, and a px of the
    // settled current), and the band of dust is about half as wide.
    expect(hold(packed, control).outward).toBeLessThanOrEqual(5.2)
    expect(hold(packed, control).mean).toBeLessThan(hold(loose, control).mean * 0.7)
    // Fewer loose points than an outlined control, not more: the dust is in the band.
    expect(packed.heldBy(1)).toBeLessThan(loose.heldBy(1))
    expect(packed.heldBy(1)).toBeGreaterThan(loose.heldBy(1) * 0.6)
  })

  it('steps a contained control back as a cue forms round it, and brings it forward again as the cue goes', () => {
    const sim = new DustChromeSim(DUST_CHROME_CEILING, 23)
    sim.setChromeColors({ rim: [0.8, 0.7, 1], glint: [1, 1, 1] })
    const target = contained(1, control, { tone: 'primary', primary: true })
    run(sim, [target], 0, 1600)
    const alone = bodyAt(sim, control)!
    const dustAlone = hold(sim, control).alpha
    expect(alone.rimAlpha).toBe(1)

    // The cue's own points are counted out of the control's by reading the body, and the
    // control's dust by the points within its own tight band.
    const ring = cue(2, control, 1, { pulseMs: 1800 })
    run(sim, [target, ring], 1616, 3600)
    expect(sim.readout(2)?.phase).toBe('settled')
    const under = bodyAt(sim, control)!
    expect(under.rimAlpha).toBeCloseTo(0.58, 2)
    expect(under.rimHalf).toBeLessThan(alone.rimHalf * 0.8)
    expect(under.grain).toBe(1)
    // No lift left: the band is the dust's own colour, the brightness is the ring's.
    expect(under.rimTint[1]).toBeLessThan(alone.rimTint[1]!)

    // A second control beside it, with no cue, is left as it was.
    const besideRect = { ...control, x: 400 }
    const both = new DustChromeSim(DUST_CHROME_CEILING, 23)
    const beside = contained(3, besideRect, { tone: 'primary', primary: true })
    run(both, [target, beside, ring], 0, 3600)
    expect(bodyAt(both, besideRect)!.rimAlpha).toBe(1)
    expect(bodyAt(both, control)!.rimAlpha).toBeCloseTo(0.58, 2)
    const tight = (from: DustChromeSim, rect: DustChromeRect) => {
      let alpha = 0
      let n = 0
      for (let slot = 0; slot < from.pointCount; slot++) {
        const base = slot * DUST_POINT_STRIDE
        if (from.points[base + 2]! === 0) continue
        if (boundaryDistance(rect, from.points[base]!, from.points[base + 1]!) > 2.5) continue
        alpha += from.points[base + 3]!
        n++
      }
      return alpha / n
    }
    expect(tight(both, control)).toBeLessThan(tight(both, besideRect) * 0.75)
    expect(dustAlone).toBeGreaterThan(0)

    // The cue leaves: the band comes back with it, eased, not on one frame.
    const leaving = { ...ring, leaving: true }
    sim.step([target, leaving], 3616, false, view)
    expect(bodyAt(sim, control)!.rimAlpha).toBeLessThan(0.75)
    run(sim, [target, leaving], 3632, 6400)
    run(sim, [target], 6416, 6480)
    expect(bodyAt(sim, control)!.rimAlpha).toBe(1)
    expect(bodyAt(sim, control)!.rimHalf).toBeCloseTo(alone.rimHalf, 5)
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
