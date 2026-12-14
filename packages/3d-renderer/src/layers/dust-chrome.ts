// The dust chrome material, the half of it that is arithmetic: which chrome surfaces exist, how many
// points each one is allotted out of one shared ceiling, where on a rounded rectangle's rim each
// point seats, and where every point is on this frame as it gathers, rests or scatters. No three
// and no DOM in here, so the whole thing runs in a unit test; `DustChromeLayer.tsx` is the draw.
//
// The chrome itself lives in the design system, which never imports the renderer (ARCH-25). The
// two meet through the PORT below: the design system keeps a registry of its open surfaces, the
// web app hands that registry to the layer, and the layer reads it every frame. The registry's
// shape is mirrored here rather than imported, so the renderer stays liftable; the composition
// site is where TypeScript checks the two halves still agree.

/** What a chrome surface is, as far as its dust is concerned. */
export type DustChromeKind =
  'panel' | 'popover' | 'toast' | 'tooltip' | 'button-contained' | 'button-outlined'

/** A rectangle in viewport CSS pixels, with its four corner radii (top-left, top-right,
 *  bottom-right, bottom-left) — the box the points gather around. */
export interface DustChromeRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly radii: readonly [number, number, number, number]
}

/** One registered surface, as the registry reports it. Times are `performance.now()` stamps. */
export interface DustChromeSurface {
  readonly id: number
  readonly kind: DustChromeKind
  /** A surface that interrupts: the sky behind it dims while it is open. */
  readonly scrim: boolean
  readonly enteredAt: number
  /** Set the moment the surface starts to go; `null` while it is open. */
  readonly leftAt: number | null
  /** The surface's current box, or `null` while it has none (not yet laid out, detached). */
  measure(): DustChromeRect | null
}

/** The chrome's own colours, as `#rrggbb`: the renderer never names a colour (UI-32). */
export interface DustChromePalette {
  /** The lit colour the points are made of. */
  readonly specular: string
  /** The dark the body is made of. */
  readonly depth: string
  /** A few lit colours the points are spread across, the specular among them. */
  readonly tints: readonly string[]
}

/** A canvas host's grip on the registry: which surfaces it is drawing right now. */
export interface DustChromeHost {
  claim(id: number, drawn: boolean): void
  release(): void
}

/** The port the design system's registry satisfies. */
export interface DustChromeSource {
  surfaces(): readonly DustChromeSurface[]
  palette(): DustChromePalette
  attachHost(): DustChromeHost
}

// ── Budget ────────────────────────────────────────────────────────────────────────────────────

/**
 * Every point on screen comes out of this one pool, whatever is open. Sized for a dialog, a sheet,
 * a toast, a tooltip and a handful of buttons at once with room to spare; past it every rim thins
 * in proportion rather than any surface going without (see `allotDust`).
 */
export const DUST_CHROME_CEILING = 1536

/** Points per pixel of rim, and the floor and cap each kind of surface takes. */
const ALLOTMENT: Record<DustChromeKind, { perPx: number; min: number; max: number }> = {
  panel: { perPx: 0.16, min: 48, max: 420 },
  popover: { perPx: 0.16, min: 32, max: 160 },
  toast: { perPx: 0.16, min: 32, max: 120 },
  tooltip: { perPx: 0.1, min: 10, max: 22 },
  'button-outlined': { perPx: 0.14, min: 20, max: 64 },
  'button-contained': { perPx: 0.04, min: 6, max: 12 },
}

/** The soft dark body behind each kind: how dark, and how wide its feathered edge is (px). */
const BODY: Record<DustChromeKind, { alpha: number; feather: number }> = {
  panel: { alpha: 0.9, feather: 10 },
  popover: { alpha: 0.9, feather: 8 },
  toast: { alpha: 0.86, feather: 8 },
  tooltip: { alpha: 0.86, feather: 6 },
  'button-outlined': { alpha: 0.42, feather: 6 },
  // Contained keeps its bright CSS body; the renderer adds only the few points at its edge.
  'button-contained': { alpha: 0, feather: 0 },
}

/** How far the sky dims under a surface that interrupts. */
const SCRIM_ALPHA = 0.42

/** Points a surface of this kind and rim length asks for. */
export function dustRequest(kind: DustChromeKind, perimeter: number): number {
  const { perPx, min, max } = ALLOTMENT[kind]
  return Math.min(max, Math.max(min, Math.round(perimeter * perPx)))
}

