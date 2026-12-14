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
 * The host also says, per surface, whether it is drawing it. A surface a host has claimed gives up
 * its CSS body and stipple (`data-dust="canvas"`); one no host draws — the design showcase, a lost
 * GPU device, a surface outside the canvas — keeps the CSS form, so the material still reads
 * without a canvas behind it.
 *
 * The shape of `surfaces()`, `palette()` and `attachHost()` is the renderer's port
 * (`DustChromeSource` in `@cosimosi/3d-renderer`), mirrored rather than imported.
 */

export type DustSurfaceKind =
  'panel' | 'popover' | 'toast' | 'tooltip' | 'button-contained' | 'button-outlined'

export interface DustSurfaceRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** Corner radii in px: top-left, top-right, bottom-right, bottom-left. */
  readonly radii: readonly [number, number, number, number]
}

export interface DustSurfaceRecord {
  readonly id: number
  readonly kind: DustSurfaceKind
  readonly scrim: boolean
  readonly enteredAt: number
  readonly leftAt: number | null
  measure(): DustSurfaceRect | null
}

export interface DustSurfaceHandle {
  readonly id: number
  /** The surface has started to go; the points scatter from here. Reopening clears it. */
  setLeaving(leaving: boolean): void
  remove(): void
}

export interface DustHost {
  claim(id: number, drawn: boolean): void
  release(): void
}

export interface DustPalette {
  readonly specular: string
  readonly depth: string
  readonly tints: readonly string[]
}

export interface DustRegistry {
  surfaces(): readonly DustSurfaceRecord[]
  palette(): DustPalette
  attachHost(): DustHost
  add(element: Element, kind: DustSurfaceKind, options?: { scrim?: boolean }): DustSurfaceHandle
  /** Whether some host is drawing this surface right now. */
  drawn(id: number): boolean
  /** Fires when the set of surfaces or their drawn state changes. */
  subscribe(listener: () => void): () => void
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())

interface Entry {
  readonly record: Mutable
  readonly element: Element
  radii: [number, number, number, number]
  radiiFor: string
}

interface Mutable {
  readonly id: number
  readonly kind: DustSurfaceKind
  readonly scrim: boolean
  readonly enteredAt: number
  leftAt: number | null
  measure(): DustSurfaceRect | null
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

export function createDustRegistry(): DustRegistry {
  const entries = new Map<number, Entry>()
  const claims = new Map<number, Set<DustHost>>()
  const listeners = new Set<() => void>()
  let nextId = 1
  let palette: DustPalette | null = null

  const notify = () => {
    for (const listener of listeners) listener()
  }

  const measureEntry = (entry: Entry): DustSurfaceRect | null => {
    const { element } = entry
    if (!element.isConnected) return null
    // A surface a host has hidden (a HUD control kept out of the way of a sheet) still has a box;
    // its dust must go with it, so hidden means no box here.
    if (typeof element.checkVisibility === 'function' && !element.checkVisibility()) return null
    const box = element.getBoundingClientRect()
    if (box.width === 0 && box.height === 0) return null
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
    return { x: box.left, y: box.top, width: box.width, height: box.height, radii: entry.radii }
  }

  return {
    surfaces() {
      return [...entries.values()].map((entry) => entry.record)
    },

    palette() {
      if (palette) return palette
      const specular = oklchToRnColor(tokens.color.specular)
      const depth = oklchToRnColor(tokens.color.depth)
      // Mostly the lit colour, with a few points carrying a trace of each accent — the theme's
      // own colours, never the sky's (UI-34 stays whole).
      palette = {
        specular,
        depth,
        tints: [
          specular,
          mixHex(specular, oklchToRnColor(tokens.color.primary), 0.35),
          mixHex(specular, oklchToRnColor(tokens.color.tertiary), 0.35),
          mixHex(specular, oklchToRnColor(tokens.color.warning), 0.3),
        ],
      }
      return palette
    },

    attachHost() {
      const host: DustHost = {
        claim(id, drawn) {
          const holders = claims.get(id)
          const had = holders?.has(host) ?? false
          if (drawn === had) return
          if (drawn) {
            if (holders) holders.add(host)
            else claims.set(id, new Set([host]))
          } else if (holders) {
            holders.delete(host)
            if (holders.size === 0) claims.delete(id)
          }
          notify()
        },
        release() {
          let changed = false
          for (const [id, holders] of claims) {
            if (!holders.delete(host)) continue
            changed = true
            if (holders.size === 0) claims.delete(id)
          }
          if (changed) notify()
        },
      }
      return host
    },

    add(element, kind, options = {}) {
      const id = nextId++
      const entry: Entry = {
        element,
        radii: [0, 0, 0, 0],
        radiiFor: '',
        record: {
          id,
          kind,
          scrim: options.scrim ?? false,
          enteredAt: now(),
          leftAt: null,
          measure: () => measureEntry(entry),
        },
      }
      entries.set(id, entry)
      notify()
      return {
        id,
        setLeaving(leaving) {
          const { record } = entry
          if (leaving === (record.leftAt !== null)) return
          record.leftAt = leaving ? now() : null
          notify()
        },
        remove() {
          if (!entries.delete(id)) return
          claims.delete(id)
          notify()
        },
      }
    },

    drawn(id) {
      return (claims.get(id)?.size ?? 0) > 0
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
