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

/**
 * What a chrome surface is, as far as its dust is concerned.
 *
 * A `cue` is the odd one: a ring of dust around ANOTHER surface, pointing it out (a guided run's
 * "press this next"). It has no body and no content; it stands off the surface it circles, follows
 * it, arrives on the heels of its dust and goes with it, and when the cue moves on, its points
 * travel to the next place instead of scattering here and gathering there.
 *
 * A `button-text` is a bare label: no seam, no body, no lift, and no points at rest. Hovered or
 * focused, it gathers a dense cloud of motes round the label's box, each drifting on its own,
 * clear of the glyphs and parting around the pointer, and the cloud drifts off when the hand
 * leaves (UI-44, UI-65).
 */
export type DustChromeKind =
  | 'panel'
  | 'popover'
  | 'toast'
  | 'tooltip'
  | 'field'
  | 'button-contained'
  | 'button-outlined'
  | 'button-text'
  | 'cue'

/**
 * The theme role worn by the points of a surface. `primary` is the dust's own colour.
 */
export type DustChromeTone =
  'primary' | 'secondary' | 'tertiary' | 'neutral' | 'danger' | 'warning' | 'success'

interface DustAppearance {
  /** With no explicit choice, primary actions get the wider band. Cues always have one. */
  readonly emphasis?: 'normal' | 'accent'
  /** Multiplier of the points' luminous intensity, clamped to 0…2. */
  readonly brightness?: number
  /** With no role, use the whole set of dust colours. */
  readonly tone?: DustChromeTone | null
  /** A portal control in the guide, above the modal it describes. */
  readonly aboveScrim?: boolean
}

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
  readonly labelWidth?: number
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
  /** A field whose value was refused, or accepted: its rim says so in the tone's own colour. */
  readonly invalid?: boolean
  readonly valid?: boolean
  /** A control whose ARIA state says it is the chosen one (UI-68): pressed, selected, checked or
   *  current. A resting state, apart from hover and focus. */
  readonly held?: boolean
  /** Some part of the box lies under an open `Dialog` or `Sheet` (UI-70), or it sits inside a
   *  surface that does. The registry decides this; the simulation only acts on it: it draws none of
   *  the surface's dust, reports no content, and seats the dust again in place when this clears.
   *  Left out, the surface is never covered, so a registry that does not say gets today's
   *  behaviour. */
  readonly covered?: boolean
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
export interface DustChromeSurface extends DustAppearance {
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
  /** A cue's pulse period in ms, named by whoever owns the cue. Left out, the default. */
  readonly pulseMs?: number | null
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
  /** The face of a field: a step lighter than `depth`, so a place to type reads as set into the
   *  surface it sits in. Left out, a field's face is the depth like every other body. */
  readonly well?: string
  /** The tones a field's rim takes when its value is refused or accepted. Left out, the rim keeps
   *  the dust's own colour in every state. `danger` is also the tone of a button in that role. */
  readonly danger?: string
  readonly success?: string
  readonly warning?: string
  /** The tones of the other button roles; `primary` is the dust itself. */
  readonly secondary?: string
  readonly tertiary?: string
  readonly neutral?: string
}

/** A canvas host's grip on the registry: which surfaces it is drawing right now. A host is
 *  attached only while its canvas is drawing frames, so the registry never waits on a parked one. */
export interface DustChromeHost {
  claim(id: number, drawn: boolean): void
  release(): void
}

/** How a host draws what it claims. */
export interface DustChromeHostOptions {
  /** Whether the host draws each surface's body under its points. A points-only host leaves the
   *  face to the surface's CSS, which then gives up only its edge (UI-67). Defaults to `true`. */
  readonly drawsFace?: boolean
}

/** The port the design system's registry satisfies. */
export interface DustChromeSource {
  surfaces(): readonly DustChromeSurface[]
  palette(): DustChromePalette
  attachHost(options?: DustChromeHostOptions): DustChromeHost
}

// ── Budget ────────────────────────────────────────────────────────────────────────────────────

/**
 * Every point comes from this fixed pool. Under pressure the foreground controls retain
 * a perimeter-based floor and the rest is handed out by importance (see `allotDust`).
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
  popover: { perPx: 0.84, min: 120, max: 900, weight: 45 },
  toast: { perPx: 0.82, min: 120, max: 640, weight: 40 },
  field: { perPx: 0.9, min: 72, max: 1080, weight: 30 },
  'button-outlined': { perPx: 0.85, min: 64, max: 460, weight: 25 },
  'button-contained': { perPx: 0.9, min: 64, max: 460, weight: 28 },
  tooltip: { perPx: 0.8, min: 32, max: 260, weight: 15 },
  // No floor: at rest a text control holds nothing, so a toolbar of them costs no points.
  'button-text': { perPx: 0.6, min: 0, max: 208, weight: 20 },
  cue: { perPx: 1.4, min: 160, max: 640, weight: 60 },
}

/** The most motes a text control's cloud ever holds. */
export const TEXT_CLOUD_MAX = ALLOTMENT['button-text'].max
/** The clear margin in px between the label's box and the nearest mote: no mote crosses the
 *  glyphs, the pointer's parting included. */
export const TEXT_CLOUD_GAP = 0.75
/** Px of outward offset per unit of a mote's seat offset: the cloud's spread, far wider than a
 *  normal seam's `NORMAL_BAND`, so it reads as motes and never as a line. */
const TEXT_CLOUD_SPREAD = 4
/** The farthest a mote sits from the box, in px. */
const TEXT_CLOUD_REACH = 8.5
/** How far a mote is scattered along the rim from its even seat, in px per unit of its turn. */
const TEXT_CLOUD_JITTER = 3.5
/** Each mote's own wander, in px along and across the rim. */
const TEXT_CLOUD_WANDER = 1.5
/** How far out a mote comes in from, and drifts off to, in px. */
const TEXT_CLOUD_DRIFT = 10
/** How long the cloud takes to gather on hover or focus, and to drift off when the hand leaves. */
export const TEXT_CLOUD_IN_MS = 180
export const TEXT_CLOUD_OUT_MS = 420
/** How far the pointer pushes a mote at its closest, in px: the motes part around the hand. */
const TEXT_CLOUD_PART = 1.35
/** The share of the band's depth a cloud mote wears: the farther ones larger and dimmer. */
const TEXT_CLOUD_DEPTH = 0.5
// The dark seats of neighbouring motes must stay distinct as they gather near a label.
const TEXT_SEAT_REACH = 0.55

/** Cap plain labels at the small Button's two 12px side paddings, including in a full-width
 * form. Icon buttons and compound labels keep their measured geometry. */
function cloudBox(surface: DustFrameSurface): DustChromeRect {
  const { labelWidth, rect } = surface
  if (surface.kind !== 'button-text' || !labelWidth || labelWidth + 24 >= rect.width) return rect
  const width = labelWidth + 24
  return { ...rect, x: rect.x + (rect.width - width) / 2, width }
}

/** Extra points for the wider accent band. The cue's request already includes its own boost. */
const PRIMARY_BOOST = 1.4
/** Extra points a held control's seam seats (UI-68): denser, in the same near-line. */
export const HELD_BOOST = 1.3
/** How much brighter a held control's points draw, at full hold. */
export const HELD_GLOW = 0.28
/** Chrome behind a modal thins to this share of its request while the modal is open. */
const DIMMED_SHARE = 0.6

/** A body's lift off the sky: the theme's `depth` cast below it at its distance step (UI-42).
 *  The steps mirror the geometry of the design system's `shadow` tokens (y offset and blur in
 *  px, the `depth` share as alpha); the renderer cannot import the tokens (ARCH-25), so the web
 *  composition site compares the two. */
export type DustLiftStep = 'sm' | 'md' | 'lg'

export interface DustLift {
  readonly y: number
  readonly blur: number
  readonly alpha: number
}

export const DUST_LIFT: Readonly<Record<DustLiftStep, DustLift>> = {
  sm: { y: 1, blur: 2, alpha: 0.5 },
  md: { y: 6, blur: 18, alpha: 0.55 },
  lg: { y: 18, blur: 48, alpha: 0.6 },
}

/** The only thing drawn beneath the points is a soft reading surface and its lift. Even fields
 *  and buttons get their whole outline from individual points. The margin keeps the ink over the
 *  dark. */
interface BodyLook {
  readonly alpha: number
  readonly feather: number
  readonly margin: number
  /** A cue has no body, so it has no lift either. */
  readonly lift: DustLiftStep | null
}

const BODY: Record<DustChromeKind, BodyLook> = {
  panel: { alpha: 0.99, feather: 12, margin: 0, lift: 'md' },
  popover: { alpha: 0.97, feather: 10, margin: 0, lift: 'lg' },
  toast: { alpha: 0.96, feather: 10, margin: 0, lift: 'lg' },
  tooltip: { alpha: 0.95, feather: 8, margin: 0, lift: 'lg' },
  field: { alpha: 0.9, feather: 5, margin: 2, lift: 'sm' },
  'button-outlined': { alpha: 0.8, feather: 6, margin: 1.5, lift: 'sm' },
  'button-contained': { alpha: 0.8, feather: 6, margin: 1.5, lift: 'sm' },
  'button-text': { alpha: 0, feather: 0, margin: 0, lift: null },
  cue: { alpha: 0, feather: 0, margin: 0, lift: null },
}

/** The distance step a surface's body casts: its kind's, except a panel that interrupts (a
 *  dialog over its scrim) floats at `lg`. */
export function dustLiftOf(kind: DustChromeKind, scrim: boolean): DustLiftStep | null {
  const step = BODY[kind].lift
  return step && scrim ? 'lg' : step
}

/**
 * Every point sits on a seat: a faint `depth` halo under its core, drawn in the same fragment.
 * `reach` is how far past the core's radius the seat extends (px), `alpha` its opacity under a
 * settled mote. Over the brightest sky the seat ring holds 3:1 against the sky and the core 3:1
 * against its seat (UI-65, WCAG 1.4.11).
 */
export const DUST_SEAT = { reach: 1.5, alpha: 0.88 } as const

