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
 * Which form a surface wears follows from whether a host EXISTS, not from whether one has claimed
 * it yet: while any canvas host is attached, a new surface is the canvas's from its first frame
 * (`data-dust="canvas"`), so it never paints the complete CSS form and then scatters. A host that
 * measures the surface and finds it outside its canvas declines it, and only then does the surface
 * fall back to the CSS form — which is also what every surface wears when no host exists at all
 * (the design showcase, a lost GPU device).
 *
 * Each frame the host hands every surface a READOUT — where it is in the one choreography, and how
 * present its content should be — and the registry writes that onto the element as a custom
 * property and a phase attribute, so the DOM content arrives as the dust settles and goes before
 * it scatters (base.css reads them).
 *
 * The shape of `surfaces()`, `palette()` and `attachHost()` is the renderer's port
 * (`DustChromeSource` in `@cosimosi/3d-renderer`), mirrored rather than imported.
 */

export type DustSurfaceKind =
  'panel' | 'popover' | 'toast' | 'tooltip' | 'field' | 'button-contained' | 'button-outlined'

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
  readonly hovered: boolean
  readonly pressed: boolean
  readonly focused: boolean
  readonly disabled: boolean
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
  readonly primary: boolean
  readonly parentId: number | null
  readonly leaving: boolean
  measure(): DustSurfaceMeasure | null
  report(readout: DustReadout): void
}

export interface DustSurfaceHandle {
  readonly id: number
  readonly element: Element
  /** The surface has started to go; the points scatter from here. Reopening clears it. */
  setLeaving(leaving: boolean): void
  remove(): void
}

export interface DustHost {
  claim(id: number, drawn: boolean): void
  release(): void
}

export interface DustPalette {
  readonly depth: string
  readonly dust: readonly string[]
  readonly glint: string
}

export interface DustRegistration {
  readonly scrim?: boolean
  readonly primary?: boolean
}

export interface DustRegistry {
  surfaces(): readonly DustSurfaceRecord[]
  palette(): DustPalette
  attachHost(): DustHost
  add(element: Element, kind: DustSurfaceKind, options?: DustRegistration): DustSurfaceHandle
  /** Whether any canvas host is attached right now. */
  hosted(): boolean
  /** Which form a surface wears this moment. */
  material(id: number): 'canvas' | 'css'
  /** Whether some host is drawing this surface right now. */
  drawn(id: number): boolean
  /** Fires when the set of surfaces, hosts or claims changes. */
  subscribe(listener: () => void): () => void
}

interface Entry {
  readonly record: Mutable
  readonly element: Element
  radii: [number, number, number, number]
  radiiFor: string
  parentResolved: boolean
  lastPhase: DustPhase | null
  lastContent: number
}

interface Mutable {
  readonly id: number
  readonly kind: DustSurfaceKind
  readonly scrim: boolean
  readonly primary: boolean
  parentId: number | null
  leaving: boolean
  measure(): DustSurfaceMeasure | null
  report(readout: DustReadout): void
}

/** The custom property the content's presence rides on, and the phase attribute (base.css). */
export const DUST_CONTENT_PROPERTY = '--dust-content'
export const DUST_PHASE_ATTRIBUTE = 'data-dust-phase'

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

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector)
  } catch {
    return false
  }
}

/** Whether the element is on screen at all: not `display: none`, not `visibility: hidden`, not
 *  inside an inert subtree. Hidden means no box, so its dust goes with it. Opacity is NOT a
 *  criterion: the canvas form rides its own opacity on the content ramp, which starts at zero. */
function visible(element: Element): boolean {
  if (!element.isConnected) return false
  if (typeof element.checkVisibility === 'function') {
    if (!element.checkVisibility({ visibilityProperty: true })) return false
  }
  if (element.closest('[inert]')) return false
  return true
}

