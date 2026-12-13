// The ribbon contract: what the FatLineLayer and a filament body have to agree on. The layer owns
// the batched camera-facing ribbon geometry, and a body only supplies the material that reads it, so
// the vertex attribute names, the corner layout and the pixel-padding math live on the layer's side
// of the seam. A body imports this; the layer never imports a body.
import type * as THREE from 'three/webgpu'

/** Per-vertex ribbon color (vec3) = emotion-neutral filament tint × brightness; filled by the layer. */
export const FILAMENT_VERTEX_COLOR = 'aFilamentColor'
/**
 * Per-vertex ribbon frame (vec3) — `(side, along, phase)`: `side` is ∓1 across the ribbon's width,
 * `along` 0→1 between its two endpoints, `phase` a per-edge shimmer offset. Static geometry data
 * written once by the FatLineLayer, so the strand costs no per-frame work beyond its endpoints.
 */
export const FILAMENT_VERTEX_EDGE = 'aFilamentEdge'

/** The physical half-width, independent of any padding needed to reach the next pixel. */
export const FILAMENT_VERTEX_WIDTH = 'aFilamentWidth'

// Only the built-in material compensates for a padded ribbon. A custom
// material still sees its exact geometry even when it shares the body id.
const pixelScales = new WeakMap<THREE.Material, { value: number }>()

/** A body that compensates for a padded ribbon hands the layer the uniform it reads the scale from. */
export function registerFilamentPixelScale(material: THREE.Material, scale: { value: number }) {
  pixelScales.set(material, scale)
}

export function filamentPixelScale(material: THREE.Material) {
  return pixelScales.get(material)
}

// A pixel can receive light from up to half a pixel beyond the rim. Retire
// this margin continuously as the physical radius approaches one pixel.
export function filamentRasterRadius(width: number, pixel: number): number {
  return width > 0 ? width + Math.min(pixel * 0.5, Math.max(0, 2 * (pixel - width))) : 0
}

/**
 * Build the static ribbon frame for `capacity` edges — 4 vertices each, in the FatLineLayer's fixed
 * corner order: a(-1) · a(+1) · b(-1) · b(+1). The body and the layer have to agree on this layout
 * exactly (a swapped corner would put the cord's bright centre line on a rim), so the one array that
 * encodes it lives here beside the attribute name it fills.
 */
export function buildFilamentFrame(capacity: number): Float32Array {
  const frame = new Float32Array(Math.max(0, capacity) * 4 * 3)
  for (let edge = 0; edge < capacity; edge++) {
    // A scattered 0..1 per edge slot, so neighbouring strands never pulse in unison. Deterministic
    // (the fract-sin hash the star field twinkles on), so web and mobile shimmer identically.
    const phase = Math.abs(Math.sin(edge * 12.9898) * 43758.5453) % 1
    for (let corner = 0; corner < 4; corner++) {
      const offset = (edge * 4 + corner) * 3
      frame[offset] = corner % 2 === 0 ? -1 : 1
      frame[offset + 1] = corner < 2 ? 0 : 1
      frame[offset + 2] = phase
    }
  }
  return frame
}