/** A fine mote's alpha range at rest and the floor of its twinkle; most of the seam is these. */
const FINE_ALPHA_MIN = 0.55
const FINE_ALPHA_SPAN = 0.3
const TWINKLE_FLOOR = 0.72
/** A glint's alpha at rest: above every mote's, the band's inner edge included. */
const GLINT_ALPHA = 1
/** The alpha of a typical settled fine mote: the middle of its range at the middle of its
 *  twinkle. The seam's contrast is judged at this core. */
export const DUST_SETTLED_CORE_ALPHA =
  (FINE_ALPHA_MIN + FINE_ALPHA_SPAN / 2) * ((TWINKLE_FLOOR + 1) / 2)

const SCRIM_ALPHA = 0.88
/** Stride in turns along the perimeter. Each new point splits a long gap, so even a partial
 *  allotment wraps the whole shape. Growing or shrinking a surface preserves existing seats. */
const SEAT_STEP = (Math.sqrt(5) - 1) * 0.5
/** Standard deviation in px, before hover and motion: a normal seam never spreads wider than
 *  `NORMAL_BAND`, an accent's band settles at about `ACCENT_BAND`. A few points stray farther. */
export const NORMAL_BAND = 0.28
/** Where inside its bound a normal seam is seated, so its strays never carry it past. */
const NORMAL_SEAT = 0.85
export const ACCENT_BAND = 2.6
const ACCENT_STRAY = 7
/** The share of motes on the long tail. */
const STRAY_SHARE = 0.2

/**
 * The band's depth (UI-65): a seated mote's look follows its signed offset from the rim, fine and
 * sharp on the inner side, larger, softer and dimmer out on the sky side, so a band reads as
 * gathered matter rather than a dotted line. The depth is `offset / (|offset| + reach)`, nil on
 * the rim and nearing ±1 far from it, so a `normal` seam, seated within a pixel, keeps its line.
 * `inside` and `outside` are the gains at full depth on each side; `gap` is the least ratio of the
 * outside mean to the inside mean that a settled accent band or cue shows. Glints keep their own
 * class and a point in flight its own softness: the depth arrives as the point seats.
 */
export const BAND_DEPTH = {
  reach: 3,
  inside: { radius: 0.4, soft: 0.6, alpha: 0.3 },
  outside: { radius: 0.9, soft: 2, alpha: 0.7 },
  gap: { radius: 1.25, soft: 1.5, alpha: 0.8 },
} as const

/** Signed depth in (-1, 1) of a seat `offset` px from the rim, negative inside it. */
export function bandDepth(offset: number): number {
  return offset / (Math.abs(offset) + BAND_DEPTH.reach)
}

function accented(surface: DustFrameSurface): boolean {
  return (
    surface.kind === 'cue' ||
    (surface.emphasis === undefined ? surface.primary : surface.emphasis === 'accent')
  )
}

export interface DustRequest {
  readonly request: number
  readonly min: number
  readonly weight: number
}

/** Points a surface of this kind and rim length asks for, with its floor and its importance.
 *  `lit` is whether a text control's cloud shows: without it a text control asks for nothing. */
