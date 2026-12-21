import { hexToLinearRgb, linearRgbToHex } from '@cosimosi/color'

import { oklchToRnColor } from '../lib/oklch.ts'
import { tokens } from '../tokens.ts'

/**
 * The dust material's seam (UI-43 withdrawn: chrome may be drawn by the renderer).
 *
 * A dust surface is drawn by points, and the points are the universe's: an instanced layer in the
 * canvas seats them on the rim of every open surface and scatters them when it closes. The design
 * system never imports the renderer (ARCH-25), so what it does instead is KEEP A LIST — every
 * surface that wears the material registers its element here while it is on screen, with its kind
 * and whether it is on the way out — and a canvas host, wired in at the web app boundary, reads the
 * list every frame and measures the elements itself.
 *
 * Which form a surface wears is decided here, by one rule: WHAT THE VIEWER HAS SEEN WHOLE IS NEVER
 * TAKEN APART TO BE PUT TOGETHER AGAIN. A surface is in one of three standings:
 *
 * - `arrived` — it has been on screen complete, in its CSS form or settled under a host. It wears
 *   the CSS form whenever no host is drawing it, and a host that takes it up afterwards seats its
 *   dust in place (the record says so) instead of gathering it.
 * - waiting — it is new, and a host is running or has been announced. It wears the canvas form
 *   from its first frame, unseen, so the first thing the viewer sees of it is its gather. The wait
 *   is bounded: a running host answers on its next frame, an announced one has a grace to start,
 *   and past that the surface stops waiting, paints the CSS form and has arrived.
 * - out of sight — it has no box (hidden, not laid out). There is nothing to paint either way, so
 *   it stays the canvas's while a host runs, and gathers when it comes back.
 *
 * A host exists only while its canvas is actually drawing frames, so a parked or still-starting
 * canvas holds nothing back. The app boundary ANNOUNCES a viewport canvas before its renderer is
 * up (`announceHost`), which is the one case where a surface waits on a host that is not there yet.
 *
 * Each frame the host hands every surface it draws a READOUT — where it is in the one
 * choreography, and how present its content should be — and the registry writes that onto the
 * element as a custom property and a phase attribute, so the DOM content arrives as the dust
 * settles and goes before it scatters (base.css reads them).
 *
 * The registry also remembers the last surface that was pressed. A surface that comes up within a
 * moment of that press carries it as its ORIGIN, and a host that draws both moves the dust from
 * the one to the other instead of scattering and gathering them apart.
 *
 * A host either draws each surface's body as well as its points, or the points alone (the shared
 * host over a page). Which host holds a surface decides what its CSS gives up: under one that
 * draws bodies the face goes too, under a points-only one only the edge goes and the face stays
 * the CSS's (UI-67). The registry keeps which kind of host claims each surface and says so
 * (`face()`), and the surface wears it as `data-dust-face`.
 *
 * The shape of `surfaces()`, `palette()` and `attachHost()` is the renderer's port
 * (`DustChromeSource` in `@cosimosi/3d-renderer`), mirrored rather than imported.
 */

/**
 * What a surface is. A `cue` is not a surface with content of its own: it is a ring drawn round
 * ANOTHER surface to point it out — the element is the ring's box, standing a few pixels off the
 * control on every side. A host that draws that control makes the ring of dust, has it follow the
 * control, and moves its points on to the next cue; with no such host the element keeps whatever
 * ring its own CSS draws.
 *
 * A `button-text` is a bare label: no seam and no body, and no points at rest. Hovered or focused,
 * a host gathers a loose cloud of motes round it (UI-44, UI-65). Its label never waits for dust.
 */
export type DustSurfaceKind =
  | 'panel'
  | 'popover'
  | 'toast'
  | 'tooltip'
  | 'field'
  | 'button-contained'
  | 'button-outlined'
  | 'button-text'
  | 'cue'

/** Theme roles only. The renderer receives the matching palette values from this registry. */
export type DustSurfaceTone =
  'primary' | 'secondary' | 'tertiary' | 'neutral' | 'danger' | 'success' | 'warning'

/** The same particle material on a control, a panel or a cue. All three knobs are live. */
export interface DustAppearance {
  /** Normal settles into a thin seam. Accent lets points drift further from the edge. */
  readonly emphasis?: 'normal' | 'accent'
  /** Override just the dust. The label keeps its semantic role and contrast. */
  readonly color?: DustSurfaceTone
  /** Particle light multiplier, clamped to 0–2. The default is 1. */
  readonly brightness?: number
}

export function dustBrightness(value = 1): number {
  return Number.isFinite(value) ? Math.min(2, Math.max(0, value)) : 1
}

export type DustPhase = 'scattered' | 'gathering' | 'settled' | 'scattering'

export interface DustSurfaceRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** Corner radii in px: top-left, top-right, bottom-right, bottom-left. */
  readonly radii: readonly [number, number, number, number]
}

export interface DustSurfaceMeasure {
  readonly rect: DustSurfaceRect
  /** A plain text button can stretch across a form while its centred label stays short. */
  readonly labelWidth?: number
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
  /** A field whose value was refused (`aria-invalid`) or accepted (`data-valid`). */
  readonly invalid: boolean
  readonly valid: boolean
  /** A control its ARIA state calls the chosen one: pressed, selected, checked or current
   *  (UI-68). Read from the element, never declared by a slice. */
  readonly held: boolean
  /** Some part of the box lies under an open `Dialog` or `Sheet` (UI-70), or it sits inside a
   *  surface that does: it is hidden whole and inert, so a host releases its dust. Optional, so a
   *  host that has not learned to read it behaves as before. */
  readonly covered?: boolean
}

