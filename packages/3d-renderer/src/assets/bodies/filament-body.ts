// Filament body: the synapse fat-line. The look is an additive, per-vertex-colored node
// material; the batched ribbon geometry (camera-facing quads whose half-width = synapse
// strength) is owned by the FatLineLayer, which reads only this material. Additive blending
// makes overlapping filaments glow and — unlike three's Line2 fat-line, whose transparent
// path samples the opaque viewport texture the package's custom PostFX pipeline never exposes
// (WebGPU then rejects the bind group) — needs no viewport texture, so it survives the
// pipeline. Per-filament width feeds the geometry; per-filament brightness feeds this color.
//
// The LOOK is a strand of light, not a flat band: the ribbon's centre line carries the colour and
// both rims fall to nothing, so a thick filament reads as a bright cord and a thin one as a thread.
// Over it runs a slow shimmer that travels INWARD FROM BOTH ENDS — a synapse joins neuron A and
// neuron B, not a from and a to, so nothing may flow one way along it and reads as a direction the
// domain never stored. TSL only (one source → WGSL + GLSL, §3.3).
import { abs, float, mix, positionView, sin, time, uniform, varying } from 'three/tsl'
import * as THREE from 'three/webgpu'

import type { VisualBodySource } from '../../asset-source.ts'
import { asFloatNode, attributeFloatNode, attributeVec3Node } from '../../tsl.ts'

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

// The strand's visual grammar (code, not values.yaml tuning, like the star's seed-form graph):
// how fast the cross-section falls to its rims, and the shimmer's wavelength, speed and depth.
const CORE_FALLOFF = 1.6
const FIBRE_SHARE = 0.32
const HALF_HEIGHT_RADIUS_SQUARED = 1 - Math.pow(0.5, 1 / CORE_FALLOFF)
const CORONA_GAIN = FIBRE_SHARE / HALF_HEIGHT_RADIUS_SQUARED
const SHIMMER_WAVELENGTH = 14
const SHIMMER_SPEED = 1.1
const SHIMMER_DEPTH = 0.18
const TAU = Math.PI * 2

// Half the integral of (1 - s²)^1.6 across [-1, 1]. The odd quintic
// approximates its integral from zero with the same total light, unit
// slope on the axis and zero slope at each rim.
const HALF_AREA = 0.576519879
function integral(side: THREE.Node<'float'>) {
  const x = side.clamp(-1, 1)
  const x2 = x.mul(x)
  return x.mul(
    x2
      .mul(1 - 1.5 * HALF_AREA)
      .add(2.5 * HALF_AREA - 2)
      .mul(x2)
      .add(1),
  )
}

export interface FilamentBodyOptions {
  /** Let the shimmer run; false holds every strand at its own static phase. */
  readonly animate?: boolean
}

// The filament body is a `shader` source: an additive node material read per vertex. The
// FatLineLayer supplies the ribbon geometry and disposes this placeholder geometry.
export function createFilamentBodySource({
  animate = true,
}: FilamentBodyOptions = {}): VisualBodySource {
  return {
    resolve(): THREE.Mesh {
      const material = new THREE.MeshBasicNodeMaterial()
      const frame = attributeVec3Node(FILAMENT_VERTEX_EDGE)
      const pixelScale = uniform(0)
      pixelScales.set(material, pixelScale)
      const width = attributeFloatNode(FILAMENT_VERTEX_WIDTH)
      const pixel = positionView.length().mul(pixelScale)
      // Match filamentRasterRadius in the vertex stage. Interpolate signed
      // distance in original radii so a varying depth cannot bend the axis.
      const margin = pixel.sub(width).mul(2).clamp(0, pixel.mul(0.5))
      const side = varying(frame.x.mul(margin.div(width.max(1e-6)).add(1)))
      const along = frame.y
      const phase = frame.z.mul(float(TAU))

      // The fibre and corona share one unit peak. The corona recovers that
      // share at half height, preserving the perceived width of the strand.
      const radius2 = side.mul(side).min(1)
      const envelope = float(1).sub(radius2).pow(float(CORE_FALLOFF))
      const fibre = radius2.mul(-64).exp2().mul(FIBRE_SHARE)
      const corona = radius2.mul(CORONA_GAIN).add(1 - FIBRE_SHARE)
      // Fade the fine detail as its width approaches one pixel. The full
      // envelope remains on thin ribbons, including during a camera move.
      const sideStep = side.fwidth()
      const unresolved = sideStep.smoothstep(0.1, 0.4)
      const profile = envelope.mul(mix(fibre.add(corona), float(1), unresolved))

      // Integrate along the pixel axis closest to the normal. Consecutive
      // samples share a boundary, so the sum is stable through a slow pan.
      const dx = side.dFdx()
      const dy = side.dFdy()
      const step = abs(dx).max(abs(dy)).max(1e-5)
      const half = step.mul(0.5)
      const coverage = integral(side.add(half))
        .sub(integral(side.sub(half)))
        .div(step)
      const subpixel = dx
        .mul(dx)
        .add(dy.mul(dy))
        .smoothstep(1, 1 / 0.75 ** 2)

      // Distance from the nearer endpoint, so one wave leaves A and B together and meets in the
      // middle: the strand pulses without either end becoming a source.
      const inward = float(0.5).sub(abs(along.sub(float(0.5))))
      const travel = animate ? asFloatNode(time).mul(float(SHIMMER_SPEED)) : float(0)
      const wave = sin(inward.mul(float(SHIMMER_WAVELENGTH)).sub(travel).add(phase))
        .mul(float(0.5))
        .add(float(0.5))
      const shimmer = mix(float(1 - SHIMMER_DEPTH), float(1 + SHIMMER_DEPTH), wave)

      // The projected half-width in along units. Keep a nonempty ramp and
      // leave the middle clear even when the strand points toward the eye.
      const capLength = along.fwidth().div(sideStep.max(1e-5)).clamp(1e-5, 0.25)
      const ramp = inward.smoothstep(capLength.mul(0.2), capLength)
      // Only a resolved shoulder can protrude past the cell. Keep the fibre
      // lit all the way to both endpoints and leave thin threads intact.
      const shoulder = radius2
        .smoothstep(0.2, 0.48)
        .mul(sideStep.smoothstep(0.375, 0.45).oneMinus())
      const endGlow = mix(float(1), ramp, shoulder)

      material.colorNode = attributeVec3Node(FILAMENT_VERTEX_COLOR)
        .mul(mix(profile, coverage, subpixel))
        .mul(shimmer)
        .mul(endGlow)
      material.transparent = true
      material.depthWrite = false
      material.blending = THREE.AdditiveBlending
      // Accept either winding. Flat additive ribbons need no separate back-to-front pass.
      material.side = THREE.DoubleSide
      material.forceSinglePass = true
      return new THREE.Mesh(new THREE.BufferGeometry(), material)
    },
  }
}