export function dustRequest(
  kind: DustChromeKind,
  perimeter: number,
  options: {
    primary?: boolean
    dimmed?: boolean
    modal?: boolean
    held?: boolean
    lit?: boolean
  } = {},
): DustRequest {
  const { perPx, min, max, weight } = ALLOTMENT[kind]
  if (kind === 'button-text') {
    const share = options.dimmed ? DIMMED_SHARE : 1
    const request = options.lit
      ? Math.round(Math.min(max, Math.max(min, Math.round(perimeter * perPx))) * share)
      : 0
    return { request, min: 0, weight: weight + (options.modal ? 100 : 0) }
  }
  const boost = options.primary && kind !== 'cue' ? PRIMARY_BOOST : 1
  // Held is denser, never larger than the kind allows: the cap stays the accent's cap.
  const hold = options.held && kind !== 'cue' ? HELD_BOOST : 1
  const share = options.dimmed ? DIMMED_SHARE : 1
  const request = Math.round(
    Math.min(max * boost, Math.max(min, Math.round(perimeter * perPx * boost * hold))) * share,
  )
  // Controls no longer have a stroke to fall back on. Reserve a share of every visible
  // control's perimeter before handing out extra particles to panels and larger accents.
  const control = kind === 'button-outlined' || kind === 'button-contained' || kind === 'field'
  const floor =
    control && !options.dimmed ? Math.max(min, Math.round(request * 0.6)) : Math.round(min * share)
  return {
    request: Math.max(request, floor),
    min: floor,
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

/** A seat's x, y and unit normal, all at the precision of sampleRim. */
const RIM_STRIDE = 4

/** A flight's unit direction out from the seat, x then y. */
const FAR_DIR_STRIDE = 2

type RimRadii = [number, number, number, number]

function clampedRadii(rect: DustChromeRect, out: RimRadii = [0, 0, 0, 0]): RimRadii {
  const cap = Math.max(0, Math.min(rect.width, rect.height) / 2)
  out[0] = Math.min(rect.radii[0], cap)
  out[1] = Math.min(rect.radii[1], cap)
  out[2] = Math.min(rect.radii[2], cap)
  out[3] = Math.min(rect.radii[3], cap)
  return out
}

/** The length of a rounded rectangle's boundary. */
export function rimPerimeter(rect: DustChromeRect): number {
  return perimeterOf(rect, clampedRadii(rect))
}

function perimeterOf(rect: DustChromeRect, [tl, tr, br, bl]: DustChromeRect['radii']): number {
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
  const radii = clampedRadii(rect)
  return sampleRim(rect, radii, perimeterOf(rect, radii), t, out)
}

/** Reuse one set of clamped radii and one perimeter across the entire surface each frame. */
function sampleRim(
  rect: DustChromeRect,
  radii: DustChromeRect['radii'],
  perimeter: number,
  t: number,
  out: RimSample,
): RimSample {
  const tl = radii[0]
  const tr = radii[1]
  const br = radii[2]
  const bl = radii[3]
  const { x, y, width: w, height: h } = rect
  let s = (t - Math.floor(t)) * perimeter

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
/** Under reduced motion nothing travels: a surface is seated at once and fades out in place. */
const REDUCED_LEAVE_MS = 160
/** How far apart, as a share of the gather, the points start their flights. */
const STAGGER = 0.45
/** Content is present over the last part of the gather, so words never sit on an empty sky. */
const CONTENT_FROM = 0.68
/** How far the DOM content behind a modal fades, on top of its dust thinning. */
const DIM_CONTENT = 0.8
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
/** A surface the registry covers (UI-70) eases out of sight on that clock, and once it is this
 *  far gone it is whole: its points go back to the pool and its content readout is exactly 0.
 *  What is left at this point is a few percent of its alpha. */
const COVER_RELEASED = 0.96
/** How far the pointer's reach extends. */
const POINTER_RADIUS = 110

// ── A cue ─────────────────────────────────────────────────────────────────────────────────────
// The cue orbits in a brighter, wider band. An inner limit keeps it clear of its control.

/** A cue starts to gather once the surface it circles — and every surface that one sits in — is
 *  this far into its own gather: the highlight comes in on the heels of its control's dust and is
 *  never further along than the control is. (A control inside a dialog is only as present as the
 *  dialog; the slowest of the chain is the one that counts.) */
const CUE_FROM = 0.78
/** Dust handed on to a cue sets off at once and is paced to land as its control completes: the
 *  flight lasts this many times what the control still needs, so the first points arrive as the
 *  control's content starts to show and the last a little after it is whole. */
const CUE_LANDS_AFTER = 1.3
const CUE_HAND_MAX_MS = 1500
/** A cue's band against a surface's own, and how much larger and brighter its points are. */
const CUE_BAND = 1.25
const CUE_RADIUS = 1.24
const CUE_ALPHA = 1.42
/** How far inward a cue's point may sit (px): short of the control, so a clear gap is left between
 *  the control's own edge and the ring round it — the gap is what makes it a ring. */
const CUE_INWARD_LIMIT = -2.6
/** How fast a cue's points drift round it, in px of rim a second. */
const CUE_ORBIT_PX_PER_S = 22
/** The pulse: how far the brightness and the band swing either side of rest, and its period when
 *  the cue names none. */
const CUE_PULSE_ALPHA = 0.22
const CUE_PULSE_BAND = 0.16
const CUE_PULSE_MS = 1800
/** How long after a cue has gone its place is still where the next cue's dust comes from. */
const CUE_TRAVEL_WINDOW_MS = 900
/** A cue that starts to go holds its seats this long before it scatters. The cue for the next
 *  step is usually a few frames behind (its box is measured after the commit that dropped this
 *  one), and it should find the ring whole to take over, not already flying apart. */
const CUE_LINGER_MS = 140
/** A hand-off swells its points in transit so a crossing reads; over a hop shorter than this (px)
 *  a cue's points swell in proportion, and a cue that only re-fits its control does not flare. */
const CUE_SWELL_SPAN = 140

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (p: number) => p * p * (3 - 2 * p)
/** How much of a text control's cloud has gathered, eased the way its motes arrive: 0 with none,
 *  1 whole. The cloud is only as opaque as this: no mote's core and no mote's seat is drawn
 *  stronger than its resting light times this share, so a cloud caught gathering or dispersing
 *  reads fainter than a gathered one and never as a sharp partial ring (UI-65). */
export const cloudShare = (cloud: number) => smooth(clamp01(cloud))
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
export interface DustFrameSurface extends DustAppearance {
  readonly id: number
  readonly kind: DustChromeKind
  readonly scrim: boolean
  readonly primary: boolean
  /** An explicit cue over a text anchor takes its own box and has no target to dim. */
  readonly standalone?: boolean
  readonly parentId: number | null
  readonly leaving: boolean
  readonly rect: DustChromeRect
  readonly labelWidth?: number
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
  readonly invalid?: boolean
  readonly valid?: boolean
  readonly held?: boolean
  /** The registry's cover verdict this frame (UI-70). A cue is not told: it is covered when the
   *  surface it circles is. */
  readonly covered?: boolean
  /** Already seen whole: seat the dust in place. Read on the surface's first frame only. */
  readonly arrived?: boolean
  /** The surface whose press brought this one up. Read on the surface's first frame only. */
  readonly originId?: number | null
  /** A cue's pulse period in ms. */
  readonly pulseMs?: number | null
}

export interface DustFrameView {
  readonly width: number
  readonly height: number
}

type Rgb = readonly [number, number, number]

/** The layer's palette. Missing roles fall back to the primary dust. */
export interface DustChromeColors {
  dust?: readonly Rgb[]
  well: Rgb | null
  warning?: Rgb | null
  rim: Rgb
  glint: Rgb
  danger: Rgb | null
  success: Rgb | null
  secondary: Rgb | null
  tertiary: Rgb | null
  neutral: Rgb | null
}

export interface DustPointer {
  readonly x: number
  readonly y: number
}

/** Floats per point instance: x, y, radius, alpha. */
export const DUST_POINT_STRIDE = 4
/** Floats per body instance: rect (4) · radii (4) · colour + alpha (4) · feather and margin (2) ·
 *  lift y, blur and alpha, and one pad (4). Still one quad per surface. */
export const DUST_BODY_STRIDE = 18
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
  /** The registry's cover verdict on the last frame, so reduced motion can see it change. */
  covered: boolean
  /** Covered and fully eased out: the surface holds no points and asks for none. */
  released: boolean
  /** Its points were given back by the cover and not yet taken up again: they return seated. */
  wasReleased: boolean
  hover: number
  focus: number
  /** How held the control is (UI-68); apart from `this.held`, which is the slots it owns. */
  held: number
  /** A text control's cloud, 0 gone … 1 gathered; linear in time, so it reaches 0 and the
   *  control gives its motes back. */
  cloud: number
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
  /** Points draw last, so hide them under the active modal. */
  clip: DustChromeRect | null
  foreground: boolean
  /** The frame the surface started to go on, while it is going. */
  leavingSince: number | null
  /** The hand-off's own progress, 0..1, for the points that came from another surface. */
  hand: number
  handMs: number
  /** Whether any of its points are still on a hand-off flight. */
  handing: boolean
  /** A cue: how far round its rim the points have drifted (in turns), which surface it circled
   *  on the last frame, and where it stood then. */
  orbit: number
  around: number | null | undefined
  stood: DustChromeRect | null
  /** Last palette choice written into the GPU buffer. Null invalidates a surface's tint. */
  tint: DustChromeTone | null
  tinted: number
  /** Snapshot the geometry by value. Only stationary rims populate the slot cache. */
  rimX: number
  rimY: number
  rimWidth: number
  rimHeight: number
  rimRadii: RimRadii
  sampled: boolean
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
  /** Interleaved edge softness and dark seat reach (px). Both travel in the same upload. */
  readonly falloff: Float32Array
  /** RGB by slot. Upload only when roles, ownership or hand-off colours change. */
  readonly tints: Float32Array
  tintVersion = 0
  readonly bodies: Float32Array
  /** Point instances to draw: one past the highest slot in use (slots are not compacted). */
  pointCount = 0
  bodyCount = 0
  /** Slots in use this frame, for a budget readout. */
  slotsInUse = 0

  /** Fraction of a turn on the current surface, reassigned on hand-off. */
  private readonly seatT: Float32Array
  private readonly rimSamples: Float64Array
  /** Where a slot's flight starts from, as the direction out from its seat: the cached rim
   *  normal turned by `farTurn`. NaN until a flight asks for it; a new rim sample clears it. */
  private readonly farDir: Float64Array
  // Static per-slot traits, drawn once.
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

  private readonly assignedAt: Float64Array
  /** Per slot: how it reaches its seat (`FROM_HALO` · `FROM_SURFACE` · `IN_PLACE`). */
  private readonly arrival: Uint8Array
  /** Per slot on a hand-off: where its flight starts, and what the point looked like there. */
  private readonly fromX: Float32Array
  private readonly fromY: Float32Array
  private readonly fromRadius: Float32Array
  private readonly fromAlpha: Float32Array
  private readonly fromTints: Float32Array
  private readonly free: number[]
  private readonly held = new Map<number, number[]>()
  private readonly states = new Map<number, SurfaceState>()
  private readonly bodyColor: [number, number, number] = [0, 0, 0]
  private readonly colors: DustChromeColors = {
    well: null,
    rim: [1, 1, 1],
    glint: [1, 1, 1],
    danger: null,
    success: null,
    secondary: null,
    tertiary: null,
    neutral: null,
  }
  private lastNow: number | null = null
  /** The surfaces a cue stands round this frame, by how far the ring has formed (0..1). */
  private readonly cued = new Map<number, number>()
  /** Where the last cue stood and how far its points had drifted, for the next one to come from. */
  private lastCue: {
    readonly id: number
    readonly rect: DustChromeRect
    readonly orbit: number
    readonly at: number
  } | null = null

  /**
   * Points only: no body quad and no scrim quad. The shared host above a page draws this way,
   * because there the reading face and the dim are the DOM's own (UI-67); a surface behind a
   * scrim surface is still thinned and dimmed exactly as under a viewport host.
   */
  readonly pointsOnly: boolean

  constructor(
    capacity = DUST_CHROME_CEILING,
    seed = 7,
    options: { readonly pointsOnly?: boolean } = {},
  ) {
    this.capacity = capacity
    this.pointsOnly = options.pointsOnly ?? false
    this.points = new Float32Array(capacity * DUST_POINT_STRIDE)
    this.falloff = new Float32Array(capacity * 2)
    this.bodies = new Float32Array(MAX_BODIES * DUST_BODY_STRIDE)
    this.seatT = new Float32Array(capacity)
    this.rimSamples = new Float64Array(capacity * RIM_STRIDE)
    this.farDir = new Float64Array(capacity * FAR_DIR_STRIDE).fill(NaN)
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
    this.tints = new Float32Array(capacity * 3)
    this.fromTints = new Float32Array(capacity * 3)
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
    // One bell-shaped offset, narrow for most motes, with a long tail on a few. Scaled to unit
    // spread over the whole mix, so a band's constant is the standard deviation it settles into.
    const stray = ACCENT_STRAY / ACCENT_BAND
    const unit = 1 / Math.sqrt(1 - STRAY_SHARE + STRAY_SHARE * stray * stray)
    for (let i = 0; i < capacity; i++) {
      this.seatOffset[i] = gaussian() * (random() < STRAY_SHARE ? stray : 1) * unit
      // Many fine motes, some middling, a few bright glints.
      const size = random()
      if (size < 0.82) {
        this.radius[i] = 0.55 + random() * 0.5
        this.alpha[i] = FINE_ALPHA_MIN + random() * FINE_ALPHA_SPAN
        this.glint[i] = 0
      } else if (size < 0.97) {
        this.radius[i] = 1.0 + random() * 0.5
        this.alpha[i] = 0.66 + random() * 0.24
        this.glint[i] = 0
      } else {
        this.radius[i] = 1.3 + random() * 0.6
        this.alpha[i] = GLINT_ALPHA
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

  /** Theme colours, as 0…1 channels in the output encoding. */
  setChromeColors(colors: Partial<DustChromeColors>) {
    Object.assign(this.colors, colors)
    for (const state of this.states.values()) state.tint = null
  }

  /** Surfaces the sim still tracks, open or scattering (for tests and budget readouts). */
  get surfaceCount(): number {
    return this.states.size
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
    const byId = new Map<number, DustFrameSurface>()
    for (const surface of surfaces) byId.set(surface.id, surface)
    this.advance(surfaces, byId, now, dt, reducedMotion)
    this.reconcile(surfaces, byId, now, reducedMotion)
    // Which surfaces have a cue round them, and how far each ring has formed.
    this.cued.clear()
    for (const surface of surfaces) {
      if (surface.kind !== 'cue' || surface.parentId === null || surface.standalone) continue
      const formed = smooth(this.stateOf(surface).gather)
      this.cued.set(surface.parentId, Math.max(this.cued.get(surface.parentId) ?? 0, formed))
    }
    this.composePoints(surfaces, now, reducedMotion, pointer)
    if (this.pointsOnly) this.bodyCount = 0
    else this.composeBodies(surfaces, byId, reducedMotion, view)
    this.rememberCue(surfaces, now)
  }

  /** Keep where the cue is: the one standing if there is one, else the one still going. One that
   *  has not started to show is nowhere yet. */
  private rememberCue(surfaces: readonly DustFrameSurface[], now: number) {
    let cue: DustFrameSurface | null = null
    for (const surface of surfaces) {
      if (surface.kind !== 'cue' || (this.states.get(surface.id)?.gather ?? 0) <= 0.2) continue
      if (!cue || (cue.leaving && !surface.leaving)) cue = surface
    }
    if (!cue) {
      if (this.lastCue && now - this.lastCue.at > CUE_TRAVEL_WINDOW_MS) this.lastCue = null
      return
    }
    this.lastCue = { id: cue.id, rect: cue.rect, orbit: this.stateOf(cue).orbit, at: now }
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
        covered: false,
        released: false,
        wasReleased: false,
        hover: 0,
        focus: 0,
        held: 0,
        cloud: 0,
        settledAt: null,
        pressedAt: null,
        wasPressed: false,
        seed: (surface.id * 0.618) % 1,
        enterMs: dustEnterMs(perimeter),
        leaveMs: dustLeaveMs(perimeter),
        behindModal: false,
        clip: null,
        foreground: false,
        leavingSince: null,
        hand: 0,
        handMs: 0,
        handing: false,
        orbit: 0,
        around: undefined,
        stood: null,
        tint: null,
        tinted: 0,
        rimX: 0,
        rimY: 0,
        rimWidth: 0,
        rimHeight: 0,
        rimRadii: [0, 0, 0, 0],
        sampled: false,
      }
      this.states.set(surface.id, state)
    }
    return state
  }

  /** Move every surface's continuous state by `dt`. */
  private advance(
    surfaces: readonly DustFrameSurface[],
    byId: ReadonlyMap<number, DustFrameSurface>,
    now: number,
    dt: number,
    reducedMotion: boolean,
  ) {
    for (const id of this.states.keys()) if (!byId.has(id)) this.states.delete(id)

    // Keep the foreground dialog clear during a swap. Its predecessor still clips the HUD
    // while fading out if no new dialog took its place.
    let modal: DustFrameSurface | undefined
    for (const surface of surfaces) {
      const state = this.stateOf(surface)
      if (surface.scrim && (!surface.leaving || (state.gather > 0 && (!modal || modal.leaving)))) {
        modal = surface
      }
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
      // What the registry says lies under an open Dialog or Sheet (UI-70) is covered whole, by
      // whatever share. Anything it has not flagged keeps the proportional release below.
      const covered = coveredBy(surface, byId)
      const enter = state.enterMs
      const leave = reducedMotion ? REDUCED_LEAVE_MS : state.leaveMs
      const before = state.gather
      // A cue waits for the surface it circles: its own gather does not start until that
      // surface, and whatever it sits in, is most of the way in.
      const waiting =
        surface.kind === 'cue' && !surface.leaving && this.leastGather(surface, byId) < CUE_FROM
      // …and one that is going holds its seats for a moment first (see `CUE_LINGER_MS`).
      const lingering =
        surface.kind === 'cue' &&
        surface.leaving &&
        !reducedMotion &&
        (state.leavingSince === null || now - state.leavingSince < CUE_LINGER_MS)
      // Under reduced motion every surface is seated on the frame it is first seen, and fades
      // out in place when it goes.
      state.gather =
        reducedMotion && !surface.leaving
          ? 1
          : clamp01(
              before + (surface.leaving ? (lingering ? 0 : -dt / leave) : waiting ? 0 : dt / enter),
            )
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
      if (surface.kind === 'cue') {
        // Pointed at a different surface without going away in between: the same points cross
        // from where they are, rather than turning up on the new rim.
        const moved =
          (state.around !== undefined && state.around !== surface.parentId) ||
          (surface.standalone && state.stood && centreDistance(state.stood, surface.rect) > 32)
        if (moved && state.stood && !surface.leaving && !reducedMotion) {
          this.relaunch(surface, state, state.stood, now, this.untilWhole(surface, byId))
        }
        state.around = surface.parentId
        state.stood = surface.rect
        if (!reducedMotion) {
          state.orbit +=
            (dt / 1000) * (CUE_ORBIT_PX_PER_S / Math.max(1, rimPerimeter(surface.rect)))
        }
      }
      if (state.handing) this.advanceHand(surface, state, now, dt)

      // A press is an edge: the ripple starts on the frame the pointer goes down. A covered
      // surface takes no press.
      const pressed = surface.pressed && !covered
      if (pressed && !state.wasPressed) state.pressedAt = now
      state.wasPressed = pressed

      // Behind a modal: dim and loosen by the modal's own gather, so the two move together; and
      // under it: release the dust by how much of this surface the modal covers.
      state.behindModal = !!modal && !surface.aboveScrim && !isInside(surface, modal.id)
      state.foreground = !!surface.aboveScrim || (!!modal && !state.behindModal)
      const dimTarget = modal && state.behindModal ? this.stateOf(modal).gather : 0
      const coverTarget = covered
        ? 1
        : modal && dimTarget > 0
          ? overlap(surface.rect, modal.rect) * dimTarget
          : 0
      state.clip = modal && dimTarget >= 0.55 ? modal.rect : null
      state.dim += (dimTarget - state.dim) * Math.min(1, response)
      // Under reduced motion the cover is complete on the frame the verdict changes, both ways.
      if (reducedMotion && (covered || state.covered)) state.cover = coverTarget
      else state.cover += (coverTarget - state.cover) * Math.min(1, response)
      state.covered = covered
      // A covered surface answers to no hand: it is inert, whatever the DOM last said.
      const hovered = surface.hovered && !covered
      const focused = surface.focused && !covered
      const hoverTarget = hovered && !surface.disabled ? 1 : 0
      const focusTarget = focused ? 1 : 0
      state.hover += (hoverTarget - state.hover) * Math.min(1, response)
      state.focus += (focusTarget - state.focus) * Math.min(1, response)
      // Held moves nothing, so reduced motion shows it on the frame it is first seen.
      const heldTarget = surface.held && !surface.disabled ? 1 : 0
      state.held = reducedMotion
        ? heldTarget
        : state.held + (heldTarget - state.held) * Math.min(1, response)
      if (surface.kind === 'button-text') {
        // Read straight from the hand, not the eased hover: under reduced motion the cloud is
        // there on the first frame and gone on the frame the hand leaves.
        const lit = !surface.leaving && ((hovered && !surface.disabled) || focused)
        state.cloud = reducedMotion
          ? lit
            ? 1
            : 0
          : clamp01(state.cloud + (lit ? dt / TEXT_CLOUD_IN_MS : -dt / TEXT_CLOUD_OUT_MS))
      }
      // Eased all the way out, the cover is whole: the surface gives every point back to the
      // pool and its readout is exactly 0. It is not scattered, so its gather stays where it was
      // and lifting the cover only eases `cover` back and seats the dust again in place.
      state.released = covered && state.cover >= COVER_RELEASED
      if (state.released) {
        state.cover = 1
        state.cloud = 0
        state.wasReleased = true
      }
    }
  }

  /** The least gather among the surfaces a cue stands round: the one it circles, and each one
   *  that sits in. 1 when there is none on this frame. */
  private leastGather(cue: DustFrameSurface, byId: ReadonlyMap<number, DustFrameSurface>): number {
    let least = 1
    let cursor = cue.parentId === null ? undefined : byId.get(cue.parentId)
    for (let depth = 0; cursor && depth < 16; depth++) {
      least = Math.min(least, this.stateOf(cursor).gather)
      cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId)
    }
    return least
  }

  /** How long, in ms, until the surface a cue circles is whole — it and everything it sits in. */
  private untilWhole(cue: DustFrameSurface, byId: ReadonlyMap<number, DustFrameSurface>): number {
    let longest = 0
    let cursor = cue.parentId === null ? undefined : byId.get(cue.parentId)
    for (let depth = 0; cursor && depth < 16; depth++) {
      const state = this.stateOf(cursor)
      longest = Math.max(longest, (1 - state.gather) * state.enterMs)
      cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId)
    }
    return longest
  }

  /** Move the hand-off along, and end it once every point has landed and the gather is over —
   *  from there the points are ordinary ones, so a later close scatters them like any others. */
  private advanceHand(surface: DustFrameSurface, state: SurfaceState, now: number, dt: number) {
    const span = Math.max(1, state.handMs)
    state.hand = clamp01(state.hand + (surface.leaving ? -dt / (span * HAND_RETURN) : dt / span))
    if (surface.leaving || state.hand < 1 || state.gather < 1) return
    state.handing = false
    state.tint = null
    for (const slot of this.held.get(surface.id) ?? []) {
      if (this.arrival[slot] !== FROM_SURFACE) continue
      this.arrival[slot] = FROM_HALO
      // Long seated, as far as the late-join ramp is concerned.
      this.assignedAt[slot] = now - LATE_JOIN_MS
    }
  }

  private reconcile(
    surfaces: readonly DustFrameSurface[],
    byId: ReadonlyMap<number, DustFrameSurface>,
    now: number,
    reducedMotion: boolean,
  ) {
    for (const [id, slots] of this.held) {
      const state = this.states.get(id)
      // A covered surface that has eased out of sight gives every point back to the pool (UI-70).
      if (!state || state.released || (state.leavingSince !== null && state.gather === 0)) {
        this.give(slots, slots.length)
        if (state) {
          state.handing = false
          state.tint = null
        }
        this.held.delete(id)
      }
    }

    // Let a scatter finish unless it would starve the live controls of their floors.
    let reserved = 0
    const open: DustFrameSurface[] = []
    const requests: DustRequest[] = []
    for (const surface of surfaces) {
      if (surface.leaving) {
        reserved += this.held.get(surface.id)?.length ?? 0
        continue
      }
      const state = this.stateOf(surface)
      // Released by the cover: it asks for nothing until the cover lifts, then comes back seated.
      if (state.released) continue
      open.push(surface)
      requests.push(
        dustRequest(surface.kind, rimPerimeter(cloudBox(surface)), {
          primary: accented(surface),
          dimmed: state.behindModal,
          // The surface that interrupts, and everything inside it, outranks the chrome behind.
          modal: state.foreground,
          held: surface.held === true && !surface.disabled,
          lit: state.cloud > 0,
        }),
      )
    }
    const floors = requests.reduce((sum, request) => sum + request.min, 0)
    if (reserved > 0 && floors + reserved > this.capacity) {
      const share = Math.max(0, this.capacity - floors) / reserved
      reserved = 0
      for (const surface of surfaces) {
        if (!surface.leaving) continue
        const slots = this.held.get(surface.id)
        if (!slots) continue
        this.give(slots, slots.length - Math.floor(slots.length * share))
        reserved += slots.length
      }
    }
    const available = this.capacity - reserved
    const allotted = allotDust(requests, available)
    // Release the surplus before granting any arrivals, even if the incoming modal registered
    // first. Retain small resize deltas only when there is enough room for every request.
    const tight =
      requests.reduce(
        (sum, r, i) => sum + Math.max(r.request, this.held.get(open[i]!.id)?.length ?? 0),
        0,
      ) >= available
    open.forEach((surface, index) => {
      const slots = this.held.get(surface.id)
      if (!slots) return
      const excess = slots.length - allotted[index]!
      // Nothing allotted is nothing held: a text control at rest keeps no stray mote.
      const slack = tight || allotted[index] === 0 ? 0 : Math.max(3, slots.length * 0.08)
      if (excess > slack) this.give(slots, excess)
    })

    // A surface drawn for the first time takes its dust from wherever it is to come from.
    const arrivals: Arrival[] = []
    open.forEach((surface, index) => {
      if (this.held.has(surface.id)) return
      this.held.set(surface.id, [])
      arrivals.push({ surface, state: this.stateOf(surface), desired: allotted[index] ?? 0 })
    })
    if (arrivals.length > 0) this.arrive(arrivals, surfaces, byId, now, reducedMotion)

    open.forEach((surface, index) => {
      const slots = this.held.get(surface.id) ?? []
      const desired = allotted[index] ?? 0
      const current = slots.length
      // Hysteresis: a rim that is being dragged or resized must not churn its points over a
      // few pixels of perimeter; only a real change in allotment moves slots.
      const threshold = current === 0 ? 0 : Math.max(3, current * 0.08)
      if (desired > current + (tight ? 0 : threshold)) {
        this.take(slots, desired - current, now)
      }
    })
    this.slotsInUse = this.capacity - this.free.length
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
    byId: ReadonlyMap<number, DustFrameSurface>,
    now: number,
    reducedMotion: boolean,
  ) {
    const pressed = new Map<number, Arrival[]>()
    const unpaired: Arrival[] = []
    for (const arrival of arrivals) {
      const { surface, state, desired } = arrival
      // Its points went back to the pool under a cover that has since lifted.
      const returning = state.wasReleased
      state.wasReleased = false
      if (surface.kind === 'button-text') {
        // A text control's cloud comes from nowhere and fades in on its own clock.
        this.take(this.held.get(surface.id)!, desired, now)
        continue
      }
      if (state.gather >= 1) {
        // Taken up already whole: seated in place, never gathered again (UI-65). Coming back from
        // under a cover under reduced motion, it is whole on this frame.
        const at = returning && reducedMotion ? now - ADOPT_FADE_MS : now
        this.take(this.held.get(surface.id)!, desired, at, IN_PLACE)
        continue
      }
      if (reducedMotion) continue
      if (surface.kind === 'cue' && this.arriveCue(arrival, surfaces, byId, now)) continue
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
        this.carry(supply, slots, Math.min(desired, share), now)
        this.emit(slots, desired - slots.length, origin.rect, now)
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
        this.carry(supply, slots, desired - slots.length, now)
        from ??= donor.rect
      }
      if (from) this.startHand(state, from, surface.rect)
    }
  }

  /**
   * A cue's dust comes from the cue before it. While that one is still going, its own points are
   * carried over — each keeps its place round the rim, so a cue that only re-fits the same control
   * barely moves and one that goes to another control crosses to it side for side — and anything
   * still missing is emitted where it stood. If it has only just gone, all of it is emitted
   * there. Returns `false` when there was no cue to come from: this one then arrives like any
   * other surface.
   */
  private arriveCue(
    { surface, state, desired }: Arrival,
    surfaces: readonly DustFrameSurface[],
    byId: ReadonlyMap<number, DustFrameSurface>,
    now: number,
  ): boolean {
    const slots = this.held.get(surface.id)!
    const going = surfaces
      .filter(
        (other) =>
          other.kind === 'cue' &&
          other.leaving &&
          other.id !== surface.id &&
          (this.held.get(other.id)?.length ?? 0) > 0,
      )
      .sort((a, b) => centreDistance(a.rect, surface.rect) - centreDistance(b.rect, surface.rect))
    let from: DustChromeRect | null = null
    for (const donor of going) {
      if (slots.length >= desired) break
      this.carry(this.held.get(donor.id)!, slots, desired - slots.length, now)
      if (!from) {
        from = donor.rect
        state.orbit = this.stateOf(donor).orbit
      }
    }
    const last = this.lastCue
    if (!from && last && last.id !== surface.id && now - last.at <= CUE_TRAVEL_WINDOW_MS) {
      from = last.rect
      state.orbit = last.orbit
    }
    if (!from) return false
    this.emit(slots, desired - slots.length, from, now, state.orbit)
    this.startHand(state, from, surface.rect, this.untilWhole(surface, byId))
    return true
  }

  /** Send a surface's own points off again from wherever each is this instant. */
  private relaunch(
    surface: DustFrameSurface,
    state: SurfaceState,
    from: DustChromeRect,
    now: number,
    untilWhole: number,
  ) {
    for (const slot of this.held.get(surface.id) ?? []) {
      const base = slot * DUST_POINT_STRIDE
      this.arrival[slot] = FROM_SURFACE
      this.assignedAt[slot] = now
      this.fromX[slot] = this.points[base]!
      this.fromY[slot] = this.points[base + 1]!
      this.fromRadius[slot] = this.points[base + 2]!
      this.fromAlpha[slot] = this.points[base + 3]!
      this.saveTint(slot)
    }
    this.startHand(state, from, surface.rect, untilWhole)
  }

  /** `untilWhole` is for a cue: how long the control it is going to still needs to appear. */
  private startHand(state: SurfaceState, from: DustChromeRect, to: DustChromeRect, untilWhole = 0) {
    state.hand = 0
    state.handing = true
    state.handMs = Math.max(
      state.enterMs,
      Math.min(HAND_MAX_MS, HAND_BASE_MS + HAND_MS_PER_PX * centreDistance(from, to)),
      Math.min(CUE_HAND_MAX_MS, CUE_LANDS_AFTER * untilWhole),
    )
  }

  /** Even an unchanged rim needs a new sample when a slot takes a different seat. */
  private assignSeat(slot: number, index: number) {
    this.seatT[slot] = (index * SEAT_STEP) % 1
    this.rimSamples[slot * RIM_STRIDE] = NaN
  }

  /** Move points from a surface that is going to one that is arriving. A point keeps its size,
   *  its colour and where it is; only its owner and its destination change. */
  private carry(from: number[], into: number[], count: number, at: number) {
    const start = Math.max(0, from.length - count)
    // Preserve order when transferring an entire surface, especially a cue re-fitting its target.
    for (let i = start; i < from.length; i++) {
      const slot = from[i]!
      const base = slot * DUST_POINT_STRIDE
      this.assignSeat(slot, into.length)
      this.assignedAt[slot] = at
      this.arrival[slot] = FROM_SURFACE
      this.fromX[slot] = this.points[base]!
      this.fromY[slot] = this.points[base + 1]!
      this.fromRadius[slot] = this.points[base + 2]!
      this.fromAlpha[slot] = this.points[base + 3]!
      this.saveTint(slot)
      into.push(slot)
    }
    from.length = start
  }

  /** Fresh points that start on another surface's rim, unseen, and fly from there. `turn` is how
   *  far round that rim its own points had drifted (a cue's orbit). */
  private emit(into: number[], count: number, rim: DustChromeRect, at: number, turn = 0) {
    const sample: RimSample = { x: 0, y: 0, nx: 0, ny: 0 }
    const radii = clampedRadii(rim)
    const perimeter = perimeterOf(rim, radii)
    for (let n = 0; n < count; n++) {
      const slot = this.free.pop()
      if (slot === undefined) return
      this.assignSeat(slot, into.length)
      sampleRim(rim, radii, perimeter, this.seatT[slot]! + turn, sample)
      const offset = this.seatOffset[slot]!
      this.assignedAt[slot] = at
      this.arrival[slot] = FROM_SURFACE
      this.fromX[slot] = sample.x + sample.nx * offset
      this.fromY[slot] = sample.y + sample.ny * offset
      this.fromRadius[slot] = this.radius[slot]!
      this.fromAlpha[slot] = 0
      into.push(slot)
    }
  }

  private take(into: number[], count: number, at: number, arrival = FROM_HALO) {
    for (let n = 0; n < count; n++) {
      const slot = this.free.pop()
      if (slot === undefined) return
      this.assignSeat(slot, into.length)
      this.assignedAt[slot] = at
      this.arrival[slot] = arrival
      into.push(slot)
    }
  }

  private give(from: number[], count: number) {
    for (let n = 0; n < count; n++) {
      const slot = from.pop()
      if (slot === undefined) return
      this.points.fill(0, slot * DUST_POINT_STRIDE, slot * DUST_POINT_STRIDE + DUST_POINT_STRIDE)
      this.free.push(slot)
    }
  }

  private saveTint(slot: number) {
    const i = slot * 3
    this.fromTints[i] = this.tints[i]!
    this.fromTints[i + 1] = this.tints[i + 1]!
    this.fromTints[i + 2] = this.tints[i + 2]!
  }

  /** Tint belongs to the owner of a slot. A hand-off blends from the donor's actual colour.
   *  Hover, brightness and twinkle affect alpha, leaving this buffer untouched at rest. */
  private tintPoints(surface: DustFrameSurface, state: SurfaceState, slots: readonly number[]) {
    const tone = surface.invalid
      ? 'danger'
      : surface.valid
        ? 'success'
        : (surface.tone ?? 'primary')
    if (tone === state.tint && slots.length === state.tinted && !state.handing) return
    const { colors, tints, fromTints } = this
    const role = tone === 'primary' ? null : colors[tone]
    const dust = colors.dust
    const travel = smooth(state.hand)
    for (const slot of slots) {
      const index = this.tintIndex[slot]!
      const colour = role ?? (dust?.length ? dust[index % dust.length]! : colors.rim)
      const lift = this.glint[slot] ? 1 : role ? 0.12 + index * 0.08 : 0
      const carried = this.arrival[slot] === FROM_SURFACE && this.fromAlpha[slot]! > 0
      for (let c = 0; c < 3; c++) {
        const i = slot * 3 + c
        const target = colour[c]! + (colors.glint[c]! - colour[c]!) * lift
        tints[i] = carried ? fromTints[i]! + (target - fromTints[i]!) * travel : target
      }
    }
    state.tint = tone
    state.tinted = slots.length
    this.tintVersion++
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
      if (!slots.length) {
        state.tint = null
        continue
      }
      this.tintPoints(surface, state, slots)
      if (surface.kind === 'button-text') {
        highest = Math.max(
          highest,
          this.composeCloud(surface, state, slots, now, reducedMotion, pointer),
        )
        continue
      }
      const { rect } = surface
      const g = state.gather
      const accent = accented(surface)
      const cued = this.cued.get(surface.id) ?? 0
      const brightness = Number.isFinite(surface.brightness)
        ? Math.min(2, Math.max(0, surface.brightness!))
        : 1
      // The whole band breathes slowly; hover and focus tighten it; a modal in front loosens it.
      // A normal seam stays a near-line: only an accent's band breathes.
      const breathe =
        reducedMotion || !accent ? 0 : 0.07 * Math.sin(seconds * 2.8 + state.seed * 6.28)
      // A cue swaps the breathing for its own pulse, in a wider, brighter band of larger points
      // that drift round the rim. Under reduced motion it holds still at its resting strength.
      const isCue = surface.kind === 'cue'
      const pulse =
        isCue && !reducedMotion
          ? Math.sin((now / Math.max(1, surface.pulseMs ?? CUE_PULSE_MS)) * Math.PI * 2)
          : 0
      const turn = isCue ? state.orbit : 0
      const seam = NORMAL_BAND * NORMAL_SEAT
      const width = accent ? ACCENT_BAND - (ACCENT_BAND - seam) * cued : seam
      const bandScale =
        width *
        (isCue ? CUE_BAND * (1 + CUE_PULSE_BAND * pulse) : 1 + breathe) *
        (1 - 0.25 * state.hover) *
        (1 - 0.3 * state.focus) *
        (1 + state.dim)
      const isControl =
        surface.kind === 'button-contained' ||
        surface.kind === 'button-outlined' ||
        surface.kind === 'field'
      // Strays are welcome on the sky side. Keep even an accent clear of the text.
      const inward = isCue ? CUE_INWARD_LIMIT : isControl ? -3 : -6
      const outward = isCue ? 14 : isControl ? 10 : 16
      const sizeScale = (isCue ? CUE_RADIUS : 1) * (1 + 0.18 * state.focus + 0.5 * state.dim)
      const alphaScale =
        brightness *
        (isCue ? CUE_ALPHA * (1 + CUE_PULSE_ALPHA * pulse) : accent ? 1.16 : 1) *
        (1 + 0.3 * state.hover) *
        (1 + 0.24 * state.focus) *
        (1 + HELD_GLOW * state.held) *
        (1 - 0.85 * state.dim) *
        (1 - state.cover) *
        (surface.disabled ? 0.4 : 1)
      const glintPulse =
        reducedMotion || !accent ? 1 : 0.84 + 0.16 * Math.sin(seconds * 1.73 + state.seed * 6.28)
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

      const push =
        (ripple >= 0 ? 6 * Math.sin(Math.PI * ripple) * (1 - ripple) : 0) +
        (burst >= 0 ? 10 * Math.sin(Math.PI * burst) : 0)
      // One local flow shared by nearby points, plus a little independent motion. Keep the
      // fine edge intact under the pointer and allow a broader current around an accent.
      const looseness = accent ? 1 - cued : 0
      const drift = 0.14 + 0.76 * looseness
      const softAtRest = 0.56 + 0.2 * looseness + 1.2 * state.dim
      const clip = state.clip

      // A cue's orbit moves its samples even on a stationary box. During scroll and
      // resize wait for two equal boxes before spending the writes to fill the cache.
      const [tl, tr, br, bl] = state.rimRadii
      const radii = clampedRadii(rect, state.rimRadii)
      const perimeter = perimeterOf(rect, radii)
      const stable =
        !isCue &&
        state.rimX === rect.x &&
        state.rimY === rect.y &&
        state.rimWidth === rect.width &&
        state.rimHeight === rect.height &&
        tl === radii[0] &&
        tr === radii[1] &&
        br === radii[2] &&
        bl === radii[3]
      const reuse = stable && state.sampled
      state.rimX = rect.x
      state.rimY = rect.y
      state.rimWidth = rect.width
      state.rimHeight = rect.height
      state.sampled = stable
      const cache = this.rimSamples
      const farDir = this.farDir

      for (const slot of slots) {
        if (slot > highest) highest = slot
        const rim = slot * RIM_STRIDE
        let rimX: number
        let rimY: number
        let nx: number
        let ny: number
        if (reuse && !Number.isNaN(cache[rim])) {
          rimX = cache[rim]!
          rimY = cache[rim + 1]!
          nx = cache[rim + 2]!
          ny = cache[rim + 3]!
        } else {
          sampleRim(rect, radii, perimeter, this.seatT[slot]! + turn, sample)
          rimX = sample.x
          rimY = sample.y
          nx = sample.nx
          ny = sample.ny
          if (stable) {
            cache[rim] = rimX
            cache[rim + 1] = rimY
            cache[rim + 2] = nx
            cache[rim + 3] = ny
            // A new seat or a moved rim has a new normal: the direction kept for the old one goes.
            farDir[slot * FAR_DIR_STRIDE] = NaN
          }
        }
        const banded = this.seatOffset[slot]! * bandScale
        // Fold the tails back outwards so they never pile up in a second line at the limit.
        // Both limits reflect, and a tail past twice the band is held at the reflection.
        const folded = banded < inward ? 2 * inward - banded : banded
        const offset = folded > outward ? Math.max(inward, 2 * outward - folded) : folded
        let seatX = rimX + nx * offset
        let seatY = rimY + ny * offset
        let radius = this.radius[slot]! * sizeScale
        let alpha = this.alpha[slot]! * alphaScale
        let soft = softAtRest
        let x: number
        let y: number
        // The band's depth, from where the point sits across the rim. Glints keep their class.
        const depth = this.glint[slot] ? 0 : bandDepth(offset)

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
          // Seated at once, so the depth is whole from the first frame; nothing here moves.
          if (depth !== 0) {
            const gain = depth > 0 ? BAND_DEPTH.outside : BAND_DEPTH.inside
            radius *= 1 + gain.radius * depth
            soft *= 1 + gain.soft * depth
            alpha *= 1 - gain.alpha * depth
          }
        } else {
          // This point's own progress, staggered per point. An ordinary point rides the
          // surface's gather, capped by its own arrival if it joined a surface that was already
          // seated; a point handed over from another surface rides the hand-off's clock.
          let raw = 1
          if (arrival === FROM_SURFACE || g < 1 || now - this.assignedAt[slot]! < LATE_JOIN_MS) {
            const staggered = this.stagger[slot]! * STAGGER
            const progress = arrival === FROM_SURFACE ? state.hand : g
            raw = clamp01((progress - staggered) / (1 - STAGGER))
            if (arrival === FROM_HALO) {
              raw = Math.min(raw, clamp01((now - this.assignedAt[slot]!) / LATE_JOIN_MS))
            }
          }

          // The depth arrives as the point seats: a scattered or gathering point keeps the look
          // of its flight, and only a seated one wears where it sits across the rim.
          if (depth !== 0 && raw > 0) {
            const k = depth * smooth(raw)
            const gain = k > 0 ? BAND_DEPTH.outside : BAND_DEPTH.inside
            radius *= 1 + gain.radius * k
            soft *= 1 + gain.soft * k
            alpha *= 1 - gain.alpha * k
          }

          // Settled extras fade in over the last stretch, so nothing kicks in abruptly.
          const settled = raw === 1 ? 1 : smooth(clamp01((raw - 0.82) / 0.18))
          if (settled > 0) {
            const phase = this.phase[slot]!
            const wave = Math.sin(rimX * 0.018 + rimY * 0.013 + seconds * 0.72 + phase)
            const along = wave * drift
            const shimmer = Math.sin(seconds * this.rate[slot]! * 6.28 + phase)
            // Only a loose band shimmers across the rim; a normal seam keeps to its line.
            const across = shimmer * drift * 0.7 * looseness + push
            seatX += (nx * across - ny * along) * settled
            seatY += (ny * across + nx * along) * settled
            // The fine edge keeps most of its light. Accent glints breathe together.
            let twinkle = (1 + TWINKLE_FLOOR) / 2 + ((1 - TWINKLE_FLOOR) / 2) * shimmer
            if (this.glint[slot]) twinkle *= glintPulse
            alpha *= 1 - settled + settled * twinkle
          }

          if (raw === 1) {
            // The steady state avoids every flight calculation, including atan2 and trig.
            x = seatX
            y = seatY
          } else if (arrival === FROM_SURFACE) {
            // The hand-off flight: from where the point was on the other surface, across to its
            // seat on this one. It leaves and lands gently, and bends on the way — more over a
            // long crossing than a short hop — so a stream fans out instead of running as a line.
            const fromX = this.fromX[slot]!
            const fromY = this.fromY[slot]!
            const dx = seatX - fromX
            const dy = seatY - fromY
            const span = Math.hypot(dx, dy)
            const travel = easeInOut(raw)
            const swell = Math.sin(Math.PI * raw) * (isCue ? Math.min(1, span / CUE_SWELL_SPAN) : 1)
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
            // Its direction depends only on the seat's normal and the slot's own turn, so a
            // stationary rim works it out once per seat and every later frame reads it back.
            const dir = slot * FAR_DIR_STRIDE
            let fx = stable ? farDir[dir]! : NaN
            let fy: number
            if (Number.isNaN(fx)) {
              const turn = Math.atan2(ny, nx) + this.farTurn[slot]!
              fx = Math.cos(turn)
              fy = Math.sin(turn)
              if (stable) {
                farDir[dir] = fx
                farDir[dir + 1] = fy
              }
            } else {
              fy = farDir[dir + 1]!
            }
            const far = this.farDist[slot]! * (1 - eased)
            const bend = Math.sin(Math.PI * raw) * this.curl[slot]!
            x = seatX + fx * far - fy * bend
            y = seatY + fy * far + fx * bend
            // Scattered points are large and soft; they tighten into focus as they arrive.
            radius *= 1 + 2.5 * (1 - arrive)
            soft += 2.6 * (1 - arrive)
            alpha *= 0.08 + 0.92 * arrive
            // A cue held back by the surface it circles is not on screen at all, not even as the
            // faint halo a gather starts from.
            if (isCue && g <= 0) alpha = 0
          }

          // The pointer: dust near the cursor parts around it and brightens.
          if (pointer && settled > 0) {
            const dx = x - pointer.x
            const dy = y - pointer.y
            const d2 = dx * dx + dy * dy
            if (d2 < POINTER_RADIUS * POINTER_RADIUS && d2 > 0.000001) {
              const dist = Math.sqrt(d2)
              const k = (1 - dist / POINTER_RADIUS) ** 2 * settled
              const shift = ((0.52 + 2.1 * looseness) * k) / dist
              const normal = dx * nx + dy * ny
              // Let the cursor part the dust, but never push it through the label or cue gap.
              const correction = Math.max(
                0,
                inward - (x - rimX) * nx - (y - rimY) * ny - normal * shift,
              )
              x += dx * shift + nx * correction
              y += dy * shift + ny * correction
              alpha *= 1 + 0.55 * k
              radius *= 1 + 0.15 * k
            }
          }
        }

        // Quads for the points all draw after the bodies. Even a partly occluded HUD
        // control must leave the modal's reading area empty, including during its scatter.
        if (
          clip &&
          x >= clip.x &&
          x <= clip.x + clip.width &&
          y >= clip.y &&
          y <= clip.y + clip.height
        )
          alpha = 0
        const base = slot * DUST_POINT_STRIDE
        this.points[base] = x
        this.points[base + 1] = y
        this.points[base + 2] = radius
        // Cross-fade the actual edge to the guide. Retain the face, label and DOM focus ring.
        this.points[base + 3] = brightness === 0 ? 0 : Math.min(1, alpha) * (1 - cued)
        this.falloff[slot * 2] = soft
        this.falloff[slot * 2 + 1] = DUST_SEAT.reach
      }
    }
    this.pointCount = highest + 1
  }

  /**
   * A text control's cloud (UI-65): each mote is seated a few px out from the label's box, at an
   * outward offset and a nudge along the rim of its own, and wanders on its own clock. It comes in
   * from farther out as the cloud gathers and drifts back out as it goes. The pointer parts it,
   * and no mote ever comes nearer the box than `TEXT_CLOUD_GAP`: the box is convex, so a point
   * that far past the tangent at its seat is outside it. Under reduced motion it holds still and
   * does not part. Returns the highest slot written.
   */
  private composeCloud(
    surface: DustFrameSurface,
    state: SurfaceState,
    slots: readonly number[],
    now: number,
    reducedMotion: boolean,
    pointer: DustPointer | null,
  ): number {
    const sample: RimSample = { x: 0, y: 0, nx: 0, ny: 0 }
    const seconds = now / 1000
    // Button measures its hit area. Bring the seats into the padding so the motes reach the
    // label. Round icon buttons have equal padding on both axes. Keep their circle concentric.
    const hit = cloudBox(surface)
    const insetY = Math.min(7, hit.height * 0.19, hit.width * 0.19)
    const insetX = Math.min(9, insetY + Math.max(0, hit.width - hit.height) * 0.1)
    const rect = {
      radii: hit.radii,
      x: hit.x + insetX,
      y: hit.y + insetY,
      width: hit.width - insetX * 2,
      height: hit.height - insetY * 2,
    }
    const radii = clampedRadii(rect)
    const perimeter = Math.max(1, perimeterOf(rect, radii))
    const brightness = Number.isFinite(surface.brightness)
      ? Math.min(2, Math.max(0, surface.brightness!))
      : 1
    const cued = this.cued.get(surface.id) ?? 0
    const alphaScale =
      brightness *
      (1 - 0.85 * state.dim) *
      (1 - state.cover) *
      (surface.disabled ? 0.4 : 1) *
      (1 - cued)
    const clip = state.clip
    // The whole cloud brightens and dims together; each mote still arrives on its own stagger.
    const share = cloudShare(state.cloud)
    let highest = -1
    for (const slot of slots) {
      if (slot > highest) highest = slot
      const raw = reducedMotion
        ? state.cloud
        : clamp01((state.cloud - this.stagger[slot]! * STAGGER) / (1 - STAGGER))
      const present = smooth(raw)
      sampleRim(rect, radii, perimeter, this.seatT[slot]!, sample)
      const { nx, ny } = sample
      const spread = Math.abs(this.seatOffset[slot]!) * TEXT_CLOUD_SPREAD
      const room = TEXT_CLOUD_REACH - TEXT_CLOUD_GAP
      // Fold the long tail back inside the reach rather than piling it on the limit.
      const seated = TEXT_CLOUD_GAP + (spread > room ? Math.max(0, 2 * room - spread) : spread)
      let across = seated + TEXT_CLOUD_DRIFT * (1 - present)
      let along = this.farTurn[slot]! * TEXT_CLOUD_JITTER
      if (!reducedMotion) {
        const phase = this.phase[slot]!
        const rate = this.rate[slot]!
        along += TEXT_CLOUD_WANDER * Math.sin(seconds * rate * 1.6 + phase)
        across += TEXT_CLOUD_WANDER * 0.6 * Math.sin(seconds * rate * 1.2 + phase * 1.7)
      }
      across = Math.max(TEXT_CLOUD_GAP, across)
      let x = sample.x + nx * across - ny * along
      let y = sample.y + ny * across + nx * along
      let alpha = this.alpha[slot]! * alphaScale * present * share
      let radius = this.radius[slot]!
      let soft = 0.52 + 1.6 * (1 - present)
      if (!this.glint[slot]) {
        radius *= 0.82
        alpha *= 0.73 + 0.27 * this.stagger[slot]!
        const k = TEXT_CLOUD_DEPTH * bandDepth(seated)
        radius *= 1 + BAND_DEPTH.outside.radius * k
        soft *= 1 + BAND_DEPTH.outside.soft * k
        alpha *= 1 - BAND_DEPTH.outside.alpha * k
      }
      if (!reducedMotion && pointer) {
        const dx = x - pointer.x
        const dy = y - pointer.y
        const d2 = dx * dx + dy * dy
        if (d2 < POINTER_RADIUS * POINTER_RADIUS && d2 > 0.000001) {
          const dist = Math.sqrt(d2)
          const k = (1 - dist / POINTER_RADIUS) ** 2 * present
          const shift = (TEXT_CLOUD_PART * k) / dist
          // Parted, but never pushed past the gap toward the glyphs.
          const out = (x - sample.x) * nx + (y - sample.y) * ny + (dx * nx + dy * ny) * shift
          const correction = Math.max(0, TEXT_CLOUD_GAP - out)
          x += dx * shift + nx * correction
          y += dy * shift + ny * correction
          alpha *= 1 + 0.55 * k
          radius *= 1 + 0.15 * k
        }
      }
      if (
        clip &&
        x >= clip.x &&
        x <= clip.x + clip.width &&
        y >= clip.y &&
        y <= clip.y + clip.height
      )
        alpha = 0
      const base = slot * DUST_POINT_STRIDE
      this.points[base] = x
      this.points[base + 1] = y
      this.points[base + 2] = radius
      this.points[base + 3] = brightness === 0 ? 0 : Math.min(1, alpha)
      this.falloff[slot * 2] = soft
      // The seat grows with the cloud as the core does: the shader draws it at the core's alpha
      // (up to `SEAT_PRESENCE`), so a half-gathered cloud also wears the thinner ring.
      this.falloff[slot * 2 + 1] = TEXT_SEAT_REACH * share
    }
    return highest
  }

  private composeBodies(
    surfaces: readonly DustFrameSurface[],
    byId: ReadonlyMap<number, DustFrameSurface>,
    reducedMotion: boolean,
    view: DustFrameView,
  ) {
    let count = 0
    const depth = this.bodyColor
    const { colors } = this
    const write = (
      rect: DustChromeRect,
      tint: Rgb,
      alpha: number,
      feather: number,
      radii: readonly [number, number, number, number],
      margin = 0,
      lift: DustLift | null = null,
      liftAlpha = 0,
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
      out[base + 8] = tint[0]
      out[base + 9] = tint[1]
      out[base + 10] = tint[2]
      out[base + 11] = alpha
      out[base + 12] = feather
      out[base + 13] = margin
      out[base + 14] = lift ? lift.y : 0
      out[base + 15] = lift ? lift.blur : 0
      out[base + 16] = lift ? liftAlpha : 0
      out[base + 17] = 0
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
      write(whole, depth, SCRIM_ALPHA * smooth(state.gather), 1, whole.radii)
    }
    // A surface is drawn after the one it sits in: a field's well goes ON its panel's body,
    // whichever of the two registered first (a child mounts, and registers, before its parent).
    const nesting = (surface: DustFrameSurface) => {
      let levels = 0
      let cursor = surface.parentId === null ? undefined : byId.get(surface.parentId)
      while (cursor && levels < 16) {
        levels++
        cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId)
      }
      return levels
    }
    // Portal content such as a tooltip over a field needs its backing above that field too.
    const outermostFirst = [...surfaces].sort(
      (a, b) =>
        Number(!!a.aboveScrim) - Number(!!b.aboveScrim) ||
        Number(this.stateOf(a).foreground) - Number(this.stateOf(b).foreground) ||
        nesting(a) - nesting(b),
    )
    for (const surface of outermostFirst) {
      const state = this.stateOf(surface)
      const look = BODY[surface.kind]
      const fade = (1 - 0.85 * state.dim) * (1 - state.cover) * bodyProgress(state)
      const step = dustLiftOf(surface.kind, surface.scrim)
      const lift = step ? DUST_LIFT[step] : null
      write(
        surface.rect,
        surface.kind === 'field' ? (colors.well ?? depth) : depth,
        look.alpha * fade,
        look.feather * (1 + 0.6 * state.dim),
        clampedRadii(surface.rect),
        look.margin,
        lift,
        lift ? lift.alpha * fade : 0,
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
 * How far a cue may stand off the surface it circles, per side, for the two to be taken as a pair.
 * The surface has to sit INSIDE the cue's box with a little room on every side and not much on any:
 * that takes the one control a ring was drawn round, and leaves out both the panel the ring is in
 * and a control that is only one of several inside it. The room allowed is wider than a ring's own
 * stand-off because the box is measured once and the control may have changed since — a label that
 * re-set in its web font leaves one side a dozen pixels out.
 */
const CUE_STANDOFF_MIN = 2
const CUE_STANDOFF_MAX = 24
/** How long a cue with nothing to circle on this canvas is left unanswered before it is declined:
 *  the surface it is for may register a frame after it does. */
const CUE_PAIR_GRACE_MS = 200

/** Which surface a cue circles, and how far off it stands — taken when the cue's own box was last
 *  matched. The stand-off is one number: the middle of the four sides', so a box that has gone
 *  stale on a side or two still gives the distance the ring was drawn at. */
interface CuePairing {
  readonly targetId: number
  readonly standoff: number
  /** The cue's own box at the time, so a later re-measure is matched afresh. */
  readonly own: string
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
 * - A cue normally follows the surface it circles. Its own box says which one (the
 *   surface sitting just inside it); from then on it is that surface's box, grown by the
 *   stand-off, that the cue is drawn round — so it follows the surface as it moves or resizes
 *   without anything being measured again, and is right even where its own box has gone stale —
 *   and the surface is its parent: it is inside whatever modal the surface is in, and goes when
 *   the surface goes. A viewport also draws explicitly accented cues around text-only anchors,
 *   using the live box and, where applicable, their containing panel as parent.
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
  private readonly pairings = new Map<number, CuePairing>()
  /** Since when each cue has had nothing to circle. */
  private readonly unpaired = new Map<number, number>()
  /** A stale cue whose target just went away cannot reappear as a standalone highlight. */
  private readonly retired = new Map<number, string>()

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

    let cues: DustChromeSurface[] | null = null
    for (const surface of surfaces) {
      // A cue is placed once everything it could circle has been.
      if (surface.kind === 'cue') {
        ;(cues ??= []).push(surface)
        continue
      }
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
        labelWidth: measured ? measured.labelWidth : was?.labelWidth,
        hovered: measured?.hovered ?? false,
        pressed: measured?.pressed ?? false,
        focused: measured?.focused ?? false,
        disabled: measured?.disabled ?? false,
        invalid: measured?.invalid ?? false,
        valid: measured?.valid ?? false,
        held: measured?.held ?? false,
        covered: measured?.covered ?? false,
        arrived: surface.arrived,
        originId: surface.originId,
        tone: surface.tone ?? null,
        emphasis: surface.emphasis,
        brightness: surface.brightness,
        aboveScrim: surface.aboveScrim,
      }
      last.set(surface.id, item)
      list.push(item)
      drawn.add(surface.id)
    }
    const live = list.length
    if (cues) this.placeCues(cues, canvas, coversViewport, now, claim)
    else {
      this.unpaired.clear()
      this.retired.clear()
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
      list.push(ghost.surface.kind === 'cue' ? this.followed(ghost.surface, live) : ghost.surface)
    }
    // A pairing lasts as long as its cue is drawn, the scatter of its ghost included.
    for (const id of this.pairings.keys()) if (!last.has(id)) this.pairings.delete(id)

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

  /** Put each cue round the surface it circles, or decline it. Runs after the other surfaces of
   *  the frame are in `list`, and before the ghosts are. */
  private placeCues(
    cues: readonly DustChromeSurface[],
    canvas: DustCanvasBox,
    coversViewport: boolean,
    now: number,
    claim: (id: number, drawn: boolean) => void,
  ) {
    const { list, drawn, last, ghosts, pairings, unpaired } = this
    const candidates = list.length
    const present = new Set<number>()
    for (const surface of cues) {
      present.add(surface.id)
      const measured = surface.measure()
      if (!measured) continue
      const own = measured.rect
      const key = `${own.x},${own.y},${own.width},${own.height}`
      const left = own.x - canvas.left
      const top = own.y - canvas.top

      // The pairing holds for as long as the cue's own box does; a new box is matched afresh.
      let pairing = pairings.get(surface.id)
      const sameBox = pairing?.own === key
      let target: DustFrameSurface | undefined
      if (pairing && pairing.own === key) {
        const { targetId } = pairing
        for (let index = 0; index < candidates && !target; index++) {
          if (list[index]!.id === targetId && !list[index]!.leaving) target = list[index]
        }
      }
      if (!target) {
        pairing = undefined
        let evenness = Infinity
        for (let index = 0; index < candidates; index++) {
          const candidate = list[index]!
          if (candidate.leaving) continue
          const { rect } = candidate
          const l = rect.x - left
          const t = rect.y - top
          const r = left + own.width - (rect.x + rect.width)
          const b = top + own.height - (rect.y + rect.height)
          const least = Math.min(l, t, r, b)
          const most = Math.max(l, t, r, b)
          if (least < CUE_STANDOFF_MIN || most > CUE_STANDOFF_MAX) continue
          // Of several that fit, the one the box fits most evenly.
          if (most - least >= evenness) continue
          evenness = most - least
          target = candidate
          const sides = [l, t, r, b].sort((x, y) => x - y)
          pairing = {
            targetId: candidate.id,
            standoff: (sides[1]! + sides[2]!) / 2,
            own: key,
          }
        }
        if (pairing) pairings.set(surface.id, pairing)
        else pairings.delete(surface.id)
      }

      // A guide can also point at bare text, which registers no dust surface of its own.
      // Its live box is then authoritative, but only for a viewport drawing the whole guide.
      let standalone = false
      if (
        !target &&
        coversViewport &&
        surface.emphasis === 'accent' &&
        left + own.width > 0 &&
        top + own.height > 0 &&
        left < canvas.width &&
        top < canvas.height
      ) {
        const previous = last.get(surface.id)
        const stale =
          previous &&
          (!previous.standalone || (previous.parentId !== null && !drawn.has(previous.parentId))) &&
          (sameBox || (previous.rect.x === left && previous.rect.y === top))
        if (stale) this.retired.set(surface.id, key)
        if (this.retired.get(surface.id) === key || surface.leaving) continue
        standalone = true
        for (let i = 0; i < candidates; i++) {
          const candidate = list[i]!
          if (candidate.kind !== 'panel' && candidate.kind !== 'popover') continue
          const r = candidate.rect
          if (
            left < r.x ||
            top < r.y ||
            left + own.width > r.x + r.width ||
            top + own.height > r.y + r.height
          )
            continue
          if (!target || r.width * r.height < target.rect.width * target.rect.height)
            target = candidate
        }
        if (target?.leaving) {
          this.retired.set(surface.id, key)
          continue
        }
      }

      if (!standalone && (!target || !pairing)) {
        // Nothing here to circle. One that was being drawn scatters from where it was (it falls
        // through to the ghosts below, still claimed); one that never was is declined after a
        // moment, and the ring its CSS form draws is the highlight.
        if (last.has(surface.id)) continue
        const since = unpaired.get(surface.id) ?? now
        unpaired.set(surface.id, since)
        if (now - since >= CUE_PAIR_GRACE_MS) claim(surface.id, false)
        continue
      }
      unpaired.delete(surface.id)
      this.retired.delete(surface.id)
      claim(surface.id, true)
      ghosts.delete(surface.id)
      const item: DustFrameSurface = {
        id: surface.id,
        kind: 'cue',
        scrim: false,
        primary: false,
        parentId: target?.id ?? null,
        standalone,
        leaving: surface.leaving,
        rect:
          pairing && target
            ? around(target.rect, pairing.standoff, own.radii)
            : { ...own, x: left, y: top },
        hovered: false,
        pressed: false,
        focused: false,
        disabled: false,
        arrived: surface.arrived,
        originId: surface.originId,
        pulseMs: surface.pulseMs ?? null,
        tone: surface.tone ?? null,
        emphasis: 'accent',
        brightness: surface.brightness,
        aboveScrim: standalone || surface.aboveScrim,
      }
      last.set(surface.id, item)
      list.push(item)
      drawn.add(surface.id)
    }
    for (const id of unpaired.keys()) if (!present.has(id)) unpaired.delete(id)
    for (const id of this.retired.keys()) if (!present.has(id)) this.retired.delete(id)
  }

  /**
   * A cue the DOM has dropped, for as long as it is still on screen: it goes on standing round
   * the surface it circled while that surface is there, rather than where that surface was. The
   * commit that drops a cue is often the one that moves its control (a step that ends re-lays the
   * dialog out), and the next cue takes this one's dust from wherever it is.
   */
  private followed(ghost: DustFrameSurface, live: number): DustFrameSurface {
    const pairing = this.pairings.get(ghost.id)
    if (!pairing) return ghost
    const { list } = this
    for (let index = 0; index < live; index++) {
      const target = list[index]!
      if (target.id !== pairing.targetId) continue
      if (target.leaving) return ghost
      return { ...ghost, rect: around(target.rect, pairing.standoff, ghost.rect.radii) }
    }
    return ghost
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
    for (const id of this.pairings.keys()) if (!present.has(id)) this.pairings.delete(id)
    this.ghosts.clear()
    this.unpaired.clear()
    this.retired.clear()
    this.drawn.clear()
    this.list.length = 0
  }
}

/** A surface on the first frame it is drawn, with the points it has been allotted. */
interface Arrival {
  readonly surface: DustFrameSurface
  readonly state: SurfaceState
  readonly desired: number
}

/** The box a cue is drawn round: its surface's, grown by the stand-off on every side. */
function around(
  rect: DustChromeRect,
  standoff: number,
  radii: DustChromeRect['radii'],
): DustChromeRect {
  return {
    x: rect.x - standoff,
    y: rect.y - standoff,
    width: rect.width + standoff * 2,
    height: rect.height + standoff * 2,
    radii,
  }
}

/**
 * Whether the registry's cover (UI-70) holds this surface this frame. The registry owns the
 * rule; this is the backstop for what it never covers: a toast, a tooltip and whatever stands
 * above the modal layer ignore the flag. A cue is not told and goes with the surface it circles.
 */
function coveredBy(
  surface: DustFrameSurface,
  byId: ReadonlyMap<number, DustFrameSurface>,
): boolean {
  if (surface.kind === 'cue') {
    const target = surface.parentId === null ? undefined : byId.get(surface.parentId)
    return target !== undefined && target.kind !== 'cue' && coveredBy(target, byId)
  }
  return (
    surface.covered === true &&
    surface.kind !== 'toast' &&
    surface.kind !== 'tooltip' &&
    !surface.aboveScrim
  )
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
