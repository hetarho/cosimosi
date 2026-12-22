import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { cameraPosition, cross, float, positionGeometry, uniform, varying } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, attributeVec3Node } from '../tsl.ts'
import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'
import {
  NO_WEB_LIGHTS,
  buildWebPointGrid,
  createWebLightingPass,
  type WebLights,
} from './web-light.ts'

// The hairline of the web: every strand segment a camera-facing ribbon, batched into one draw the way
// the filament ribbon is — but billboarded in the vertex stage rather than on the CPU, because its
// endpoints never move. Each corner carries its own endpoint, the segment's direction and which side
// it sits on; the vertex stage crosses the direction with the view ray and pushes the corner out by a
// width that never drops under a pixel. One attribute, the colour, is the lighting pass's to rewrite.
//
// It is the opposite of a filament on purpose (VIS-31): colourless and far dimmer than the dimmest
// synapse, as thin as a line can be drawn, with no shimmer and no width of its own to read as strength.
//
// A strand's ends fade out over its last share, so a ribbon never shows a square end where it meets a
// knot (the fade lands inside the knot's dust) or where the web thins away — in the fragment stage,
// off one more component of the edge attribute: no extra draw, no second pipeline.

/** Vertex attribute names — the contract between the geometry below and the material. */
export const WEB_HAIRLINE_DIR = 'aWebDir'
/** (side ∓1 across the ribbon, along 0→1 between the segment's ends, run 0→1 along the whole strand). */
export const WEB_HAIRLINE_EDGE = 'aWebEdge'
export const WEB_HAIRLINE_COLOR = 'aWebColor'

/** Half-width in physical pixels: a hairline, a shade over one pixel across. */
export const HAIRLINE_HALF_PIXELS = 0.65
/** Floor in world units, so a near segment is never thinner than a thread. */
export const HAIRLINE_MIN_HALF_WIDTH = 0.012
/** The line's light at its centre relative to its colour; the rims fall to nothing. */
export const HAIRLINE_GAIN = 0.55
/**
 * The widest the line may be drawn, in world units, before its light thins with the width it
 * borrowed: the dust's own law (VIS-31 keeps the line fainter than the dust at every depth).
 * HAIRLINE_HALF_PIXELS × 100 × pixelScale, for a 1000-physical-pixel-tall viewport at a 55° vertical
 * field of view (pixelScale = 2·tan(27.5°) / 1000 ≈ 0.00104113), so the knee sits 100 units out.
 */
export const HAIRLINE_LIGHT_HALF_WIDTH = 0.0676737
/** Share of a strand's run over which each end fades from nothing to full. */
export const HAIRLINE_END_FADE = 0.1

export interface WebHairlineSegments {
  /** Per segment: ax ay az bx by bz (stride 6). */
  readonly segments: Float32Array
  /** Segment midpoints, interleaved xyz — what the lighting pass measures against. */
  readonly midpoints: Float32Array
  /** Static dimming per segment, 0..1. */
  readonly dims: Float32Array
  /**
   * Where each segment runs along its strand (stride 2: at a, at b; 0 and 1 are the strand's ends).
   * Omitted, every segment is a whole strand and fades at both of its own ends.
   */
  readonly spans?: Float32Array
  readonly count: number
}

export interface WebHairlineProps {
  readonly hairline: WebHairlineSegments
  /** The unlit colour, linear RGB. */
  readonly base: readonly [number, number, number]
  readonly litGain: number
  readonly litLift: number
  readonly lights?: WebLights
  readonly positions?: CoordinateBufferRef
}

interface WebHairlineMaterialOptions {
  /** World units per physical pixel at unit distance, from the host's projection. */
  readonly pixelScale: unknown
}

// Package-internal construction seam for the test to hold the stage contract against.
export function createWebHairlineMaterial({ pixelScale }: WebHairlineMaterialOptions) {
  const mat = new THREE.MeshBasicNodeMaterial()
  mat.transparent = true
  mat.blending = THREE.AdditiveBlending
  mat.depthWrite = false
  mat.depthTest = false
  mat.side = THREE.DoubleSide
  mat.forceSinglePass = true

  const dir = attributeVec3Node(WEB_HAIRLINE_DIR)
  const edge = attributeVec3Node(WEB_HAIRLINE_EDGE)
  const color = attributeVec3Node(WEB_HAIRLINE_COLOR)
  const side = edge.x
  const along = edge.y
  const run = edge.z

  // Face the ribbon toward the eye from the segment's midpoint (the filament ribbon's own maths),
  // then push this corner out across the segment by the hairline's half-width at its distance.
  const mid = positionGeometry.sub(dir.mul(along.sub(0.5)))
  const view = cameraPosition.sub(mid)
  const perp = cross(dir, view)
  const across = perp.div(perp.length().max(1e-6))
  const distance = cameraPosition.sub(positionGeometry).length()
  const halfWidth = asFloatNode(pixelScale)
    .mul(distance)
    .mul(float(HAIRLINE_HALF_PIXELS))
    .max(float(HAIRLINE_MIN_HALF_WIDTH))
  mat.positionNode = positionGeometry.add(across.mul(halfWidth.mul(side)))
  // hairlineDepthLight, from the distance and half-width above: past the knee the far web recedes.
  const kept = float(HAIRLINE_LIGHT_HALF_WIDTH).div(halfWidth).min(1)
  const depthLight = varying(kept.mul(kept))

  const lit = varying(color)
  const span = varying(side)
  const strandRun = varying(run)
  const profile = float(1).sub(span.mul(span)).clamp(0, 1)
  // Tuck both ends: nothing at the knot, full a tenth of the strand in.
  const endFade = strandRun.min(float(1).sub(strandRun)).smoothstep(0, HAIRLINE_END_FADE)
  mat.colorNode = lit.mul(profile).mul(endFade).mul(float(HAIRLINE_GAIN)).mul(depthLight)
  return mat
}