export interface DustReadout {
  readonly phase: DustPhase
  readonly gather: number
  readonly content: number
}

export interface DustSurfaceRecord {
  readonly id: number
  readonly kind: DustSurfaceKind
  readonly scrim: boolean
  readonly aboveScrim?: boolean
  /** The surface hides what lies under it while open: a `Sheet` or a `Dialog` (UI-70). */
  readonly covers?: boolean
  readonly primary: boolean
  readonly parentId: number | null
  readonly leaving: boolean
  /** The viewer has already seen this surface whole (its CSS form, or settled under a host). A
   *  host that takes it up now seats its dust in place; it does not gather it again. */
  readonly arrived: boolean
  /** The surface whose press brought this one up, if one did: where its dust comes from. */
  readonly originId: number | null
  /** A cue's pulse period in ms, as its owner named it. */
  readonly pulseMs: number | null
  readonly tone: DustSurfaceTone | null
  readonly emphasis: 'normal' | 'accent'
  readonly brightness: number
  measure(): DustSurfaceMeasure | null
  report(readout: DustReadout): void
}

export interface DustSurfaceHandle {
  readonly id: number
  readonly element: Element
  /** The surface has started to go; the points scatter from here. Reopening clears it. */
  setLeaving(leaving: boolean): void
  /** The button's role changed while it was mounted (a `color` prop that follows state). */
  setTone(tone: DustSurfaceTone | null): void
  /** Reconfigure the same surface in place, preserving its phase and host claims. */
  update(kind: DustSurfaceKind, options: DustRegistration): void
  remove(): void
}

export interface DustChromeHandle {
  readonly element: Element
  remove(): void
}

export interface DustHost {
  claim(id: number, drawn: boolean): void
  release(): void
}

export interface DustHostOptions {
  /** Whether the host draws each surface's body (its face) under the points. A host that draws
   *  the points alone leaves the face to the surface's CSS. Defaults to `true`. */
  readonly drawsFace?: boolean
}

export interface DustPalette {
  readonly depth: string
  readonly dust: readonly string[]
  readonly glint: string
  /** The face of a field: a step lighter than the depth every other body is made of. */
  readonly well: string
  /** The tones a field's rim takes when its value is refused or accepted; `danger` is also the
   *  tone of a button in that role. */
  readonly danger: string
  readonly success: string
  readonly warning: string
  /** The tones of the other button roles. Neutral has no hue to name: it is the tone between the
   *  raised surface and the text, about as light as the dust — so its rim reads as well, and the
   *  quiet role never outshines the primary one. */
  readonly secondary: string
  readonly tertiary: string
  readonly neutral: string
}

export interface DustRegistration {
  readonly scrim?: boolean
  /** Content such as the guide skip action lives above the modal layer. */
  readonly aboveScrim?: boolean
  /** The surface hides what lies under its box while it is open (UI-70). Set by `Sheet` and
   *  `Dialog` alone; a `Dialog` (a `scrim` surface) outranks a `Sheet`. */
  readonly covers?: boolean
  readonly primary?: boolean
  /** A cue's pulse period in ms. */
  readonly pulseMs?: number
  readonly tone?: DustSurfaceTone | null
  readonly emphasis?: DustAppearance['emphasis']
  readonly brightness?: number
}

export interface DustRegistry {
  surfaces(): readonly DustSurfaceRecord[]
  palette(): DustPalette
  /** A canvas has started drawing frames. It attaches for as long as it does, and no longer. */
  attachHost(options?: DustHostOptions): DustHost
  /**
   * A canvas that will draw the chrome is mounting and its renderer is not up yet. Surfaces that
   * appear meanwhile wait for it, unseen, instead of painting the CSS form it would then have to
   * take over. The announcement is spent when a host attaches, lapses on its own after
   * `DUST_ANNOUNCE_GRACE_MS`, and is withdrawn by the returned function.
   */
  announceHost(): () => void
  add(element: Element, kind: DustSurfaceKind, options?: DustRegistration): DustSurfaceHandle
  /**
   * Put an element that wears no dust under the cover rule (UI-70): while a `Dialog` or `Sheet`
   * overlaps it, it wears `data-dust-covered`. It is never a surface: `surfaces()` does not list it,
   * a host never claims or draws it, and it takes no points from the pool.
   */
  addChrome(element: Element): DustChromeHandle
  /** Whether any canvas host is attached right now. */
  hosted(): boolean
  /** Which form a surface registered this instant would start in. */
  provisional(): 'canvas' | 'css'
  /** Which form a surface wears this moment. */
  material(id: number): 'canvas' | 'css'
  /** Whether some host is drawing this surface right now. */
  drawn(id: number): boolean
  /**
   * Who paints the surface's face this moment. `css` in the CSS form, and in the canvas form
   * while the hosts that hold it draw points alone: no host that draws bodies claims it, and one
   * that draws points does (or, before any word, every attached host draws points alone).
   */
  face(id: number): 'canvas' | 'css'
  /** Fires when the set of surfaces, hosts or claims changes. */
  subscribe(listener: () => void): () => void
}

/** What the last measure found: a box on screen, no box at all, or a box inside an inert subtree
 *  (on screen and readable, but not a surface anyone can act on — it keeps the CSS form). */
type Standing = 'present' | 'hidden' | 'inert'

interface Entry {
  readonly record: Mutable
  readonly element: Element
  radii: [number, number, number, number]
  labelWidth?: number
  radiiWidth: number
  radiiHeight: number
  parentRevision: number
  lastPhase: DustPhase | null
  lastContent: number
  standing: Standing
  form: 'canvas' | 'css'
  /** Until when the surface may wait, unseen, for a host's word on it. */
  waitUntil: number
  /** When a covering surface last opened: of two of the same rank, the later covers. */
  opened: number
  /** Whether the element wears `data-dust-covered` now. */
  covered: boolean
}