export function createDustRegistry(): DustRegistry {
  const entries = new Map<number, Entry>()
  const byElement = new Map<Element, Entry>()
  const hosts = new Set<DustHost>()
  /** Per surface, each host's verdict: drawing it or not. A host that has not spoken yet is
   *  neither, and the surface stays the canvas's while it decides. */
  const claims = new Map<number, Map<DustHost, boolean>>()
  const listeners = new Set<() => void>()
  let nextId = 1
  let palette: DustPalette | null = null

  const notify = () => {
    for (const listener of listeners) listener()
  }

  const resolveParent = (entry: Entry) => {
    if (entry.parentResolved) return
    entry.parentResolved = true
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

  const measureEntry = (entry: Entry): DustSurfaceMeasure | null => {
    const { element } = entry
    if (!visible(element)) return null
    const box = element.getBoundingClientRect()
    if (box.width === 0 && box.height === 0) return null
    resolveParent(entry)
    // Radii follow the breakpoint (a sheet rounds its top, a modal every corner), so they are
    // re-read whenever the box changes size rather than on every frame.
    const sizeKey = `${box.width}x${box.height}`
    if (entry.radiiFor !== sizeKey && typeof getComputedStyle === 'function') {
      const style = getComputedStyle(element)
      entry.radii = [
        radiusPx(style.borderTopLeftRadius),
        radiusPx(style.borderTopRightRadius),
        radiusPx(style.borderBottomRightRadius),
        radiusPx(style.borderBottomLeftRadius),
      ]
      entry.radiiFor = sizeKey
    }
    return {
      rect: { x: box.left, y: box.top, width: box.width, height: box.height, radii: entry.radii },
      hovered: matches(element, ':hover'),
      pressed: matches(element, ':active'),
      focused: matches(element, ':focus-visible, :focus-within'),
      disabled: matches(element, ':disabled, [aria-disabled="true"]'),
    }
  }

  const reportEntry = (entry: Entry, readout: DustReadout) => {
    const element = entry.element as Element & { style?: CSSStyleDeclaration }
    const content = Math.round(readout.content * 1000) / 1000
    if (content !== entry.lastContent) {
      entry.lastContent = content
      element.style?.setProperty(DUST_CONTENT_PROPERTY, String(content))
    }
    if (readout.phase !== entry.lastPhase) {
      entry.lastPhase = readout.phase
      element.setAttribute(DUST_PHASE_ATTRIBUTE, readout.phase)
    }
  }

  const declined = (id: number): boolean => {
    if (hosts.size === 0) return true
    const verdicts = claims.get(id)
    if (!verdicts) return false
    for (const host of hosts) if (verdicts.get(host) !== false) return false
    return true
  }

  return {
    surfaces() {
      return [...entries.values()].map((entry) => entry.record)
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
      }
      return palette
    },

    attachHost() {
      const host: DustHost = {
        claim(id, drawn) {
          let verdicts = claims.get(id)
          if (verdicts?.get(host) === drawn) return
          if (!verdicts) {
            verdicts = new Map()
            claims.set(id, verdicts)
          }
          verdicts.set(host, drawn)
          notify()
        },
        release() {
          hosts.delete(host)
          for (const [id, verdicts] of claims) {
            verdicts.delete(host)
            if (verdicts.size === 0) claims.delete(id)
          }
          notify()
        },
      }
      hosts.add(host)
      notify()
      return host
    },

    add(element, kind, options = {}) {
      const id = nextId++
      const entry: Entry = {
        element,
        radii: [0, 0, 0, 0],
        radiiFor: '',
        parentResolved: false,
        lastPhase: null,
        lastContent: -1,
        record: {
          id,
          kind,
          scrim: options.scrim ?? false,
          primary: options.primary ?? false,
          parentId: null,
          leaving: false,
          measure: () => measureEntry(entry),
          report: (readout) => reportEntry(entry, readout),
        },
      }
      entries.set(id, entry)
      byElement.set(element, entry)
      notify()
      return {
        id,
        element,
        setLeaving(leaving) {
          const { record } = entry
          if (leaving === record.leaving) return
          record.leaving = leaving
          notify()
        },
        remove() {
          if (!entries.delete(id)) return
          if (byElement.get(element) === entry) byElement.delete(element)
          claims.delete(id)
          element.removeAttribute(DUST_PHASE_ATTRIBUTE)
          ;(element as Element & { style?: CSSStyleDeclaration }).style?.removeProperty(
            DUST_CONTENT_PROPERTY,
          )
          notify()
        },
      }
    },

    hosted() {
      return hosts.size > 0
    },

    material(id) {
      return declined(id) ? 'css' : 'canvas'
    },

    drawn(id) {
      const verdicts = claims.get(id)
      if (!verdicts) return false
      for (const host of hosts) if (verdicts.get(host) === true) return true
      return false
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
