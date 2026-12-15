import * as THREE from 'three/webgpu'

import { RENDERING } from '../../tuning.ts'

// A 1D palette ramp baked from the universe's emotions, sampled by the sky recipes. An emotion's
// weight buys it AREA and nothing else: its band's WIDTH is proportional to its share, so the primary
// feeling claims the most sky, while every band carries its colour at the same full depth. A faint
// feeling is a narrow stripe of its true colour, never a washed-out one — a colour diluted toward the
// night loses the hue that identifies it, which is the one thing a palette exists to carry. A shared
// exposure ceiling keeps the enclosing full-frame body below bloom-heavy white; it applies equally to
// every emotion and does not tighten as the count grows.
//
// The logical bands keep their exact widths. Only colour storage and lookup need to account for the
// finite number of texels in the ramp.

export interface GradientStop {
  /** Emotion color — `#rrggbb`, `#rgb`, or 0xRRGGBB. */
  readonly color: string | number
  /** Raw (unnormalized) share; normalized across all stops. */
  readonly weight: number
}

const GRADIENT_WIDTH = 256

/** The bare night the sky is made of where no emotion reaches (`#0a0a12`). */
const NIGHT_BASE: readonly [number, number, number] = [10, 10, 18]

/** Normalized shares for a set of stops, primary-first — the band widths, and the only thing an
 *  emotion's weight decides. Shared with `emotionRampCenters` so the ramp and any recipe reading it
 *  agree on the layout by construction. */
function normalizedShares(stops: readonly GradientStop[]): number[] {
  const total = stops.reduce((sum, s) => sum + Math.max(s.weight, 0), 0)
  return stops.map((s) =>
    total > 0 ? Math.max(s.weight, 0) / total : 1 / Math.max(stops.length, 1),
  )
}

/** Logical midpoints of the weight-sized bands, in [0, 1]. */
export function emotionRampCenters(stops: readonly GradientStop[]): number[] {
  return bandCenters(normalizedShares(stops))
}

export function bandCenters(shares: readonly number[]): number[] {
  const centers: number[] = []
  let acc = 0
  for (const share of shares) {
    centers.push(acc + share / 2)
    acc += share
  }
  return centers
}

/**
 * The descending emotion distribution can put several midpoints beyond the last texel centre.
 * Work backwards, reserving a texel only while a midpoint lies past the last free centre. Once
 * one fits, the remaining bands are wider and their linear lookups cannot reach a reserved texel.
 * Authored ramps in other orders keep their original layout.
 */
export function rampPins(weights: readonly number[]) {
  const count = weights.length
  const pins: { index: number; texel: number; center: number }[] = []
  if (count < 2 || count > GRADIENT_WIDTH) return pins

  // Match SkySphere's six-place material key on repaint, before the field renormalizes its weights.
  // Keep slots for rounded zeros too. The same material can receive a tiny positive share there.
  const keyed = weights.map((w) => Number(w.toFixed(6)))
  if (keyed.some((w, i) => w < 0 || (i > 0 && w > keyed[i - 1]))) return pins
  const sum = keyed.reduce((a, b) => a + b, 0)
  if (sum <= 0) return pins

  let tail = 0
  for (let index = count - 1; index >= 0; index--) {
    const share = keyed[index] / sum
    const texel = GRADIENT_WIDTH - count + index
    const center = (texel + 0.5) / GRADIENT_WIDTH
    if (1 - tail - share / 2 <= center) break
    pins.push({ index, texel, center })
    tail += share
  }
  return pins
}

/** Parse a hex color (string or number) to sRGB bytes [0..255]. */
function toRgb(color: string | number): [number, number, number] {
  if (typeof color === 'number') {
    return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff]
  }
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex
  const int = Number.parseInt(full, 16)
  if (!Number.isFinite(int) || full.length !== 6) return [10, 10, 18]
  return [(int >> 16) & 0xff, (int >> 8) & 0xff, int & 0xff]
}