/** A covering surface as the pass found it. */
type CoverFound = DustCoverer & { readonly element: Element }

/** Whatever the cover rule marks: a surface's entry or a chrome element. */
interface Coverable {
  readonly element: Element
  /** Whether the element wears `data-dust-covered` now. */
  covered: boolean
}

type Mutable = { -readonly [Key in keyof DustSurfaceRecord]: DustSurfaceRecord[Key] }

function appearanceOf(kind: DustSurfaceKind, options: DustRegistration) {
  return {
    kind,
    scrim: options.scrim ?? false,
    aboveScrim: options.aboveScrim ?? false,
    covers: options.covers ?? false,
    primary: options.primary ?? false,
    pulseMs: options.pulseMs ?? null,
    tone: options.tone ?? null,
    emphasis: options.emphasis ?? (kind === 'cue' || options.scrim ? 'accent' : 'normal'),
    brightness: dustBrightness(options.brightness),
  } as const
}

/** The custom property the content's presence rides on, and the phase attribute (base.css). */
export const DUST_CONTENT_PROPERTY = '--dust-content'
export const DUST_PHASE_ATTRIBUTE = 'data-dust-phase'
/** Set to `css` on a surface in the canvas form whose face the CSS keeps (a points-only host). */
export const DUST_FACE_ATTRIBUTE = 'data-dust-face'

/** How long a new surface waits, unseen, for a running host's word. A host answers on its next
 *  frame; one that has not answered by now is stalled, and the surface paints the CSS form. */
export const DUST_VERDICT_GRACE_MS = 400
/**
 * How long a CUE waits for a running host's word. Far longer than a surface does, because the two
 * mistakes cost differently: a surface that waits is content the viewer cannot read, while a cue
 * is a pointer — late, it is merely not there yet (the line that says what to press is its own
 * channel), but painted on a timeout it stands, complete, round a control the stalled host has
 * not finished drawing. A host that declines the cue still answers at once.
 */
export const DUST_CUE_GRACE_MS = 8000
/** How long an announced host has to start drawing before the surfaces waiting on it give up. */
export const DUST_ANNOUNCE_GRACE_MS = 2000
/** How long after a press a surface that comes up still counts as brought up by it. */
export const DUST_HANDOFF_WINDOW_MS = 500

/** The attribute a surface wears while it lies under an open `Dialog` or `Sheet` (UI-70); base.css
 *  hides it whole on that alone. */
export const DUST_COVERED_ATTRIBUTE = 'data-dust-covered'
/** How far, in px on both axes, a covering surface must reach into a box to count as over it. Two
 *  boxes that only abut, or meet on a sub-pixel seam, do not cover each other. */
export const COVER_TOLERANCE_PX = 1

/** A box in viewport px, as the cover rule reads it. */
export interface DustCoverBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** An open surface that may hide what lies under it. */
export interface DustCoverer {
  readonly id: number
  readonly rect: DustCoverBox
  /** A `Dialog`: it outranks every surface without a scrim. */
  readonly scrim: boolean
  /** Open order: of two of the same rank, the later covers the earlier. */
  readonly opened: number
  readonly leaving: boolean
  /** The surfaces it sits inside (its parent chain): it never covers one of those. */
  readonly ancestors: ReadonlySet<number>
}

/** A surface the cover rule is asked about. */
export interface DustCoverTarget {
  readonly id: number
  /** `chrome` is an element that wears no dust (`addChrome`). */
  readonly kind: DustSurfaceKind | 'chrome'
  readonly aboveScrim: boolean
  readonly rect: DustCoverBox
  /** Set when the target covers too: then only a surface that outranks it covers it. */
  readonly cover: { readonly scrim: boolean; readonly opened: number } | null
  /** The surfaces whose own content it is: a coverer among these never covers it. */
  readonly within: ReadonlySet<number>
}

/** Whether `over` reaches more than `COVER_TOLERANCE_PX` into `under` on both axes. */
export function dustIntrudes(over: DustCoverBox, under: DustCoverBox): boolean {
  const x = Math.min(over.x + over.width, under.x + under.width) - Math.max(over.x, under.x)
  const y = Math.min(over.y + over.height, under.y + under.height) - Math.max(over.y, under.y)
  return x > COVER_TOLERANCE_PX && y > COVER_TOLERANCE_PX
}

/** Whether a covering surface outranks another: a `Dialog` a `Sheet`, then the later-opened. */
function outranks(
  over: { readonly scrim: boolean; readonly opened: number },
  under: { readonly scrim: boolean; readonly opened: number },
): boolean {
  if (over.scrim !== under.scrim) return over.scrim
  return over.opened > under.opened
}

/**
 * The cover rule (UI-70): a surface any part of which lies under an open covering surface is
 * covered, whole. A toast, a tooltip and what stands above the modal layer never are; nor is a
 * surface's own content, nor a surface it sits inside; and a covering surface is covered only by
 * one that outranks it.
 */
export function dustCovered(target: DustCoverTarget, coverers: readonly DustCoverer[]): boolean {
  return dustCoveredBy(target, coverers) !== null
}

/** The surface that covers the target by the cover rule, the first by the order given, or null. */
export function dustCoveredBy<C extends DustCoverer>(
  target: DustCoverTarget,
  coverers: readonly C[],
): C | null {
  if (target.kind === 'toast' || target.kind === 'tooltip' || target.aboveScrim) return null
  for (const over of coverers) {
    if (over.leaving || over.id === target.id) continue
    if (target.within.has(over.id) || over.ancestors.has(target.id)) continue
    if (target.cover && !outranks(over, target.cover)) continue
    if (dustIntrudes(over.rect, target.rect)) return over
  }
  return null
}