/** The half-width the material draws at `distance`: never under a thread, never under the pixels. */
function drawnHalfWidth(distance: number, pixelScale: number): number {
  return Math.max(pixelScale * distance * HAIRLINE_HALF_PIXELS, HAIRLINE_MIN_HALF_WIDTH)
}

/**
 * The share of its light a hairline keeps at `distance`: whole while drawn no wider than
 * HAIRLINE_LIGHT_HALF_WIDTH, then falling with the square of the width it borrowed beyond that.
 */
export function hairlineDepthLight(distance: number, pixelScale: number): number {
  const kept = Math.min(1, HAIRLINE_LIGHT_HALF_WIDTH / drawnHalfWidth(distance, pixelScale))
  return kept * kept
}

/** Four corners per segment in the fixed order a(-1) · a(+1) · b(-1) · b(+1), two triangles each. */
export function createWebHairlineGeometry(hairline: WebHairlineSegments) {
  const count = Math.max(0, Math.min(hairline.count, Math.floor(hairline.segments.length / 6)))
  const positions = new Float32Array(count * 4 * 3)
  const dirs = new Float32Array(count * 4 * 3)
  const edges = new Float32Array(count * 4 * 3)
  const index = new Uint32Array(count * 6)
  const spans = hairline.spans
  for (let s = 0; s < count; s++) {
    const ax = hairline.segments[s * 6] ?? 0
    const ay = hairline.segments[s * 6 + 1] ?? 0
    const az = hairline.segments[s * 6 + 2] ?? 0
    const bx = hairline.segments[s * 6 + 3] ?? 0
    const by = hairline.segments[s * 6 + 4] ?? 0
    const bz = hairline.segments[s * 6 + 5] ?? 0
    for (let corner = 0; corner < 4; corner++) {
      const v = s * 4 + corner
      const atB = corner >= 2
      positions[v * 3] = atB ? bx : ax
      positions[v * 3 + 1] = atB ? by : ay
      positions[v * 3 + 2] = atB ? bz : az
      dirs[v * 3] = bx - ax
      dirs[v * 3 + 1] = by - ay
      dirs[v * 3 + 2] = bz - az
      edges[v * 3] = corner % 2 === 0 ? -1 : 1
      edges[v * 3 + 1] = atB ? 1 : 0
      edges[v * 3 + 2] = spans ? (spans[s * 2 + (atB ? 1 : 0)] ?? (atB ? 1 : 0)) : atB ? 1 : 0
    }
    const base = s * 4
    index.set([base, base + 1, base + 2, base + 2, base + 1, base + 3], s * 6)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute(WEB_HAIRLINE_DIR, new THREE.BufferAttribute(dirs, 3))
  geometry.setAttribute(WEB_HAIRLINE_EDGE, new THREE.BufferAttribute(edges, 3))
  const colors = new THREE.BufferAttribute(new Float32Array(Math.max(1, count) * 4 * 3), 3)
  colors.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(WEB_HAIRLINE_COLOR, colors)
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.setDrawRange(0, count * 6)
  geometry.computeBoundingSphere()
  return geometry
}

// Shared R3F layer: the hairline of an unlit web, lit where its lights are. Ambience: no depth,
// behind every real body (renderOrder -1), invisible to picking, hidden at zero segments (VIS-30).
export function WebHairline({
  hairline,
  base,
  litGain,
  litLift,
  lights = NO_WEB_LIGHTS,
  positions,
}: WebHairlineProps) {
  const uPixelScale = useMemo(() => uniform(0), [])
  const geometry = useMemo(() => createWebHairlineGeometry(hairline), [hairline])
  const material = useMemo(
    () => createWebHairlineMaterial({ pixelScale: uPixelScale }),
    [uPixelScale],
  )
  const segmentCount = geometry.drawRange.count / 6
  const mesh = useMemo(() => {
    const object = new THREE.Mesh(geometry, material)
    object.frustumCulled = false
    object.raycast = () => {}
    object.renderOrder = -1
    object.visible = false
    return object
  }, [geometry, material])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const pass = useMemo(() => {
    const colors = geometry.getAttribute(WEB_HAIRLINE_COLOR) as THREE.BufferAttribute
    return createWebLightingPass({
      grid: buildWebPointGrid(hairline.midpoints, segmentCount),
      points: hairline.midpoints,
      dims: hairline.dims,
      count: segmentCount,
      base,
      litGain,
      litLift,
      repeat: 4,
      out: colors.array as Float32Array,
    })
  }, [geometry, hairline, segmentCount, base, litGain, litLift])

  useFrame((state, delta) => {
    if (segmentCount <= 0) {
      mesh.visible = false
      return
    }
    const height = state.size.height * state.viewport.dpr
    uPixelScale.value =
      height > 0 ? 2 / (height * (state.camera.projectionMatrix.elements[5] ?? 1)) : 0
    const buffer = positions?.current ?? null
    const version = positions?.version ?? Number.NaN
    if (pass(lights, buffer, version, delta)) {
      const colors = geometry.getAttribute(WEB_HAIRLINE_COLOR) as THREE.BufferAttribute
      colors.needsUpdate = true
    }
    mesh.visible = true
  })

  if (segmentCount <= 0) return null
  return <primitive object={mesh} />
}