/**
 * Share the ceiling. Under it, everyone gets what they asked for; over it, every request is scaled
 * by the same factor, so a crowded screen thins every rim evenly instead of starving the last
 * surface to open.
 */
export function allotDust(requests: readonly number[], ceiling: number): number[] {
  const total = requests.reduce((sum, n) => sum + n, 0)
  if (total <= ceiling) return [...requests]
  const scale = ceiling / total
  return requests.map((n) => Math.floor(n * scale))
}

// ── Rim geometry ──────────────────────────────────────────────────────────────────────────────

export interface RimSample {
  x: number
  y: number
  /** Outward unit normal. */
  nx: number
  ny: number
}

function clampedRadii(rect: DustChromeRect): [number, number, number, number] {
  const cap = Math.max(0, Math.min(rect.width, rect.height) / 2)
  return [
    Math.min(rect.radii[0], cap),
    Math.min(rect.radii[1], cap),
    Math.min(rect.radii[2], cap),
    Math.min(rect.radii[3], cap),
  ]
}

/** The length of a rounded rectangle's boundary. */
export function rimPerimeter(rect: DustChromeRect): number {
  const [tl, tr, br, bl] = clampedRadii(rect)
  const straight =
    rect.width -
    tl -
    tr +
    (rect.height - tr - br) +
    (rect.width - br - bl) +
    (rect.height - bl - tl)
  return Math.max(0, straight) + (Math.PI / 2) * (tl + tr + br + bl)
}

const QUARTER = Math.PI / 2

/**
 * The point `t` (0..1) of the way around the rim, clockwise from the end of the top-left corner,
 * with its outward normal. Straight edges and quarter arcs are walked in order, so a uniform `t`
 * seats points at a uniform density along the whole boundary, corners included.
 */
export function rimPoint(rect: DustChromeRect, t: number, out: RimSample): RimSample {
  const [tl, tr, br, bl] = clampedRadii(rect)
  const { x, y, width: w, height: h } = rect
  let s = (((t % 1) + 1) % 1) * rimPerimeter(rect)

  // Walked without allocating: this runs once per point per frame.
  let length = w - tl - tr
  if (length > 0 && s <= length) return edge(out, x + tl + s, y, 0, -1)
  s -= Math.max(0, length)
  length = QUARTER * tr
  if (length > 0 && s <= length) return arc(out, x + w - tr, y + tr, tr, -QUARTER + s / tr)
  s -= length
  length = h - tr - br
  if (length > 0 && s <= length) return edge(out, x + w, y + tr + s, 1, 0)
  s -= Math.max(0, length)
  length = QUARTER * br
  if (length > 0 && s <= length) return arc(out, x + w - br, y + h - br, br, s / br)
  s -= length
  length = w - br - bl
  if (length > 0 && s <= length) return edge(out, x + w - br - s, y + h, 0, 1)
  s -= Math.max(0, length)
  length = QUARTER * bl
  if (length > 0 && s <= length) return arc(out, x + bl, y + h - bl, bl, QUARTER + s / bl)
  s -= length
  length = h - bl - tl
  if (length > 0 && s <= length) return edge(out, x, y + h - bl - s, -1, 0)
  s -= Math.max(0, length)
  length = QUARTER * tl
  if (length > 0) return arc(out, x + tl, y + tl, tl, Math.PI + Math.min(s, length) / tl)
  return edge(out, x, y, -1, 0)
}

function edge(out: RimSample, x: number, y: number, nx: number, ny: number): RimSample {
  out.x = x
  out.y = y
  out.nx = nx
  out.ny = ny
  return out
}

function arc(out: RimSample, cx: number, cy: number, r: number, angle: number): RimSample {
  out.nx = Math.cos(angle)
  out.ny = Math.sin(angle)
  out.x = cx + out.nx * r
  out.y = cy + out.ny * r
  return out
}

// ── Timing ────────────────────────────────────────────────────────────────────────────────────

/** The gather: how long a point's flight in takes, and how far apart the points start theirs. */
export const DUST_ENTER_MS = 700
const ENTER_STAGGER_MS = 280
/** The scatter: how long the points take to go back out. The layer keeps a closed surface alive
 *  this long after the DOM has dropped it, so the scatter has something to scatter from. */