/** A `border-*-radius` computed value in px. Percentages and ellipses are read as their first length. */
function radiusPx(value: string): number {
  const parsed = parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Mix two `#rrggbb` colours in linear light. */
function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToLinearRgb(a)
  const [br, bg, bb] = hexToLinearRgb(b)
  const mixed: [number, number, number] = [
    ar + (br - ar) * t,
    ag + (bg - ag) * t,
    ab + (bb - ab) * t,
  ]
  return linearRgbToHex(mixed.map((c) => Math.max(0, Math.min(1, c))) as [number, number, number])
}

/** The ARIA states that say a control is held (UI-68); `aria-current` holds for every value but
 *  `false` (`page`, `step`, `true`…). */
const HELD_SELECTOR =
  "[aria-pressed='true'], [aria-selected='true'], [aria-checked='true'], [aria-current]:not([aria-current='false'])"

/** Only a seamed control can be held; a reading surface, a notice or a cue pays no read for it,
 *  and a text control says held with the CSS `item-selected` wash, not in dust (UI-68). */
const holdable = (kind: DustSurfaceKind) =>
  kind === 'button-contained' || kind === 'button-outlined' || kind === 'field'

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector)
  } catch {
    return false
  }
}

/** Where the element stands: `hidden` when it has no box (`display: none`, `visibility: hidden`,
 *  detached), `inert` when it has one inside an inert subtree, `present` otherwise. Opacity is NOT
 *  a criterion: the canvas form rides its own opacity on the content ramp, which starts at zero. */
function standingOf(element: Element): Standing {
  if (!element.isConnected) return 'hidden'
  if (typeof element.checkVisibility === 'function') {
    // A covered surface is hidden by the cover, not out of sight: it keeps its standing, so it is
    // still measured and seats its dust again in place once the cover lifts.
    const covered = element.closest(`[${DUST_COVERED_ATTRIBUTE}]`) !== null
    if (!element.checkVisibility({ visibilityProperty: !covered })) return 'hidden'
  }
  if (element.closest('[inert]')) return 'inert'
  return 'present'
}

/** As much of `document` as the press tracking needs; absent on the server. */
interface PressSource {
  addEventListener(type: string, listener: (event: Event) => void, capture: boolean): void
  removeEventListener(type: string, listener: (event: Event) => void, capture: boolean): void
}

