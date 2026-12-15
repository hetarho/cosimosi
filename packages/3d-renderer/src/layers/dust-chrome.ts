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
  'panel' | 'popover' | 'toast' | 'tooltip' | 'field' | 'button-contained' | 'button-outlined'

/** Where a surface is in the one choreography every surface shares. */
export type DustChromePhase = 'scattered' | 'gathering' | 'settled' | 'scattering'

/** A rectangle in viewport CSS pixels, with its four corner radii (top-left, top-right,
 *  bottom-right, bottom-left) — the box the points gather around. */
export interface DustChromeRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly radii: readonly [number, number, number, number]
}

/** A surface's box this frame, with the interaction state its dust answers to. */
export interface DustChromeMeasure {
  readonly rect: DustChromeRect
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
}

/** What the simulation tells a surface about itself each frame, for the DOM half to follow. */
export interface DustChromeReadout {
  readonly phase: DustChromePhase
  /** 0 = fully scattered, 1 = seated. */
  readonly gather: number
  /** How present the surface's own content should be: it arrives as the dust settles, and goes
   *  before the dust scatters. */
  readonly content: number
}

/** One registered surface, as the registry reports it. */
export interface DustChromeSurface {
  readonly id: number
  readonly kind: DustChromeKind
  /** A surface that interrupts: the chrome behind it loosens and dims while it is open. */
  readonly scrim: boolean
  /** The screen's primary action: more dust, and glints that pulse. */
  readonly primary: boolean
  /** The surface this one sits inside, if any — a modal's own controls are not "behind" it. */
  readonly parentId: number | null
  /** `true` from the moment the surface starts to go. Reopening clears it. */
  readonly leaving: boolean
  /** The viewer has already seen the surface whole — in its CSS form, or settled under another
   *  host — so a host that takes it up seats its dust in place instead of gathering it. */
  readonly arrived: boolean
  /** The surface whose press brought this one up, if one did: its dust comes from there. */
  readonly originId: number | null
  /** The surface's current box and state, or `null` while it has none (not yet laid out,
   *  detached, hidden, inert). */
  measure(): DustChromeMeasure | null
  /** The layer's word back, once a frame, so the DOM content can follow the dust. */
  report(readout: DustChromeReadout): void
}

/** The chrome's own colours, as `#rrggbb`: the renderer never names a colour (UI-32). */
export interface DustChromePalette {
  /** The dark the body is made of. */
  readonly depth: string
  /** The colours the fine motes are spread across (the primary and its lifts). */
  readonly dust: readonly string[]
  /** The colour of the few bright glints. */
  readonly glint: string
}

/** A canvas host's grip on the registry: which surfaces it is drawing right now. A host is
 *  attached only while its canvas is drawing frames, so the registry never waits on a parked one. */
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
 * Every point on screen comes out of this one pool, whatever is open. Sized so a dialog, a sheet,
 * a toast, a tooltip, the fields in the dialog and the HUD's buttons can all be made of dust at
 * once (about 4,500 points) with room over; past it, every surface keeps its floor and the rest
 * is handed out by importance (see `allotDust`).
 */
export const DUST_CHROME_CEILING = 6144

interface Allotment {
  /** Points per pixel of rim. */
  perPx: number
  /** The floor every surface of the kind keeps even on a crowded screen. */
  min: number
  max: number
  /** Who is served first when the pool runs short. */
  weight: number
}

const ALLOTMENT: Record<DustChromeKind, Allotment> = {
  panel: { perPx: 0.9, min: 160, max: 2400, weight: 50 },
  popover: { perPx: 0.8, min: 120, max: 700, weight: 45 },
  toast: { perPx: 0.8, min: 120, max: 420, weight: 40 },
  field: { perPx: 0.45, min: 32, max: 180, weight: 30 },
  'button-outlined': { perPx: 0.7, min: 48, max: 260, weight: 25 },
  'button-contained': { perPx: 0.3, min: 20, max: 90, weight: 20 },
  tooltip: { perPx: 0.45, min: 28, max: 96, weight: 15 },
}

/** The primary action is made of more dust than its size alone would earn. */
const PRIMARY_BOOST = 1.6
/** Chrome behind a modal thins to this share of its request while the modal is open. */
const DIMMED_SHARE = 0.6

/** The soft dark body behind each kind: how dark, and how wide its feathered edge is (px). */
const BODY: Record<DustChromeKind, { alpha: number; feather: number }> = {
  // 0.93 of the depth over a pure white sky still leaves `text` above 7:1 (UI-7, measured in
  // the variant's report); the sky never reaches white, so there is margin.
  panel: { alpha: 0.93, feather: 18 },
  popover: { alpha: 0.93, feather: 12 },
  toast: { alpha: 0.93, feather: 12 },
  tooltip: { alpha: 0.93, feather: 8 },
  field: { alpha: 0.55, feather: 6 },
  'button-outlined': { alpha: 0.46, feather: 7 },
  // Contained keeps its bright CSS body; the renderer adds only the points at its edge.
  'button-contained': { alpha: 0, feather: 0 },
}

/** How far the sky dims under a surface that interrupts. The chrome behind loosening and
 *  dimming is most of the scrim's job now; this is the remainder. */
const SCRIM_ALPHA = 0.3

/** How wide the band of dust is, in px either side of the boundary, for most of the points. */
const BAND_CORE = 5
/** The looser outer band a minority of points stray into. */
const BAND_STRAY = 14
/** How far inward a point may sit, so the band never reaches the text. */
const BAND_INWARD_LIMIT = -16

export interface DustRequest {
  readonly request: number
  readonly min: number
  readonly weight: number
}