export const DUST_LEAVE_MS = 440
const BODY_IN_MS = 260
/** Under reduced motion nothing flies: the points fade in seated and fade out in place. */
const REDUCED_ENTER_MS = 220
const REDUCED_LEAVE_MS = 160

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeOutCubic = (p: number) => 1 - (1 - p) ** 3
const easeInQuad = (p: number) => p * p
const smooth = (p: number) => p * p * (3 - 2 * p)

// ── Per-frame state ───────────────────────────────────────────────────────────────────────────

/** What the layer hands the simulation each frame: a surface with its box in CANVAS pixels. */
export interface DustFrameSurface {
  readonly id: number
  readonly kind: DustChromeKind
  readonly scrim: boolean
  readonly enteredAt: number
  readonly leftAt: number | null
  readonly rect: DustChromeRect
}

export interface DustFrameView {
  readonly width: number
  readonly height: number
}

/** Floats per point instance: x, y, radius, alpha. */
export const DUST_POINT_STRIDE = 4
/** Floats per body instance: rect (4) · radii (4) · colour + alpha (4) · feather (1). */
export const DUST_BODY_STRIDE = 13
const MAX_BODIES = 40

// A small deterministic generator, so every seat and flight is the same on every run — the dust
// is a material, and a material does not look different each time the page loads.
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The simulation. It owns a fixed pool of point slots; a surface takes slots when it opens and
 * hands them back after it has scattered, so a point keeps its seat, size and flight for as long as
 * its surface is on screen and nothing jumps when a neighbour opens. `step` writes the frame into
 * `points` and `bodies`, laid out for upload as instanced attributes.
 */
export class DustChromeSim {
  readonly capacity: number
  readonly points: Float32Array
  readonly bodies: Float32Array
  /** Point instances to draw: one past the highest slot in use (slots are not compacted). */
  pointCount = 0
  bodyCount = 0

  // Static per-slot traits, drawn once.
  private readonly seatT: Float32Array
  private readonly seatOffset: Float32Array
  private readonly radius: Float32Array
  private readonly alpha: Float32Array
  private readonly homeAngle: Float32Array
  private readonly homeDist: Float32Array
  private readonly stagger: Float32Array
  private readonly driftPhase: Float32Array
  private readonly driftRate: Float32Array
  readonly tintIndex: Uint8Array

  private readonly owner: Int32Array
  private readonly assignedAt: Float64Array
  private readonly free: number[]
  private readonly held = new Map<number, number[]>()
  private readonly bodyColor: [number, number, number] = [0, 0, 0]