export function createDustRegistry(): DustRegistry {
  const entries = new Map<number, Entry>()
  const byElement = new Map<Element, Entry>()
  const hosts = new Set<DustHost>()
  /** The attached hosts that draw the points alone and leave each face to the CSS. */
  const pointsOnly = new Set<DustHost>()
  /** Per surface, each host's verdict: drawing it or not. A host that has not spoken yet is
   *  neither. */
  const claims = new Map<number, Map<DustHost, boolean>>()
  /** Hosts on their way, each by the time it has to have started. */
  const announcements = new Set<{ readonly until: number }>()
  const listeners = new Set<() => void>()
  let nextId = 1
  let palette: DustPalette | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let scheduledFor = Infinity
  // The host reads this every frame. Only membership changes invalidate the list.
  let snapshot: readonly DustSurfaceRecord[] | null = null
  let revision = 0
  /** The surface the last press landed on, and when. */
  let press: { readonly id: number; readonly at: number } | null = null
  let listening = false
  /** Open order for covering surfaces. */
  let opening = 0
  /** The open covering surfaces measured for the current pass, dropped once the pass is over. */
  let coverPass: readonly (DustCoverer & { readonly element: Element })[] | null = null
  /** What re-measures the cover with no host: a window resize and the covering boxes' own. */
  let coverWatch: { readonly stop: () => void; readonly observer: ResizeObserver | null } | null =
    null
  let coverQueued = false
  /** Elements that wear no dust and follow the cover rule alone (`addChrome`). */
  const chromes = new Set<Coverable & { readonly id: number }>()
  /** Per covering surface, what held focus when it became covered, to give back on close. */
  const handoffs = new Map<number, Element[]>()

  const notify = () => {
    for (const listener of listeners) listener()
  }

  /** How long a surface of this kind waits for a running host's word. */
  const graceOf = (kind: DustSurfaceKind) =>
    kind === 'cue' ? DUST_CUE_GRACE_MS : DUST_VERDICT_GRACE_MS

  const isDrawn = (id: number): boolean => {
    const verdicts = claims.get(id)
    if (!verdicts) return false
    for (const host of hosts) if (verdicts.get(host) === true) return true
    return false
  }

  const faceOf = (entry: Entry): 'canvas' | 'css' => {
    if (entry.form === 'css') return 'css'
    const verdicts = claims.get(entry.record.id)
    let byPoints = false
    for (const host of hosts) {
      if (verdicts?.get(host) !== true) continue
      if (!pointsOnly.has(host)) return 'canvas'
      byPoints = true
    }
    if (byPoints) return 'css'
    // Not drawn yet (waiting on a word, or out of sight): whoever could take it decides.
    return hosts.size > 0 && pointsOnly.size === hosts.size ? 'css' : 'canvas'
  }

  /** Whether anyone could still take the surface: a host on its way, or one that has not said. */
  const awaited = (id: number, now: number): boolean => {
    for (const announcement of announcements) if (announcement.until > now) return true
    const verdicts = claims.get(id)
    for (const host of hosts) if (verdicts?.get(host) === undefined) return true
    return false
  }

  /** The one place a surface's form is decided (see the three standings above). */
  const formOf = (entry: Entry, now: number): 'canvas' | 'css' => {
    const { record } = entry
    if (hosts.size > 0) {
      if (isDrawn(record.id)) return 'canvas'
      if (entry.standing === 'hidden') return 'canvas'
    }
    if (record.arrived) return 'css'
    if (entry.standing === 'present' && now < entry.waitUntil && awaited(record.id, now)) {
      return 'canvas'
    }
    // Nobody is going to draw it: it paints whole in CSS, and from here on it has been seen.
    record.arrived = true
    return 'css'
  }

  /** Wake when the next wait runs out, so a surface nobody took stops waiting on time. */
  const schedule = () => {
    const now = Date.now()
    let next = Infinity
    for (const announcement of announcements) next = Math.min(next, announcement.until)
    for (const entry of entries.values()) {
      // A claimed control may still be gathering after the verdict deadline. Waking on that
      // expired deadline would spin a 1ms timer until the gather completed (or forever if paused).
      if (
        !entry.record.arrived &&
        entry.form === 'canvas' &&
        entry.standing === 'present' &&
        (entry.waitUntil > now || !isDrawn(entry.record.id))
      ) {
        next = Math.min(next, entry.waitUntil)
      }
    }
    if (next === scheduledFor) return
    scheduledFor = next
    if (timer !== null) clearTimeout(timer)
    timer = null
    if (next === Infinity) return
    timer = setTimeout(
      () => {
        timer = null
        scheduledFor = Infinity
        const at = Date.now()
        for (const announcement of announcements) {
          if (announcement.until <= at) announcements.delete(announcement)
        }
        if (refreshAll(at)) notify()
        schedule()
      },
      Math.max(0, next - now) + 1,
    )
  }

  const refresh = (entry: Entry, now: number): boolean => {
    const form = formOf(entry, now)
    if (form === entry.form) return false
    entry.form = form
    return true
  }

  const refreshAll = (now: number): boolean => {
    let changed = false
    for (const entry of entries.values()) changed = refresh(entry, now) || changed
    return changed
  }

  /** A surface that comes up within a moment of a press was brought up by it. */
  const stampOrigin = (entry: Entry, now: number) => {
    const { record } = entry
    record.originId =
      press && press.id !== record.id && now - press.at <= DUST_HANDOFF_WINDOW_MS ? press.id : null
  }

  const onPress = (event: Event) => {
    press = null
    let cursor: Element | null = event.target instanceof Element ? event.target : null
    while (cursor) {
      const entry = byElement.get(cursor)
      if (entry) {
        press = { id: entry.record.id, at: Date.now() }
        return
      }
      cursor = cursor.parentElement
    }
  }

  /** Bound only while there is a surface to press, and only where there is a document. */
  const listen = (wanted: boolean) => {
    if (wanted === listening) return
    const page = (globalThis as { document?: PressSource }).document
    if (!page) return
    listening = wanted
    // Both, in the capture phase: a control may act on the pointer going down, and a keyboard
    // press arrives as a click alone. Capture reads the surface before any handler unmounts it.
    for (const type of ['pointerdown', 'click']) {
      if (wanted) page.addEventListener(type, onPress, true)
      else page.removeEventListener(type, onPress, true)
    }
  }

  const resolveParent = (entry: Entry) => {
    // A still-mounted child can gain or lose a parent when a panel switches material.
    if (entry.parentRevision === revision) return
    entry.parentRevision = revision
    entry.record.parentId = null
    let cursor = entry.element.parentElement
    while (cursor) {
      const parent = byElement.get(cursor)
      if (parent) {
        entry.record.parentId = parent.record.id
        return
      }
      cursor = cursor.parentElement
    }
  }

  const boxOf = (element: Element): DustCoverBox => {
    const box = element.getBoundingClientRect()
    return { x: box.left, y: box.top, width: box.width, height: box.height }
  }

  /** The open covering surfaces, measured once per pass: a host's frame calls every `measure()`
   *  in one task, so the list is dropped at the next microtask. */
  const coverersNow = () => {
    if (coverPass) return coverPass
    const found: (DustCoverer & { readonly element: Element })[] = []
    for (const entry of entries.values()) {
      const { record } = entry
      if (!record.covers || record.leaving || !entry.element.isConnected) continue
      const ancestors = new Set<number>()
      let parent = parentOf(entry)
      while (parent && !ancestors.has(parent.record.id)) {
        ancestors.add(parent.record.id)
        parent = parentOf(parent)
      }
      found.push({
        id: record.id,
        element: entry.element,
        rect: boxOf(entry.element),
        scrim: record.scrim,
        opened: entry.opened,
        leaving: false,
        ancestors,
      })
    }
    coverPass = found
    queueMicrotask(() => {
      coverPass = null
    })
    // The chrome rides the same pass, so a host's frame and the CSS form's recovery both reach it.
    coverChromes(found)
    return found
  }

  /** Chrome has no surface for a host to measure: it is read with the pass that finds the coverers. */
  const coverChromes = (coverers: readonly (DustCoverer & { readonly element: Element })[]) => {
    for (const chrome of chromes) {
      if (coverers.length === 0 || !chrome.element.isConnected) {
        markCovered(chrome, null)
        continue
      }
      const within = new Set<number>()
      for (const over of coverers) if (over.element.contains(chrome.element)) within.add(over.id)
      markCovered(
        chrome,
        dustCoveredBy(
          {
            id: chrome.id,
            kind: 'chrome',
            aboveScrim: false,
            rect: boxOf(chrome.element),
            cover: null,
            within,
          },
          coverers,
        ),
      )
    }
  }

  /** The surface an entry sits inside, through the registry's own links. */
  const parentOf = (entry: Entry): Entry | undefined => {
    resolveParent(entry)
    return entry.record.parentId === null ? undefined : entries.get(entry.record.parentId)
  }

  /** Whether the rule covers this entry now. Its own content is what sits inside a coverer in the
   *  DOM or through the registry's parent links, and — for a surface that is not itself a covering
   *  one — what a press inside a coverer brought up (a portalled `Menu`), through origin links. */
  const coveredNow = (entry: Entry, rect: DustCoverBox): CoverFound | null => {
    const coverers = coverersNow()
    if (coverers.length === 0) return null
    const { record } = entry
    const within = new Set<number>()
    for (const over of coverers) if (over.element.contains(entry.element)) within.add(over.id)
    const pending: Entry[] = [entry]
    const seen = new Set<number>()
    while (pending.length > 0) {
      const current = pending.pop()!
      if (seen.has(current.record.id)) continue
      seen.add(current.record.id)
      if (current !== entry) within.add(current.record.id)
      const parent = parentOf(current)
      if (parent) pending.push(parent)
      const origin =
        !record.covers && current.record.originId !== null
          ? entries.get(current.record.originId)
          : undefined
      if (origin) pending.push(origin)
    }
    return dustCoveredBy(
      {
        id: record.id,
        kind: record.kind,
        aboveScrim: record.aboveScrim ?? false,
        rect,
        cover: record.covers ? { scrim: record.scrim, opened: entry.opened } : null,
        within,
      },
      coverers,
    )
  }

  /** Hand focus to the covering surface when the element that held it is about to be hidden:
   *  `visibility: hidden` would drop it to the body and lose the keyboard user's place (UI-70). */
  const handOffFocus = (element: Element, by: CoverFound) => {
    const page = (globalThis as { document?: Document }).document
    const active = page?.activeElement
    if (!page || !active || active === page.body || !element.contains(active)) return
    const held = handoffs.get(by.id) ?? []
    held.push(active)
    handoffs.set(by.id, held)
    ;(by.element as HTMLElement).focus?.({ preventScroll: true })
  }

  /** The covering surface is closing: focus goes back to what held it, unless the viewer has
   *  already put it somewhere else (the opener a dialog returns to, say). */
  const giveFocusBack = (id: number, surface: Element) => {
    const held = handoffs.get(id)
    if (!held) return
    handoffs.delete(id)
    const page = (globalThis as { document?: Document }).document
    const active = page?.activeElement
    if (!page || (active && active !== page.body && !surface.contains(active))) return
    for (let i = held.length - 1; i >= 0; i--) {
      const element = held[i] as HTMLElement
      if (!element.isConnected || element.closest(`[${DUST_COVERED_ATTRIBUTE}]`)) continue
      element.focus?.()
      return
    }
  }

  const markCovered = (target: Coverable, by: CoverFound | null) => {
    const covered = by !== null
    if (covered === target.covered) return
    // Before the attribute lands: a hidden element can no longer be told to give up focus.
    if (by) handOffFocus(target.element, by)
    target.covered = covered
    if (covered) target.element.setAttribute(DUST_COVERED_ATTRIBUTE, '')
    else target.element.removeAttribute(DUST_COVERED_ATTRIBUTE)
  }

  /** The cover pass with no host's frame to ride on (the CSS form), and the immediate one when a
   *  covering surface opens, starts to leave or goes: every surface is measured against the open
   *  coverers once. Nothing loops here; resizes and the covering boxes' own changes call it. */
  const recover = () => {
    coverPass = null
    coverersNow()
    for (const entry of entries.values()) {
      if (entry.standing === 'hidden' || !entry.element.isConnected) {
        markCovered(entry, null)
        continue
      }
      markCovered(entry, coveredNow(entry, boxOf(entry.element)))
    }
    watchCover()
  }

  const queueRecover = () => {
    if (coverQueued) return
    coverQueued = true
    queueMicrotask(() => {
      coverQueued = false
      recover()
    })
  }

  /** Bound only while a covering surface is registered. */
  const watchCover = () => {
    const covering = Array.from(entries.values()).filter((entry) => entry.record.covers)
    if (covering.length === 0) {
      coverWatch?.stop()
      coverWatch = null
      return
    }
    if (!coverWatch) {
      const view = globalThis as {
        addEventListener?: (type: string, listener: () => void) => void
        removeEventListener?: (type: string, listener: () => void) => void
        ResizeObserver?: typeof ResizeObserver
      }
      const observer = view.ResizeObserver ? new view.ResizeObserver(queueRecover) : null
      // An entrance or exit moves the box by transform, which no resize reports: its end does.
      const settle = (event: Event) => {
        if (event.target instanceof Element && byElement.get(event.target)?.record.covers) {
          queueRecover()
        }
      }
      const page = (globalThis as { document?: PressSource }).document
      view.addEventListener?.('resize', queueRecover)
      page?.addEventListener('animationend', settle, true)
      page?.addEventListener('transitionend', settle, true)
      coverWatch = {
        observer,
        stop: () => {
          observer?.disconnect()
          view.removeEventListener?.('resize', queueRecover)
          page?.removeEventListener('animationend', settle, true)
          page?.removeEventListener('transitionend', settle, true)
        },
      }
    }
    for (const entry of covering) coverWatch.observer?.observe(entry.element)
  }

  const writeReadout = (entry: Entry, readPhase: DustPhase, readValue: number) => {
    const element = entry.element as Element & { style?: CSSStyleDeclaration }
    // A text control's label is the whole control and its dust only answers the hand, so the
    // label is present in every phase and host state, from registration on (UI-65).
    const bare = entry.record.kind === 'button-text'
    const phase = bare ? 'settled' : readPhase
    const value = bare ? 1 : readValue
    const content = Math.round(value * 1000) / 1000
    if (content !== entry.lastContent) {
      entry.lastContent = content
      element.style?.setProperty(DUST_CONTENT_PROPERTY, String(content))
    }
    if (phase !== entry.lastPhase) {
      entry.lastPhase = phase
      element.setAttribute(DUST_PHASE_ATTRIBUTE, phase)
    }
  }

  /** The measure is also how the registry learns a surface went out of sight or came back. */
  const stand = (entry: Entry, standing: Standing) => {
    if (standing === entry.standing) return
    const now = Date.now()
    entry.standing = standing
    // Whatever a host said about the box it had no longer holds.
    claims.delete(entry.record.id)
    if (standing === 'hidden') {
      // Out of sight, so not seen: when it comes back it arrives again, from nothing.
      entry.record.arrived = false
      writeReadout(entry, 'scattered', 0)
    } else if (standing === 'present') {
      entry.waitUntil = hosts.size > 0 ? now + graceOf(entry.record.kind) : 0
      stampOrigin(entry, now)
    }
    refresh(entry, now)
    schedule()
    notify()
  }

  const measureEntry = (entry: Entry): DustSurfaceMeasure | null => {
    const { element } = entry
    const standing = standingOf(element)
    const box = standing === 'hidden' ? null : element.getBoundingClientRect()
    const boxless = !box || (box.width === 0 && box.height === 0)
    stand(entry, boxless ? 'hidden' : standing)
    if (boxless || standing !== 'present') {
      markCovered(entry, null)
      return null
    }
    resolveParent(entry)
    // Radii follow the breakpoint (a sheet rounds its top, a modal every corner), so they are
    // re-read whenever the box changes size rather than on every frame.
    if (
      (entry.radiiWidth !== box.width || entry.radiiHeight !== box.height) &&
      typeof getComputedStyle === 'function'
    ) {
      const style = getComputedStyle(element)
      entry.radii = [
        radiusPx(style.borderTopLeftRadius),
        radiusPx(style.borderTopRightRadius),
        radiusPx(style.borderBottomRightRadius),
        radiusPx(style.borderBottomLeftRadius),
      ]
      entry.radiiWidth = box.width
      entry.radiiHeight = box.height
    }
    const rect = {
      x: box.left,
      y: box.top,
      width: box.width,
      height: box.height,
      radii: entry.radii,
    }
    // Every frame of a host is a cover pass: the attribute follows the boxes as they move.
    markCovered(entry, coveredNow(entry, rect))
    const covered =
      entry.covered || entry.element.parentElement?.closest(`[${DUST_COVERED_ATTRIBUTE}]`) != null
    // A cue takes no pointer and no focus: its box is all there is to read.
    if (entry.record.kind === 'cue') {
      return {
        rect,
        covered,
        hovered: false,
        pressed: false,
        focused: false,
        disabled: false,
        invalid: false,
        valid: false,
        held: false,
      }
    }
    // Only a field reports a validation state; two attribute reads, and none for the rest.
    const field = entry.record.kind === 'field'
    const hovered = matches(element, ':hover')
    // A text control lights on keyboard focus alone (UI-44): a button pressed with the pointer
    // keeps DOM focus and matches `:focus-within`, which would hold its cloud after the hand left.
    // A field's wrapper and the other controls still answer to focus anywhere inside them.
    const focused = matches(
      element,
      entry.record.kind === 'button-text' ? ':focus-visible' : ':focus-visible, :focus-within',
    )
    // Only measure a lit label. Keep its last width while the departing cloud fades, and
    // leave the full control rectangle intact for hit testing, modal coverage and cues.
    if (entry.record.kind === 'button-text' && (hovered || focused)) {
      const label = element.firstElementChild
      entry.labelWidth = label?.hasAttribute('data-dust-label')
        ? label.getBoundingClientRect().width
        : undefined
    }
    return {
      rect,
      labelWidth: entry.labelWidth,
      hovered,
      pressed: matches(element, ':active'),
      focused,
      disabled: matches(element, ':disabled, [aria-disabled="true"]'),
      invalid: field && element.getAttribute('aria-invalid') === 'true',
      valid: field && element.getAttribute('data-valid') === 'true',
      held: holdable(entry.record.kind) && matches(element, HELD_SELECTOR),
      covered,
    }
  }

  const reportEntry = (entry: Entry, readout: DustReadout) => {
    writeReadout(entry, readout.phase, readout.content)
    // Settled under a host is seen whole, exactly as the CSS form is.
    if (readout.phase === 'settled') entry.record.arrived = true
  }

  return {
    surfaces() {
      return (snapshot ??= Array.from(entries.values(), (entry) => entry.record))
    },

    palette() {
      if (palette) return palette
      const primary = oklchToRnColor(tokens.color.primary)
      const specular = oklchToRnColor(tokens.color.specular)
      // The motes are the primary and two lifts of it toward the specular; the glints are the
      // specular itself. The theme's own colours, never the sky's (UI-34 stays whole).
      palette = {
        depth: oklchToRnColor(tokens.color.depth),
        dust: [primary, mixHex(primary, specular, 0.3), mixHex(primary, specular, 0.6)],
        glint: specular,
        // Between the two surface steps: light enough to read as a face set into a panel of the
        // depth, dark enough that a placeholder keeps its contrast on it over any sky.
        well: mixHex(
          oklchToRnColor(tokens.color.surface),
          oklchToRnColor(tokens.color['surface-raised']),
          0.5,
        ),
        danger: oklchToRnColor(tokens.color.danger),
        success: oklchToRnColor(tokens.color.success),
        warning: oklchToRnColor(tokens.color.warning),
        secondary: oklchToRnColor(tokens.color.secondary),
        tertiary: oklchToRnColor(tokens.color.tertiary),
        neutral: mixHex(
          oklchToRnColor(tokens.color['surface-raised']),
          oklchToRnColor(tokens.color.text),
          0.52,
        ),
      }
      return palette
    },

    attachHost({ drawsFace = true } = {}) {
      const host: DustHost = {
        claim(id, drawn) {
          if (!hosts.has(host)) return
          const entry = entries.get(id)
          if (!entry) return
          let verdicts = claims.get(id)
          if (verdicts?.get(host) === drawn) return
          if (!verdicts) {
            verdicts = new Map()
            claims.set(id, verdicts)
          }
          verdicts.set(host, drawn)
          refresh(entry, Date.now())
          notify()
        },
        release() {
          if (!hosts.delete(host)) return
          pointsOnly.delete(host)
          for (const [id, verdicts] of claims) {
            verdicts.delete(host)
            if (verdicts.size === 0) claims.delete(id)
          }
          refreshAll(Date.now())
          schedule()
          notify()
        },
      }
      const now = Date.now()
      hosts.add(host)
      if (!drawsFace) pointsOnly.add(host)
      // The host that was on its way is here; what waited on the announcement now waits on its
      // word, which a running host gives on its next frame.
      announcements.clear()
      for (const entry of entries.values()) {
        if (!entry.record.arrived) entry.waitUntil = now + graceOf(entry.record.kind)
      }
      refreshAll(now)
      schedule()
      notify()
      return host
    },

    announceHost() {
      const announcement = { until: Date.now() + DUST_ANNOUNCE_GRACE_MS }
      announcements.add(announcement)
      schedule()
      notify()
      return () => {
        if (!announcements.delete(announcement)) return
        refreshAll(Date.now())
        schedule()
        notify()
      }
    },

    add(element, kind, options = {}) {
      const id = nextId++
      const now = Date.now()
      let waitUntil = 0
      if (hosts.size > 0) waitUntil = now + graceOf(kind)
      else
        for (const announcement of announcements)
          waitUntil = Math.max(waitUntil, announcement.until)
      const entry: Entry = {
        element,
        radii: [0, 0, 0, 0],
        radiiWidth: -1,
        radiiHeight: -1,
        parentRevision: -1,
        lastPhase: null,
        lastContent: -1,
        standing: 'present',
        form: 'css',
        waitUntil,
        opened: options.covers ? ++opening : 0,
        covered: false,
        record: {
          id,
          ...appearanceOf(kind, options),
          parentId: null,
          leaving: false,
          arrived: false,
          originId: null,
          // A frame started before a ref changed must never write through the retired record.
          measure: () => (entries.has(id) ? measureEntry(entry) : null),
          report: (readout) => {
            if (entries.has(id)) reportEntry(entry, readout)
          },
        },
      }
      entries.set(id, entry)
      snapshot = null
      revision++
      byElement.set(element, entry)
      if (kind === 'button-text') writeReadout(entry, 'settled', 1)
      stampOrigin(entry, now)
      refresh(entry, now)
      listen(true)
      // A covering surface opening, or a surface appearing while one is open.
      if (options.covers) coverPass = null
      if (coverWatch || options.covers) queueRecover()
      schedule()
      notify()
      return {
        id,
        element,
        setLeaving(leaving) {
          const { record } = entry
          if (leaving === record.leaving) return
          record.leaving = leaving
          if (record.covers) {
            // Reopened, it is the latest; leaving, it lifts its cover at once (UI-70).
            if (!leaving) entry.opened = ++opening
            recover()
            if (leaving) giveFocusBack(id, element)
          }
          notify()
        },
        // Read by the host on its next frame; nothing a subscriber decides depends on it.
        setTone(tone) {
          entry.record.tone = tone
        },
        update(nextKind, next) {
          const covered = entry.record.covers
          Object.assign(entry.record, appearanceOf(nextKind, next))
          if (entry.record.covers !== covered) {
            coverPass = null
            if (entry.record.covers) entry.opened = ++opening
            else giveFocusBack(id, element)
            queueRecover()
          }
          if (nextKind === 'button-text') writeReadout(entry, 'settled', 1)
        },
        remove() {
          if (!entries.delete(id)) return
          snapshot = null
          revision++
          if (byElement.get(element) === entry) byElement.delete(element)
          claims.delete(id)
          markCovered(entry, null)
          if (entry.record.covers) {
            recover()
            giveFocusBack(id, element)
          }
          element.removeAttribute(DUST_PHASE_ATTRIBUTE)
          ;(element as Element & { style?: CSSStyleDeclaration }).style?.removeProperty(
            DUST_CONTENT_PROPERTY,
          )
          if (entries.size === 0) listen(false)
          schedule()
          notify()
        },
      }
    },

    addChrome(element) {
      const chrome = { id: nextId++, element, covered: false }
      chromes.add(chrome)
      // Appearing while a covering surface is open: read it with the next pass.
      if (coverWatch) queueRecover()
      return {
        element,
        remove() {
          if (!chromes.delete(chrome)) return
          markCovered(chrome, null)
        },
      }
    },

    hosted() {
      return hosts.size > 0
    },

    provisional() {
      if (hosts.size > 0) return 'canvas'
      const now = Date.now()
      for (const announcement of announcements) if (announcement.until > now) return 'canvas'
      return 'css'
    },

    material(id) {
      return entries.get(id)?.form ?? 'css'
    },

    drawn(id) {
      return isDrawn(id)
    },

    face(id) {
      const entry = entries.get(id)
      return entry ? faceOf(entry) : 'css'
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The one registry every web surface and every canvas host share. */
export const dustRegistry: DustRegistry = createDustRegistry()