/** Points a surface of this kind and rim length asks for, with its floor and its importance. */
export function dustRequest(
  kind: DustChromeKind,
  perimeter: number,
  options: { primary?: boolean; dimmed?: boolean; modal?: boolean } = {},
): DustRequest {
  const { perPx, min, max, weight } = ALLOTMENT[kind]
  const boost = options.primary ? PRIMARY_BOOST : 1
  const share = options.dimmed ? DIMMED_SHARE : 1
  const request = Math.round(
    Math.min(max * boost, Math.max(min, Math.round(perimeter * perPx * boost))) * share,
  )
  return {
    request: Math.max(request, Math.round(min * share)),
    min: Math.round(min * share),
    // The surface that interrupts, and everything inside it, outranks all the chrome behind.
    weight: weight + (options.modal ? 100 : 0) + (options.primary ? 10 : 0),
  }
}

/**
 * Share the ceiling. Under it, everyone gets what they asked for. Over it, every surface keeps its
 * floor (the floors themselves scaled evenly if even they do not fit), and what is left is handed
 * out in order of importance: the modal and its controls first, then panels, then the small
 * controls, the tooltip last. A crowded screen keeps a thin rim on everything and a full one on
 * what matters, instead of starving the last surface to open.
 */
export function allotDust(requests: readonly DustRequest[], ceiling: number): number[] {
  const total = requests.reduce((sum, r) => sum + r.request, 0)
  if (total <= ceiling) return requests.map((r) => r.request)
  const floors = requests.reduce((sum, r) => sum + r.min, 0)
  if (floors >= ceiling) {
    const scale = ceiling / floors
    return requests.map((r) => Math.floor(r.min * scale))
  }
  const granted = requests.map((r) => r.min)
  let left = ceiling - floors
  const order = requests
    .map((r, index) => ({ r, index }))
    .sort((a, b) => b.r.weight - a.r.weight || a.index - b.index)
  for (const { r, index } of order) {
    if (left <= 0) break
    const extra = Math.min(left, r.request - r.min)
    granted[index] = r.min + extra
    left -= extra
  }
  return granted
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

/**
 * One curve family, scaled by size: a tooltip's gather is quick, a dialog's or a sheet's takes
 * longer. The scatter is the same motion backwards at a little over half the time.
 */
export function dustEnterMs(perimeter: number): number {
  return Math.min(1100, Math.max(280, 160 + perimeter * 0.5))
}
export function dustLeaveMs(perimeter: number): number {
  return dustEnterMs(perimeter) * 0.55
}
/** Under reduced motion nothing travels: the points fade in seated and fade out in place. */
const REDUCED_ENTER_MS = 220
const REDUCED_LEAVE_MS = 160
/** How far apart, as a share of the gather, the points start their flights. */
const STAGGER = 0.45
/** Content is present over the last part of the gather, so words never sit on an empty sky. */
const CONTENT_FROM = 0.68
/** How far the DOM content behind a modal fades, on top of its dust thinning. */
const DIM_CONTENT = 0.5
/** How long a point that joins a surface already seated takes to arrive on its own. */
const LATE_JOIN_MS = 420
/** How long the dust of a surface taken up already whole takes to fade in at its seats. */
const ADOPT_FADE_MS = 260
/**
 * A hand-off runs on its own clock, so the surface it feeds becomes present exactly when it would
 * have anyway: never shorter than that surface's gather, and longer the further the dust has to
 * come, so a hop across a dialog and a crossing of the screen read as the same unhurried motion.
 */
const HAND_BASE_MS = 420
const HAND_MS_PER_PX = 0.85
const HAND_MAX_MS = 1100
/** A hand-off going back (its surface closed before the dust arrived) is quicker, like a scatter. */
const HAND_RETURN = 0.55
/** How long after a surface starts to go its dust is still up for whatever arrives without a
 *  press of its own to come from — a few frames, so one commit's swap pairs and nothing else does. */
const HAND_SWAP_WINDOW_MS = 120
/** Dust that is emitted, rather than carried over, fades in over this share of its flight. */
const HAND_FADE_IN = 0.22
/** A press sends a ripple out along the rim for this long. */
const RIPPLE_MS = 420
/** A toast lands with a small burst on settling. */
const BURST_MS = 380
/** How quickly the dim, hover and focus responses ease in and out. */
const RESPONSE_MS = 160
/** How far the pointer's reach extends. */
const POINTER_RADIUS = 110

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (p: number) => p * p * (3 - 2 * p)
/** Ease out with a small overshoot: the settle at the end of a flight. */
function easeOutSettle(p: number): number {
  const s = 0.9
  const q = p - 1
  return 1 + q * q * ((s + 1) * q + s)
}
function easeInOut(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
}

// ── Per-frame state ───────────────────────────────────────────────────────────────────────────

/** What the layer hands the simulation each frame: a surface with its box in CANVAS pixels. */
export interface DustFrameSurface {
  readonly id: number
  readonly kind: DustChromeKind
  readonly scrim: boolean
  readonly primary: boolean
  readonly parentId: number | null
  readonly leaving: boolean
  readonly rect: DustChromeRect
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
  /** Already seen whole: seat the dust in place. Read on the surface's first frame only. */
  readonly arrived?: boolean
  /** The surface whose press brought this one up. Read on the surface's first frame only. */
  readonly originId?: number | null
}

export interface DustFrameView {
  readonly width: number
  readonly height: number
}

export interface DustPointer {
  readonly x: number
  readonly y: number
}

/** Floats per point instance: x, y, radius, alpha. */
export const DUST_POINT_STRIDE = 4
/** Floats per body instance: rect (4) · radii (4) · colour + alpha (4) · feather (1). */
export const DUST_BODY_STRIDE = 13
const MAX_BODIES = 48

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

/** A surface's continuous state: everything that has to carry across frames so an interruption
 *  reverses from where it is instead of restarting. */
interface SurfaceState {
  /** 0 scattered … 1 seated. Integrated each frame, up while open and down while leaving. */
  gather: number
  phase: DustChromePhase
  /** Eased responses, 0..1. */
  dim: number
  cover: number
  hover: number
  focus: number
  /** Stamps for the one-shot motions. */
  settledAt: number | null
  pressedAt: number | null
  wasPressed: boolean
  /** A per-surface phase so neighbouring surfaces do not breathe in step. */
  seed: number
  enterMs: number
  leaveMs: number
  /** Whether a modal (or the surface's own ancestor modal) stands over it. */
  behindModal: boolean
  /** The frame the surface started to go on, while it is going. */
  leavingSince: number | null
  /** The hand-off's own progress, 0..1, for the points that came from another surface. */
  hand: number
  handMs: number
  /** Whether any of its points are still on a hand-off flight. */
  handing: boolean
}

/** How a point reaches its seat. */
const FROM_HALO = 0
/** From where another surface's dust was: carried over from it, or emitted at its rim. */
const FROM_SURFACE = 1
/** Fading in at the seat, for a surface taken up already whole. */
const IN_PLACE = 2

/**
 * The simulation. It owns a fixed pool of point slots; a surface takes slots when it opens and
 * hands them back after it has scattered, so a point keeps its seat, size and flight for as long as
 * its surface is on screen and nothing jumps when a neighbour opens. `step` writes the frame into
 * `points`, `soft` and `bodies`, laid out for upload as instanced attributes.
 */
export class DustChromeSim {
  readonly capacity: number
  /** Per slot: x, y, radius, alpha. */
  readonly points: Float32Array
  /** Per slot: how soft the sprite's edge is (px) — wide while scattered, tight when seated. */
  readonly soft: Float32Array
  readonly bodies: Float32Array
  /** Point instances to draw: one past the highest slot in use (slots are not compacted). */
  pointCount = 0
  bodyCount = 0
  /** Slots in use this frame, for a budget readout. */
  slotsInUse = 0

  // Static per-slot traits, drawn once.
  private readonly seatT: Float32Array
  private readonly seatOffset: Float32Array
  private readonly radius: Float32Array
  private readonly alpha: Float32Array
  private readonly farTurn: Float32Array
  private readonly farDist: Float32Array
  private readonly curl: Float32Array
  private readonly stagger: Float32Array
  private readonly phase: Float32Array
  private readonly rate: Float32Array
  /** 1 for the few bright glints, 0 for the fine motes. */
  readonly glint: Uint8Array
  /** Which of the palette's dust colours a mote wears. */
  readonly tintIndex: Uint8Array

  private readonly owner: Int32Array
  private readonly assignedAt: Float64Array
  /** Per slot: how it reaches its seat (`FROM_HALO` · `FROM_SURFACE` · `IN_PLACE`). */
  private readonly arrival: Uint8Array
  /** Per slot on a hand-off: where its flight starts, and what the point looked like there. */
  private readonly fromX: Float32Array
  private readonly fromY: Float32Array
  private readonly fromRadius: Float32Array
  private readonly fromAlpha: Float32Array
  private readonly free: number[]
  private readonly held = new Map<number, number[]>()
  private readonly states = new Map<number, SurfaceState>()
  private readonly bodyColor: [number, number, number] = [0, 0, 0]
  private lastNow: number | null = null

  constructor(capacity = DUST_CHROME_CEILING, seed = 7) {
    this.capacity = capacity
    this.points = new Float32Array(capacity * DUST_POINT_STRIDE)
    this.soft = new Float32Array(capacity)
    this.bodies = new Float32Array(MAX_BODIES * DUST_BODY_STRIDE)
    this.seatT = new Float32Array(capacity)
    this.seatOffset = new Float32Array(capacity)
    this.radius = new Float32Array(capacity)
    this.alpha = new Float32Array(capacity)
    this.farTurn = new Float32Array(capacity)
    this.farDist = new Float32Array(capacity)
    this.curl = new Float32Array(capacity)
    this.stagger = new Float32Array(capacity)
    this.phase = new Float32Array(capacity)
    this.rate = new Float32Array(capacity)
    this.glint = new Uint8Array(capacity)
    this.tintIndex = new Uint8Array(capacity)
    this.owner = new Int32Array(capacity).fill(-1)
    this.assignedAt = new Float64Array(capacity)
    this.arrival = new Uint8Array(capacity)
    this.fromX = new Float32Array(capacity)
    this.fromY = new Float32Array(capacity)
    this.fromRadius = new Float32Array(capacity)
    this.fromAlpha = new Float32Array(capacity)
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
      // A band, not a line: densest on the boundary, thinning both ways. Most points sit within a
      // few pixels of the rim, a minority stray wider, and none go deep enough to reach the text.
      const stray = random() < 0.3
      this.seatOffset[i] = Math.max(
        BAND_INWARD_LIMIT,
        gaussian() * (stray ? BAND_STRAY : BAND_CORE),
      )
      // Many fine motes, some middling, a few bright glints.
      const size = random()
      if (size < 0.82) {
        this.radius[i] = 0.55 + random() * 0.5
        this.alpha[i] = 0.5 + random() * 0.3
        this.glint[i] = 0
      } else if (size < 0.97) {
        this.radius[i] = 1.0 + random() * 0.5
        this.alpha[i] = 0.66 + random() * 0.24
        this.glint[i] = 0
      } else {
        this.radius[i] = 1.3 + random() * 0.6
        this.alpha[i] = 0.85
        this.glint[i] = 1
      }
      // Where a point starts its flight: out past the rim, roughly along the normal but turned a
      // little, so the scattered cloud is a loose halo rather than a straight-line burst.
      this.farTurn[i] = (random() - 0.5) * 1.8
      this.farDist[i] = 120 + random() * 260
      // The flight curves one way or the other.
      this.curl[i] = (random() - 0.5) * 2 * (24 + random() * 40)
      this.stagger[i] = random()
      this.phase[i] = random() * Math.PI * 2
      this.rate[i] = 0.3 + random() * 0.5
      const tint = random()
      this.tintIndex[i] = tint < 0.6 ? 0 : tint < 0.85 ? 1 : 2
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

  /** Where a surface is in the choreography, for the layer to hand back to the DOM. */
  readout(id: number, reducedMotion = false): DustChromeReadout | null {
    const state = this.states.get(id)
    if (!state) return null
    const ramp = reducedMotion
      ? smooth(state.gather)
      : smooth(clamp01((state.gather - CONTENT_FROM) / (1 - CONTENT_FROM)))
    // Behind a modal the content dims with its dust; under one it goes with its dust.
    const content = ramp * (1 - DIM_CONTENT * state.dim) * (1 - state.cover)
    return { phase: state.phase, gather: state.gather, content }
  }

  /**
   * Advance to `now`. `surfaces` is every surface the layer wants drawn this frame, leaving ones
   * included until their scatter is over; a surface missing from the list gives its slots back.
   * `pointer` is the cursor in canvas pixels, or `null` when there is none.
   */
  step(
    surfaces: readonly DustFrameSurface[],
    now: number,
    reducedMotion: boolean,
    view: DustFrameView,
    pointer: DustPointer | null = null,
  ): void {
    const dt = this.lastNow === null ? 0 : Math.min(50, Math.max(0, now - this.lastNow))
    this.lastNow = now
    this.advance(surfaces, now, dt, reducedMotion)
    this.reconcile(surfaces, now, reducedMotion)
    this.composePoints(surfaces, now, reducedMotion, pointer)
    this.composeBodies(surfaces, reducedMotion, view)
  }

  private stateOf(surface: DustFrameSurface): SurfaceState {
    let state = this.states.get(surface.id)
    if (!state) {
      const perimeter = rimPerimeter(surface.rect)
      // What the viewer has already seen whole starts seated: there is no gather to play, and a
      // scatter-and-regather of something that was complete is the one thing never to show.
      const seated = surface.arrived === true && !surface.leaving
      state = {
        gather: seated ? 1 : 0,
        phase: seated ? 'settled' : 'scattered',
        dim: 0,
        cover: 0,
        hover: 0,
        focus: 0,
        settledAt: null,
        pressedAt: null,
        wasPressed: false,
        seed: (surface.id * 0.618) % 1,
        enterMs: dustEnterMs(perimeter),
        leaveMs: dustLeaveMs(perimeter),
        behindModal: false,
        leavingSince: null,
        hand: 0,
        handMs: 0,
        handing: false,
      }
      this.states.set(surface.id, state)
    }
    return state
  }

  /** Move every surface's continuous state by `dt`. */
  private advance(
    surfaces: readonly DustFrameSurface[],
    now: number,
    dt: number,
    reducedMotion: boolean,
  ) {
    const present = new Set<number>()
    const byId = new Map<number, DustFrameSurface>()
    for (const surface of surfaces) {
      present.add(surface.id)
      byId.set(surface.id, surface)
    }
    for (const id of this.states.keys()) if (!present.has(id)) this.states.delete(id)

    // The modals standing this frame: anything not inside one is behind it.
    const modals: { surface: DustFrameSurface; state: SurfaceState }[] = []
    for (const surface of surfaces) {
      const state = this.stateOf(surface)
      if (surface.scrim && !surface.leaving) modals.push({ surface, state })
    }
    const isInside = (surface: DustFrameSurface, modalId: number) => {
      let cursor: DustFrameSurface | undefined = surface
      for (let depth = 0; cursor && depth < 16; depth++) {
        if (cursor.id === modalId) return true
        cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId)
      }
      return false
    }
    const response = dt / RESPONSE_MS

    for (const surface of surfaces) {
      const state = this.stateOf(surface)
      const enter = reducedMotion ? REDUCED_ENTER_MS : state.enterMs
      const leave = reducedMotion ? REDUCED_LEAVE_MS : state.leaveMs
      const before = state.gather
      state.gather = clamp01(before + (surface.leaving ? -dt / leave : dt / enter))
      state.phase = surface.leaving
        ? state.gather <= 0
          ? 'scattered'
          : 'scattering'
        : state.gather >= 1
          ? 'settled'
          : 'gathering'
      if (before < 1 && state.gather >= 1) state.settledAt = now
      if (surface.leaving) state.settledAt = null
      if (!surface.leaving) state.leavingSince = null
      else if (state.leavingSince === null) state.leavingSince = now
      if (state.handing) this.advanceHand(surface, state, now, dt)

      // A press is an edge: the ripple starts on the frame the pointer goes down.
      if (surface.pressed && !state.wasPressed) state.pressedAt = now
      state.wasPressed = surface.pressed

      // Behind a modal: dim and loosen by the modal's own gather, so the two move together; and
      // under it: release the dust by how much of this surface the modal covers.
      let dimTarget = 0
      let coverTarget = 0
      state.behindModal = false
      for (const modal of modals) {
        if (modal.surface.id === surface.id || isInside(surface, modal.surface.id)) continue
        state.behindModal = true
        dimTarget = Math.max(dimTarget, modal.state.gather)
        coverTarget = Math.max(
          coverTarget,
          overlap(surface.rect, modal.surface.rect) * modal.state.gather,
        )
      }
      state.dim += (dimTarget - state.dim) * Math.min(1, response)
      state.cover += (coverTarget - state.cover) * Math.min(1, response)
      const hoverTarget = surface.hovered && !surface.disabled ? 1 : 0
      const focusTarget = surface.focused ? 1 : 0
      state.hover += (hoverTarget - state.hover) * Math.min(1, response)
      state.focus += (focusTarget - state.focus) * Math.min(1, response)
    }
  }

  /** Move the hand-off along, and end it once every point has landed and the gather is over —
   *  from there the points are ordinary ones, so a later close scatters them like any others. */
  private advanceHand(surface: DustFrameSurface, state: SurfaceState, now: number, dt: number) {
    const span = Math.max(1, state.handMs)
    state.hand = clamp01(state.hand + (surface.leaving ? -dt / (span * HAND_RETURN) : dt / span))
    if (surface.leaving || state.hand < 1 || state.gather < 1) return
    state.handing = false
    for (const slot of this.held.get(surface.id) ?? []) {
      if (this.arrival[slot] !== FROM_SURFACE) continue
      this.arrival[slot] = FROM_HALO
      // Long seated, as far as the late-join ramp is concerned.
      this.assignedAt[slot] = now - LATE_JOIN_MS
    }
  }

  private reconcile(surfaces: readonly DustFrameSurface[], now: number, reducedMotion: boolean) {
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
    const requests: DustRequest[] = []
    for (const surface of surfaces) {
      if (surface.leaving) {
        reserved += this.held.get(surface.id)?.length ?? 0
        continue
      }
      const state = this.stateOf(surface)
      open.push(surface)
      requests.push(
        dustRequest(surface.kind, rimPerimeter(surface.rect), {
          primary: surface.primary,
          dimmed: state.behindModal,
          // The surface that interrupts, and everything inside it, outranks the chrome behind.
          modal: this.isModalOrInside(surface, surfaces),
        }),
      )
    }
    const allotted = allotDust(requests, Math.max(0, this.capacity - reserved))

    // A surface drawn for the first time takes its dust from wherever it is to come from.
    const arrivals: Arrival[] = []
    open.forEach((surface, index) => {
      if (this.held.has(surface.id)) return
      this.held.set(surface.id, [])
      arrivals.push({ surface, state: this.stateOf(surface), desired: allotted[index] ?? 0 })
    })
    if (arrivals.length > 0) this.arrive(arrivals, surfaces, now, reducedMotion)

    open.forEach((surface, index) => {
      const slots = this.held.get(surface.id) ?? []
      const desired = allotted[index] ?? 0
      const current = slots.length
      // Hysteresis: a rim that is being dragged or resized must not churn its points over a
      // few pixels of perimeter; only a real change in allotment moves slots.
      const threshold = current === 0 ? 0 : Math.max(3, current * 0.08)
      if (desired > current + threshold) {
        this.take(slots, desired - current, surface.id, now)
      } else if (desired < current - threshold) {
        this.give(slots, current - desired)
      }
    })
    let inUse = 0
    for (const slots of this.held.values()) inUse += slots.length
    this.slotsInUse = inUse
  }

  /**
   * Where a new surface's dust comes from. Three cases, and the last is the rule:
   *
   * - It has already been seen whole (`arrived`): its points fade in at their seats.
   * - A press brought it up (`originId`) and this host draws the pressed surface: ALL of its
   *   dust comes from there. If the pressed surface is going, its own points are carried over —
   *   shared among everything that press brought up, in proportion to what each needs — and
   *   whatever is still missing is emitted at its rim; if it stays, it keeps its points and the
   *   new surface's are emitted at its rim.
   * - No press, but something started to go on this very frame (one commit swapped one surface
   *   for another): the new surface takes the going one's points, nearest first.
   * - Otherwise nothing here runs, and the points fly in from the halo as they always have.
   *
   * Under reduced motion nothing travels, so only the first case applies.
   */
  private arrive(
    arrivals: readonly Arrival[],
    surfaces: readonly DustFrameSurface[],
    now: number,
    reducedMotion: boolean,
  ) {
    const byId = new Map<number, DustFrameSurface>()
    for (const surface of surfaces) byId.set(surface.id, surface)

    const pressed = new Map<number, Arrival[]>()
    const unpaired: Arrival[] = []
    for (const arrival of arrivals) {
      const { surface, state, desired } = arrival
      if (state.gather >= 1) {
        // Taken up already whole.
        this.take(this.held.get(surface.id)!, desired, surface.id, now, IN_PLACE)
        continue
      }
      if (reducedMotion) continue
      const originId = surface.originId ?? null
      if (originId !== null && originId !== surface.id && byId.has(originId)) {
        const group = pressed.get(originId)
        if (group) group.push(arrival)
        else pressed.set(originId, [arrival])
      } else {
        unpaired.push(arrival)
      }
    }

    for (const [originId, group] of pressed) {
      const origin = byId.get(originId)!
      const supply = origin.leaving ? (this.held.get(originId) ?? []) : []
      const available = supply.length
      const wanted = group.reduce((sum, arrival) => sum + arrival.desired, 0)
      for (const { surface, state, desired } of group) {
        const slots = this.held.get(surface.id)!
        const share = wanted > 0 ? Math.floor((available * desired) / wanted) : 0
        this.carry(supply, slots, Math.min(desired, share), surface.id, now)
        this.emit(slots, desired - slots.length, surface.id, origin.rect, now)
        this.startHand(state, origin.rect, surface.rect)
      }
    }

    if (unpaired.length === 0) return
    const going: DustFrameSurface[] = []
    for (const surface of surfaces) {
      const since = this.states.get(surface.id)?.leavingSince
      if (!surface.leaving || since === null || since === undefined) continue
      if (now - since > HAND_SWAP_WINDOW_MS) continue
      if ((this.held.get(surface.id)?.length ?? 0) > 0) going.push(surface)
    }
    if (going.length === 0) return
    for (const { surface, state, desired } of unpaired) {
      const slots = this.held.get(surface.id)!
      const nearest = [...going].sort(
        (a, b) => centreDistance(a.rect, surface.rect) - centreDistance(b.rect, surface.rect),
      )
      let from: DustChromeRect | null = null
      for (const donor of nearest) {
        if (slots.length >= desired) break
        const supply = this.held.get(donor.id)!
        if (supply.length === 0) continue
        this.carry(supply, slots, desired - slots.length, surface.id, now)
        from ??= donor.rect
      }
      if (from) this.startHand(state, from, surface.rect)
    }
  }

  private startHand(state: SurfaceState, from: DustChromeRect, to: DustChromeRect) {
    state.hand = 0
    state.handing = true
    state.handMs = Math.max(
      state.enterMs,
      Math.min(HAND_MAX_MS, HAND_BASE_MS + HAND_MS_PER_PX * centreDistance(from, to)),
    )
  }

  /** Move points from a surface that is going to one that is arriving. A point keeps its size,
   *  its colour and where it is; only its owner and its destination change. */
  private carry(from: number[], into: number[], count: number, id: number, at: number) {
    for (let n = 0; n < count; n++) {
      const slot = from.pop()
      if (slot === undefined) return
      const base = slot * DUST_POINT_STRIDE
      this.owner[slot] = id
      this.assignedAt[slot] = at
      this.arrival[slot] = FROM_SURFACE
      this.fromX[slot] = this.points[base]!
      this.fromY[slot] = this.points[base + 1]!
      this.fromRadius[slot] = this.points[base + 2]!
      this.fromAlpha[slot] = this.points[base + 3]!
      into.push(slot)
    }
  }

  /** Fresh points that start on another surface's rim, unseen, and fly from there. */
  private emit(into: number[], count: number, id: number, rim: DustChromeRect, at: number) {
    const sample: RimSample = { x: 0, y: 0, nx: 0, ny: 0 }
    for (let n = 0; n < count; n++) {
      const slot = this.free.pop()
      if (slot === undefined) return
      rimPoint(rim, this.seatT[slot]!, sample)
      const offset = this.seatOffset[slot]!
      this.owner[slot] = id
      this.assignedAt[slot] = at
      this.arrival[slot] = FROM_SURFACE
      this.fromX[slot] = sample.x + sample.nx * offset
      this.fromY[slot] = sample.y + sample.ny * offset
      this.fromRadius[slot] = this.radius[slot]!
      this.fromAlpha[slot] = 0
      into.push(slot)
    }
  }

  private isModalOrInside(
    surface: DustFrameSurface,
    surfaces: readonly DustFrameSurface[],
  ): boolean {
    let cursor: DustFrameSurface | undefined = surface
    for (let depth = 0; cursor && depth < 16; depth++) {
      if (cursor.scrim) return true
      const parentId: number | null = cursor.parentId
      cursor = parentId === null ? undefined : surfaces.find((s) => s.id === parentId)
    }
    return false
  }

  private take(into: number[], count: number, id: number, at: number, arrival = FROM_HALO) {
    for (let n = 0; n < count; n++) {
      const slot = this.free.pop()
      if (slot === undefined) return
      this.owner[slot] = id
      this.assignedAt[slot] = at
      this.arrival[slot] = arrival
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
    pointer: DustPointer | null,
  ) {
    const sample: RimSample = { x: 0, y: 0, nx: 0, ny: 0 }
    const seconds = now / 1000
    let highest = -1
    for (const surface of surfaces) {
      const slots = this.held.get(surface.id)
      if (!slots) continue
      const state = this.stateOf(surface)
      const { rect } = surface
      const g = state.gather
      const isPrimary = surface.primary
      // The whole band breathes slowly; hover and focus tighten it; a modal in front loosens it.
      const breathe = reducedMotion ? 0 : 0.07 * Math.sin(seconds * 2.8 + state.seed * 6.28)
      const bandScale =
        (1 + breathe) * (1 - 0.35 * state.hover) * (1 - 0.3 * state.focus) * (1 + 1.0 * state.dim)
      const alphaScale =
        (1 + 0.3 * state.hover) *
        (1 + 0.2 * state.focus) *
        (1 - 0.6 * state.dim) *
        (1 - state.cover) *
        (surface.disabled ? 0.4 : 1)
      const ripple =
        !reducedMotion && state.pressedAt !== null && now - state.pressedAt < RIPPLE_MS
          ? (now - state.pressedAt) / RIPPLE_MS
          : -1
      const burst =
        !reducedMotion &&
        surface.kind === 'toast' &&
        state.settledAt !== null &&
        now - state.settledAt < BURST_MS
          ? (now - state.settledAt) / BURST_MS
          : -1

      for (const slot of slots) {
        if (slot > highest) highest = slot
        rimPoint(rect, this.seatT[slot]!, sample)
        const nx = sample.nx
        const ny = sample.ny
        const offset = this.seatOffset[slot]! * bandScale
        let seatX = sample.x + nx * offset
        let seatY = sample.y + ny * offset
        let radius = this.radius[slot]! * (1 + 0.5 * state.dim)
        let alpha = this.alpha[slot]! * alphaScale
        let soft = 0.9 + 1.2 * state.dim
        let x: number
        let y: number

        const arrival = this.arrival[slot]!
        // Taken up already whole: the point is at its seat from the first frame and only fades in.
        if (arrival === IN_PLACE) {
          alpha *= smooth(clamp01((now - this.assignedAt[slot]!) / ADOPT_FADE_MS))
        }

        if (reducedMotion) {
          // A plain fade, seated.
          x = seatX
          y = seatY
          alpha *= smooth(g)
        } else {
          // This point's own progress, staggered per point. An ordinary point rides the
          // surface's gather, capped by its own arrival if it joined a surface that was already
          // seated; a point handed over from another surface rides the hand-off's clock.
          const staggered = this.stagger[slot]! * STAGGER
          let raw: number
          if (arrival === FROM_SURFACE) {
            raw = clamp01((state.hand - staggered) / (1 - STAGGER))
          } else {
            const late =
              arrival === IN_PLACE ? 1 : clamp01((now - this.assignedAt[slot]!) / LATE_JOIN_MS)
            raw = Math.min(late, clamp01((g - staggered) / (1 - STAGGER)))
          }

          // Settled extras fade in over the last stretch, so nothing kicks in abruptly.
          const settled = smooth(clamp01((raw - 0.82) / 0.18))
          if (settled > 0) {
            // A slow current along the boundary, divergence-free: the curl of a sine potential,
            // then leaned along the tangent so it reads as flow along the rim rather than a wobble.
            const px = sample.x
            const py = sample.y
            const ph = this.phase[slot]!
            const psiX =
              Math.cos(px * 0.017 + seconds * 0.31 + ph) * Math.sin(py * 0.013 - seconds * 0.23)
            const psiY =
              Math.sin(px * 0.017 + seconds * 0.31 + ph) * Math.cos(py * 0.013 - seconds * 0.23)
            // curl ψ = (∂ψ/∂y, −∂ψ/∂x), up to the constants folded into the amplitudes.
            const flowX = psiY * 0.013
            const flowY = -psiX * 0.017
            const tx = -ny
            const ty = nx
            const along = (flowX * tx + flowY * ty) * 220
            const across = (flowX * nx + flowY * ny) * 70
            seatX += (tx * along + nx * across) * settled
            seatY += (ty * along + ny * across) * settled
            // Twinkle, each on its own phase; the glints of the primary action pulse together.
            const rate = this.rate[slot]!
            let twinkle = 0.78 + 0.22 * Math.sin(seconds * rate * 6.28 + ph)
            if (isPrimary && this.glint[slot] === 1) {
              twinkle *= 0.7 + 0.3 * Math.sin(seconds * 1.1 * 6.28 * 0.25 + state.seed * 6.28)
            }
            alpha *= 1 - settled + settled * twinkle
            // A press ripples outward along the normal; a toast lands with a burst.
            if (ripple >= 0) {
              const push = 9 * Math.sin(Math.PI * ripple) * (1 - ripple)
              seatX += nx * push
              seatY += ny * push
            }
            if (burst >= 0) {
              const push = 10 * Math.sin(Math.PI * burst)
              seatX += nx * push
              seatY += ny * push
            }
          }

          if (arrival === FROM_SURFACE) {
            // The hand-off flight: from where the point was on the other surface, across to its
            // seat on this one. It leaves and lands gently, and bends on the way — more over a
            // long crossing than a short hop — so a stream fans out instead of running as a line.
            const fromX = this.fromX[slot]!
            const fromY = this.fromY[slot]!
            const dx = seatX - fromX
            const dy = seatY - fromY
            const span = Math.hypot(dx, dy)
            const travel = easeInOut(raw)
            const swell = Math.sin(Math.PI * raw)
            const bend =
              span > 0.001 ? (swell * this.curl[slot]! * Math.min(1, span / 240)) / span : 0
            x = fromX + dx * travel - dy * bend
            y = fromY + dy * travel + dx * bend
            // In transit a point is a little larger, softer and brighter, so the crossing reads;
            // at both ends it is exactly the seated point it was and will be. One that was
            // emitted rather than carried over fades in as it sets off.
            const fromRadius = this.fromRadius[slot]!
            const fromAlpha = this.fromAlpha[slot]!
            radius = (fromRadius + (radius - fromRadius) * travel) * (1 + 0.7 * swell)
            soft += 1.1 * swell
            alpha = fromAlpha + (alpha - fromAlpha) * smooth(clamp01(raw / HAND_FADE_IN))
            alpha *= 1 + 0.25 * swell
            // Its surface closed before it landed: it turns back, and goes out with the rest.
            if (surface.leaving) alpha *= smooth(clamp01(g / 0.35))
          } else {
            const eased = easeOutSettle(raw)
            const arrive = smooth(raw)
            // The flight: from a loose halo out past the rim, on a curved path, into the seat.
            const turn = Math.atan2(ny, nx) + this.farTurn[slot]!
            const fx = Math.cos(turn)
            const fy = Math.sin(turn)
            const far = this.farDist[slot]! * (1 - eased)
            const bend = Math.sin(Math.PI * raw) * this.curl[slot]!
            x = seatX + fx * far - fy * bend
            y = seatY + fy * far + fx * bend
            // Scattered points are large and soft; they tighten into focus as they arrive.
            radius *= 1 + 2.5 * (1 - arrive)
            soft += 2.6 * (1 - arrive)
            alpha *= 0.08 + 0.92 * arrive
          }

          // The pointer: dust near the cursor parts around it and brightens.
          if (pointer && settled > 0) {
            const dx = x - pointer.x
            const dy = y - pointer.y
            const dist = Math.hypot(dx, dy)
            if (dist < POINTER_RADIUS && dist > 0.001) {
              const k = (1 - dist / POINTER_RADIUS) ** 2 * settled
              x += (dx / dist) * 16 * k
              y += (dy / dist) * 16 * k
              alpha *= 1 + 0.5 * k
            }
          }
        }

        const base = slot * DUST_POINT_STRIDE
        this.points[base] = x
        this.points[base + 1] = y
        this.points[base + 2] = radius
        this.points[base + 3] = Math.min(1, alpha)
        this.soft[slot] = soft
      }
    }
    this.pointCount = highest + 1
  }

  private composeBodies(
    surfaces: readonly DustFrameSurface[],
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
      if (count >= MAX_BODIES || alpha <= 0.002) return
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
    // The body is in place before the content arrives on it, and goes after the content has gone.
    const bodyProgress = (state: SurfaceState) =>
      reducedMotion ? smooth(state.gather) : easeInOut(clamp01((state.gather - 0.15) / 0.55))
    // Every dim first, then every body, so a body is never darkened by a sibling's scrim.
    const whole: DustChromeRect = {
      x: -view.width,
      y: -view.height,
      width: view.width * 3,
      height: view.height * 3,
      radii: [0, 0, 0, 0],
    }
    for (const surface of surfaces) {
      if (!surface.scrim) continue
      const state = this.stateOf(surface)
      write(whole, SCRIM_ALPHA * smooth(state.gather), 1, whole.radii)
    }
    for (const surface of surfaces) {
      const state = this.stateOf(surface)
      const { alpha, feather } = BODY[surface.kind]
      const dimmed = alpha * (1 - 0.35 * state.dim) * (1 - state.cover)
      write(
        surface.rect,
        dimmed * bodyProgress(state),
        feather * (1 + 0.6 * state.dim),
        clampedRadii(surface.rect),
      )
    }
    this.bodyCount = count
  }
}

// ── Who is drawn ──────────────────────────────────────────────────────────────────────────────

/** How long a surface the DOM has dropped may go on scattering before it is let go regardless. */
const GHOST_LIMIT_MS = 1600

/** The canvas's box in viewport pixels, read live on the frame. */
export interface DustCanvasBox {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** A surface the DOM has dropped or hidden, kept just long enough to scatter from where it was. */
interface Ghost {
  readonly surface: DustFrameSurface
  readonly since: number
}

/**
 * The layer's per-frame decision, kept apart from the draw so it runs in a unit test: which of the
 * registry's surfaces this canvas draws, what it tells the registry about each, and which of the
 * ones it drew before are owed a scatter.
 *
 * - A surface with no box (hidden, not laid out) is neither claimed nor declined. If it was being
 *   drawn, it becomes a ghost and scatters from the box it had; when it comes back before that is
 *   over, the same simulation state carries on from where it is.
 * - A surface outside the canvas is declined, and its points go at once: it is still on screen,
 *   in its CSS form from that frame, and a scatter would play around something standing there
 *   complete. A canvas that covers the viewport declines only what does not show in it at all —
 *   a sheet dragged half off the edge is still its to draw. A canvas that is one specimen on a
 *   page draws only what sits wholly inside it, and never a surface that dims the whole page.
 * - A surface that is gone from the registry becomes a ghost too. A ghost keeps its scrim, so the
 *   dim under a dialog fades with its dust instead of cutting out when the DOM lets go of it.
 * - A surface inside one that is going goes with it, from the same frame. The DOM holds a closing
 *   dialog's controls open until it unmounts, and their dust would otherwise sit on, whole, in a
 *   panel that is already dissolving, and scatter a beat late.
 */
export class DustChromeRoster {
  /** The last frame each surface was drawn at, so one that goes can scatter from where it was. */
  private readonly last = new Map<number, DustFrameSurface>()
  private readonly ghosts = new Map<number, Ghost>()
  private readonly list: DustFrameSurface[] = []
  /** The surfaces drawn live on the last `frame` — the ones that are told their readout. */
  readonly drawn = new Set<number>()

  /**
   * Build this frame's list. `claim` is the host's word to the registry; `gatherOf` reads the
   * simulation, so a ghost is let go once its scatter is over.
   */
  frame(
    surfaces: readonly DustChromeSurface[],
    canvas: DustCanvasBox,
    coversViewport: boolean,
    now: number,
    claim: (id: number, drawn: boolean) => void,
    gatherOf: (id: number) => number | null,
  ): readonly DustFrameSurface[] {
    const { list, drawn, last, ghosts } = this
    list.length = 0
    drawn.clear()
    const { width, height } = canvas

    for (const surface of surfaces) {
      const measured = surface.measure()
      const was = last.get(surface.id)
      // A surface on its way out holds the box it had, if the DOM has already lost it.
      const rect = measured
        ? ({
            x: measured.rect.x - canvas.left,
            y: measured.rect.y - canvas.top,
            width: measured.rect.width,
            height: measured.rect.height,
            radii: measured.rect.radii,
          } satisfies DustChromeRect)
        : surface.leaving
          ? was?.rect
          : undefined
      if (!rect) continue
      const right = rect.x + rect.width
      const bottom = rect.y + rect.height
      const inside = coversViewport
        ? right > 0 && bottom > 0 && rect.x < width && rect.y < height
        : !surface.scrim &&
          rect.x >= -1 &&
          rect.y >= -1 &&
          right <= width + 1 &&
          bottom <= height + 1
      claim(surface.id, inside)
      if (!inside) {
        last.delete(surface.id)
        ghosts.delete(surface.id)
        continue
      }
      ghosts.delete(surface.id)
      const item: DustFrameSurface = {
        id: surface.id,
        kind: surface.kind,
        scrim: surface.scrim && coversViewport,
        primary: surface.primary,
        parentId: surface.parentId,
        leaving: surface.leaving,
        rect,
        hovered: measured?.hovered ?? false,
        pressed: measured?.pressed ?? false,
        focused: measured?.focused ?? false,
        disabled: measured?.disabled ?? false,
        arrived: surface.arrived,
        originId: surface.originId,
      }
      last.set(surface.id, item)
      list.push(item)
      drawn.add(surface.id)
    }

    for (const [id, was] of last) {
      if (drawn.has(id) || ghosts.has(id)) continue
      ghosts.set(id, {
        surface: { ...was, leaving: true, hovered: false, pressed: false },
        since: now,
      })
    }
    for (const [id, ghost] of ghosts) {
      const gather = gatherOf(id)
      if ((gather !== null && gather <= 0) || now - ghost.since > GHOST_LIMIT_MS) {
        ghosts.delete(id)
        last.delete(id)
        continue
      }
      list.push(ghost.surface)
    }

    // What sits inside a surface that is going, goes with it.
    const going = new Set<number>()
    for (const item of list) if (item.leaving) going.add(item.id)
    if (going.size > 0) {
      const parents = new Map<number, number | null>()
      for (const item of list) parents.set(item.id, item.parentId)
      for (let index = 0; index < list.length; index++) {
        const item = list[index]!
        if (item.leaving) continue
        let cursor = item.parentId
        for (let depth = 0; cursor !== null && depth < 16; depth++) {
          if (going.has(cursor)) {
            list[index] = { ...item, leaving: true }
            break
          }
          cursor = parents.get(cursor) ?? null
        }
      }
    }
    return list
  }

  /**
   * Frames are starting again after a pause (a parked canvas). What went from the registry
   * meanwhile went unseen, so it is forgotten rather than scattered late; what is still there is
   * picked up where it was.
   */
  resume(surfaces: readonly DustChromeSurface[]) {
    const present = new Set<number>()
    for (const surface of surfaces) present.add(surface.id)
    for (const id of this.last.keys()) if (!present.has(id)) this.last.delete(id)
    this.ghosts.clear()
  }
}

/** A surface on the first frame it is drawn, with the points it has been allotted. */
interface Arrival {
  readonly surface: DustFrameSurface
  readonly state: SurfaceState
  readonly desired: number
}

function centreDistance(a: DustChromeRect, b: DustChromeRect): number {
  return Math.hypot(
    a.x + a.width / 2 - (b.x + b.width / 2),
    a.y + a.height / 2 - (b.y + b.height / 2),
  )
}

/** How much of `a`'s area `b` covers, 0..1. */
export function overlap(a: DustChromeRect, b: DustChromeRect): number {
  const area = a.width * a.height
  if (area <= 0) return 0
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  if (w <= 0 || h <= 0) return 0
  return (w * h) / area
}