  constructor(capacity = DUST_CHROME_CEILING, seed = 7) {
    this.capacity = capacity
    this.points = new Float32Array(capacity * DUST_POINT_STRIDE)
    this.bodies = new Float32Array(MAX_BODIES * DUST_BODY_STRIDE)
    this.seatT = new Float32Array(capacity)
    this.seatOffset = new Float32Array(capacity)
    this.radius = new Float32Array(capacity)
    this.alpha = new Float32Array(capacity)
    this.homeAngle = new Float32Array(capacity)
    this.homeDist = new Float32Array(capacity)
    this.stagger = new Float32Array(capacity)
    this.driftPhase = new Float32Array(capacity)
    this.driftRate = new Float32Array(capacity)
    this.tintIndex = new Uint8Array(capacity)
    this.owner = new Int32Array(capacity).fill(-1)
    this.assignedAt = new Float64Array(capacity)
    this.free = []
    const random = mulberry32(seed)
    const gaussian = () => {
      // Box–Muller, one sample.
      const u = Math.max(random(), 1e-6)
      const v = random()
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
    }
    for (let i = 0; i < capacity; i++) {
      this.seatT[i] = random()
      // Densest on the boundary, thinning away from it: most points sit within a few pixels of
      // the rim, a few stray further out, and none go deep into the body where the text is.
      const stray = random() < 0.2
      const offset = gaussian() * (stray ? 11 : 3.2)
      this.seatOffset[i] = Math.max(-7, offset)
      const size = random()
      this.radius[i] =
        size < 0.7
          ? 0.8 + random() * 0.5
          : size < 0.95
            ? 1.3 + random() * 0.5
            : 1.9 + random() * 0.6
      this.alpha[i] = size < 0.7 ? 0.5 + random() * 0.3 : size < 0.95 ? 0.7 + random() * 0.2 : 0.9
      this.homeAngle[i] = random() * Math.PI * 2
      this.homeDist[i] = 90 + random() * 170
      this.stagger[i] = random()
      this.driftPhase[i] = random() * Math.PI * 2
      this.driftRate[i] = 0.25 + random() * 0.45
      const tint = random()
      this.tintIndex[i] = tint < 0.7 ? 0 : tint < 0.82 ? 1 : tint < 0.92 ? 2 : 3
    }
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i)
  }

  /** The body colour, as 0..1 channels in the output encoding. */
  setBodyColor(r: number, g: number, b: number) {
    this.bodyColor[0] = r
    this.bodyColor[1] = g
    this.bodyColor[2] = b
  }

  /** Slots currently held by a surface (for tests and budget readouts). */
  heldBy(id: number): number {
    return this.held.get(id)?.length ?? 0
  }

  /**
   * Advance to `now`. `surfaces` is every surface the layer wants drawn this frame, closed ones
   * included until their scatter is over; a surface missing from the list gives its slots back.
   */
  step(
    surfaces: readonly DustFrameSurface[],
    now: number,
    reducedMotion: boolean,
    view: DustFrameView,
  ): void {
    this.reconcile(surfaces, now)
    this.composePoints(surfaces, now, reducedMotion)
    this.composeBodies(surfaces, now, reducedMotion, view)
  }

  private reconcile(surfaces: readonly DustFrameSurface[], now: number) {
    const present = new Set<number>()
    for (const surface of surfaces) present.add(surface.id)
    for (const [id, slots] of this.held) {
      if (!present.has(id)) {
        this.give(slots, slots.length)
        this.held.delete(id)
      }
    }

    // Leaving surfaces keep what they have; the open ones share what is left.
    let reserved = 0
    const open: DustFrameSurface[] = []
    const requests: number[] = []
    for (const surface of surfaces) {
      if (surface.leftAt !== null) {
        reserved += this.held.get(surface.id)?.length ?? 0
        continue
      }
      open.push(surface)
      requests.push(dustRequest(surface.kind, rimPerimeter(surface.rect)))
    }
    const allotted = allotDust(requests, Math.max(0, this.capacity - reserved))

    open.forEach((surface, index) => {
      const slots = this.held.get(surface.id) ?? []
      if (!this.held.has(surface.id)) this.held.set(surface.id, slots)
      const desired = allotted[index] ?? 0
      const current = slots.length
      // Hysteresis: a rim that is being dragged or resized must not churn its points over a
      // few pixels of perimeter; only a real change in allotment moves slots.
      const threshold = current === 0 ? 0 : Math.max(3, current * 0.08)
      if (desired > current + threshold) {
        // Points joining a surface still in its gather fly in with the rest; later ones (budget
        // freed by a neighbour closing) arrive as their own small gather.
        const joinedAt = now - surface.enteredAt < DUST_ENTER_MS ? surface.enteredAt : now
        this.take(slots, desired - current, surface.id, joinedAt)
      } else if (desired < current - threshold) {
        this.give(slots, current - desired)
      }
    })
  }

  private take(into: number[], count: number, id: number, at: number) {
    for (let n = 0; n < count; n++) {
      const slot = this.free.pop()
      if (slot === undefined) return
      this.owner[slot] = id
      this.assignedAt[slot] = at
      into.push(slot)
    }
  }

  private give(from: number[], count: number) {
    for (let n = 0; n < count; n++) {
      const slot = from.pop()
      if (slot === undefined) return
      this.owner[slot] = -1
      this.points.fill(0, slot * DUST_POINT_STRIDE, slot * DUST_POINT_STRIDE + DUST_POINT_STRIDE)
      this.free.push(slot)
    }
  }

  private composePoints(
    surfaces: readonly DustFrameSurface[],
    now: number,
    reducedMotion: boolean,
  ) {
    const sample: RimSample = { x: 0, y: 0, nx: 0, ny: 0 }
    const seconds = now / 1000
    let highest = -1
    for (const surface of surfaces) {
      const slots = this.held.get(surface.id)
      if (!slots) continue
      const { rect } = surface
      for (const slot of slots) {
        if (slot > highest) highest = slot
        rimPoint(rect, this.seatT[slot]!, sample)
        const offset = this.seatOffset[slot]!
        let x = sample.x + sample.nx * offset
        let y = sample.y + sample.ny * offset
        let alpha = this.alpha[slot]!

        if (surface.leftAt !== null) {
          const q = clamp01(
            (now - surface.leftAt) / (reducedMotion ? REDUCED_LEAVE_MS : DUST_LEAVE_MS),
          )
          alpha *= 1 - q
          if (!reducedMotion) {
            const flight = easeInQuad(q) * this.homeDist[slot]! * 0.7
            x += Math.cos(this.homeAngle[slot]!) * flight
            y += Math.sin(this.homeAngle[slot]!) * flight
          }
        } else {
          const since = now - Math.max(surface.enteredAt, this.assignedAt[slot]!)
          if (reducedMotion) {
            alpha *= smooth(clamp01(since / REDUCED_ENTER_MS))
          } else {
            const p = clamp01((since - this.stagger[slot]! * ENTER_STAGGER_MS) / DUST_ENTER_MS)
            const eased = easeOutCubic(p)
            const remaining = (1 - eased) * this.homeDist[slot]!
            const angle = this.homeAngle[slot]!
            // A little curl on the way in, so the flight reads as drift rather than a straight line.
            const curl = Math.sin(p * Math.PI) * 10
            x += Math.cos(angle) * remaining - Math.sin(angle) * curl
            y += Math.sin(angle) * remaining + Math.cos(angle) * curl
            alpha *= smooth(clamp01(p / 0.35))
            if (p >= 1) {
              const phase = this.driftPhase[slot]!
              const rate = this.driftRate[slot]!
              x += Math.sin(seconds * rate * 2 * Math.PI + phase) * 1.3
              y += Math.cos(seconds * rate * 1.37 * 2 * Math.PI + phase) * 1.1
              alpha *= 0.86 + 0.14 * Math.sin(seconds * 1.7 + phase * 3)
            }
          }
        }

        const base = slot * DUST_POINT_STRIDE
        this.points[base] = x
        this.points[base + 1] = y
        this.points[base + 2] = this.radius[slot]!
        this.points[base + 3] = alpha
      }
    }
    this.pointCount = highest + 1
  }

  private composeBodies(
    surfaces: readonly DustFrameSurface[],
    now: number,
    reducedMotion: boolean,
    view: DustFrameView,
  ) {
    let count = 0
    const [r, g, b] = this.bodyColor
    const write = (
      rect: DustChromeRect,
      alpha: number,
      feather: number,
      radii: readonly [number, number, number, number],
    ) => {
      if (count >= MAX_BODIES || alpha <= 0) return
      const base = count * DUST_BODY_STRIDE
      const out = this.bodies
      out[base] = rect.x
      out[base + 1] = rect.y
      out[base + 2] = rect.width
      out[base + 3] = rect.height
      out[base + 4] = radii[0]
      out[base + 5] = radii[1]
      out[base + 6] = radii[2]
      out[base + 7] = radii[3]
      out[base + 8] = r
      out[base + 9] = g
      out[base + 10] = b
      out[base + 11] = alpha
      out[base + 12] = feather
      count++
    }
    const progress = (surface: DustFrameSurface) => {
      if (surface.leftAt !== null) {
        return (
          1 - clamp01((now - surface.leftAt) / (reducedMotion ? REDUCED_LEAVE_MS : DUST_LEAVE_MS))
        )
      }
      return smooth(
        clamp01((now - surface.enteredAt) / (reducedMotion ? REDUCED_ENTER_MS : BODY_IN_MS)),
      )
    }
    // Every dim first, then every body, so a body is never darkened by a sibling's scrim.
    const whole: DustChromeRect = {
      x: -view.width,
      y: -view.height,
      width: view.width * 3,
      height: view.height * 3,
      radii: [0, 0, 0, 0],
    }
    for (const surface of surfaces) {
      if (surface.scrim) write(whole, SCRIM_ALPHA * progress(surface), 1, whole.radii)
    }
    for (const surface of surfaces) {
      const { alpha, feather } = BODY[surface.kind]
      write(surface.rect, alpha * progress(surface), feather, clampedRadii(surface.rect))
    }
    this.bodyCount = count
  }
}