/** Each stop's colour after the palette exposure, as sRGB bytes. */
function exposedColors(stops: readonly GradientStop[]): [number, number, number][] {
  // The palette is a full-frame light source and is bloomed with the rest of the scene, so it carries
  // one exposure ceiling. It is the SAME ceiling for every emotion — weight buys area, never depth —
  // and it does not tighten with the count, which would collapse a many-emotion sky toward the night.
  const paletteExposure = RENDERING.emotionSkyExposure
  return stops.map((s) => {
    const c = toRgb(s.color)
    return [
      NIGHT_BASE[0] + (c[0] - NIGHT_BASE[0]) * paletteExposure,
      NIGHT_BASE[1] + (c[1] - NIGHT_BASE[1]) * paletteExposure,
      NIGHT_BASE[2] + (c[2] - NIGHT_BASE[2]) * paletteExposure,
    ]
  })
}

function rampColorAt(
  rgb: readonly (readonly [number, number, number])[],
  centers: readonly number[],
  t: number,
): [number, number, number] {
  let [r, g, b] = NIGHT_BASE as [number, number, number]
  if (rgb.length === 1) {
    ;[r, g, b] = rgb[0] ?? [r, g, b]
  } else if (rgb.length > 1) {
    if (t <= (centers[0] ?? 0)) {
      ;[r, g, b] = rgb[0] ?? [r, g, b]
    } else if (t >= (centers[centers.length - 1] ?? 1)) {
      ;[r, g, b] = rgb[rgb.length - 1] ?? [r, g, b]
    } else {
      let i = 0
      while (i < centers.length - 1 && t > (centers[i + 1] ?? 1)) i++
      const c0 = rgb[i] ?? [r, g, b]
      const c1 = rgb[i + 1] ?? c0
      const span = Math.max((centers[i + 1] ?? 1) - (centers[i] ?? 0), 1e-4)
      const f = (t - (centers[i] ?? 0)) / span
      const s = f * f * (3 - 2 * f) // smoothstep
      r = c0[0] + (c1[0] - c0[0]) * s
      g = c0[1] + (c1[1] - c0[1]) * s
      b = c0[2] + (c1[2] - c0[2]) * s
    }
  }
  return [r, g, b]
}

/** The ramp's colour at `t` ∈ [0, 1] as sRGB in [0, 1], without a texture — the pure counterpart of
 *  `sampleRamp` for CPU sampling (VIS-53). Ignores the edge-texel pins, which only move a band that is
 *  narrower than a texel. */
export function emotionRampColorOf(
  stops: readonly GradientStop[],
  t: number,
): [number, number, number] {
  const [r, g, b] = rampColorAt(exposedColors(stops), emotionRampCenters(stops), t)
  return [r / 255, g / 255, b / 255]
}

/** Fill the ramp bytes from the emotion stops (weight-sized bands, priority-deep colors, smooth blend). */
export function updateEmotionGradientTexture(
  texture: THREE.DataTexture,
  stops: readonly GradientStop[],
): void {
  const data = texture.image.data as Uint8ClampedArray | Uint8Array
  const rgb = exposedColors(stops)
  const shares = normalizedShares(stops)
  const centers = bandCenters(shares)

  for (let x = 0; x < GRADIENT_WIDTH; x++) {
    const [r, g, b] = rampColorAt(rgb, centers, (x + 0.5) / GRADIENT_WIDTH)
    const o = x * 4
    data[o] = Math.round(r)
    data[o + 1] = Math.round(g)
    data[o + 2] = Math.round(b)
    data[o + 3] = 255
  }
  // Paint the edge last. True zeros must still read its original value even when a later tiny
  // positive share rounds to the same key and needs its own colour at the edge.
  for (const { index, texel } of rampPins(shares).reverse()) {
    if (shares[index] === 0) data.copyWithin(texel * 4, -4)
    else data.set(rgb[index].map(Math.round), texel * 4)
  }
  texture.needsUpdate = true
}

/**
 * Build the ramp texture (linear-filtered, clamped) and fill it from the stops. With no stops it is
 * the bare night — the state the sky is in before a universe's emotions reach it, and the reason the
 * texture can be allocated without knowing them.
 */
export function buildEmotionGradientTexture(
  stops: readonly GradientStop[] = [],
): THREE.DataTexture {
  const texture = new THREE.DataTexture(
    new Uint8Array(GRADIENT_WIDTH * 4),
    GRADIENT_WIDTH,
    1,
    THREE.RGBAFormat,
  )
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  updateEmotionGradientTexture(texture, stops)
  return texture
}
