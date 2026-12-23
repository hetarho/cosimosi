import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  cameraPosition,
  dot,
  float,
  fract,
  mix,
  positionGeometry,
  pow,
  sin,
  uniform,
  uv,
  varying,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, asVec3Node, attributeFloatNode, attributeVec3Node } from '../tsl.ts'
import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'
import {
  NO_WEB_LIGHTS,
  createWebLightingPass,
  webPointGridOf,
  type WebLights,
} from './web-light.ts'

// The dust of the web: every grain a camera-facing quad, one instanced draw for all of them. The
// grain's centre, size, softness and twinkle seed ride instanced attributes written once; its colour
// is the one attribute the lighting pass rewrites. The billboard basis and the pixel scale are two
// uniforms the host refreshes per frame, so the vertex stage needs no matrix per instance and no
// per-frame CPU pass over the grains.
//
// A grain that would fall under a pixel and a half is drawn at that size instead and dimmed by the
// area it lacks, so the far web is a faint dust rather than a shimmer of dropped pixels.

/** Instance attribute names — the contract between the geometry below and the material. */
export const WEB_DUST_CENTER = 'aWebCenter'
export const WEB_DUST_SIZE = 'aWebSize'
export const WEB_DUST_SOFT = 'aWebSoft'
export const WEB_DUST_SEED = 'aWebSeed'
export const WEB_DUST_COLOR = 'aWebColor'

// Grain profiles, minimum screen footprint and twinkle bands.
const DUST_EDGE_POWER = 1.6
const GLOW_EDGE_POWER = 4.5
const MIN_GRAIN_PIXELS = 1.5
const BREATH_RATE_MIN = 0.5
const BREATH_RATE_SPREAD = 1.6
const BREATH_DEPTH = 0.55
const BREATH_SHARPNESS = 2.2
/** A knot has a gentler pulse than a grain. */
const GLOW_BREATH_DEPTH = 0.18
const GLOW_PEAK = 0.45
const HASH_STRETCH = 12.9898
const HASH_GAIN = 43758.5453
const TAU = Math.PI * 2
/** The salts each grain's twinkle draws from, one independent hash per band. */
const TWINKLE_SALT = { rate: 23.1, phase: 11.7 } as const

export interface WebDustPoints {
  /** Interleaved xyz (stride 3). */
  readonly positions: Float32Array
  /** World radius per grain. */
  readonly sizes: Float32Array
  /** 0 hard dust … 1 soft glow. */
  readonly softness: Float32Array
  /** 0..1 twinkle seed per grain. */
  readonly seeds: Float32Array
  /** Static dimming per grain, 0..1. */
  readonly dims: Float32Array
  readonly count: number
}

export interface WebDustProps {
  readonly points: WebDustPoints
  /** The unlit colour, linear RGB. */
  readonly base: readonly [number, number, number]
  readonly litGain: number
  readonly litLift: number
  /** The lights, by live coordinate-buffer slot; omit for an unlit web. */
  readonly lights?: WebLights
  /** The live coordinate buffer the lights sit in; omit when there are no lights. */
  readonly positions?: CoordinateBufferRef
  /**
   * A per-grain multiplier the host swaps at run time (a knot a neuron has woken from goes out), by
   * grain index; omit for none. A new array re-shades on that frame.
   */
  readonly mask?: Float32Array
  /** Multiplies the twinkle clock: 1 is the universe's own pace. */
  readonly paceScale?: number
  /** Holds the twinkle on one frame. */
  readonly reducedMotion?: boolean
}

function seedHash(seed: ReturnType<typeof attributeFloatNode>, salt: number) {
  return fract(sin(seed.mul(HASH_STRETCH).add(salt)).mul(HASH_GAIN))
}

function cpuSeedHash(seed: number, salt: number): number {
  const value = Math.sin(seed * HASH_STRETCH + salt) * HASH_GAIN
  return value - Math.floor(value)
}

/**
 * The twinkle scalar a grain with twinkle seed `seed` and softness `softness` carries at `time`, on the
 * CPU at double precision: the same expression the material builds, before the grain's own profile,
 * its colour and its pixel-floor attenuation. Lets the web's light be measured without a GPU — the
 * material's colour is `colour × webDustGlow × profile`, and the glow never exceeds 1.
 */
export function webDustGlow(seed: number, time: number, softness = 0): number {
  const rate = cpuSeedHash(seed, TWINKLE_SALT.rate) * BREATH_RATE_SPREAD + BREATH_RATE_MIN
  const phase = cpuSeedHash(seed, TWINKLE_SALT.phase) * TAU
  const breath = Math.sin(time * rate + phase) * 0.5 + 0.5
  const depth = BREATH_DEPTH + (GLOW_BREATH_DEPTH - BREATH_DEPTH) * softness
  const glow = breath ** BREATH_SHARPNESS * depth + (1 - depth)
  const peak = 1 + (GLOW_PEAK - 1) * softness
  return glow * peak
}

interface WebDustMaterialOptions {
  readonly time: unknown
  readonly right: unknown
  readonly up: unknown
  /** World units per physical pixel at unit distance, from the host's projection. */
  readonly pixelScale: unknown
}

// Package-internal construction seam, so the stage contract can be held by a test: everything per
// grain is read from attributes in the vertex stage and crosses to the fragment stage as varyings.
export function createWebDustMaterial({ time, right, up, pixelScale }: WebDustMaterialOptions) {
  const mat = new THREE.MeshBasicNodeMaterial()
  mat.transparent = true
  mat.blending = THREE.AdditiveBlending
  mat.depthWrite = false
  mat.depthTest = false
  mat.side = THREE.DoubleSide
  mat.forceSinglePass = true

  const center = attributeVec3Node(WEB_DUST_CENTER)
  const size = attributeFloatNode(WEB_DUST_SIZE)
  const soft = attributeFloatNode(WEB_DUST_SOFT)
  const seed = attributeFloatNode(WEB_DUST_SEED)
  const color = attributeVec3Node(WEB_DUST_COLOR)
  const t = asFloatNode(time)

  // Never below a pixel and a half across: the grain grows to that and its light shrinks with the
  // area it borrowed, so a far grain fades rather than flickering in and out of a pixel.
  const distance = cameraPosition.sub(center).length()
  const floor = asFloatNode(pixelScale).mul(distance).mul(float(MIN_GRAIN_PIXELS))
  const drawn = size.max(floor)
  const borrowed = size.div(drawn)
  const attenuation = borrowed.mul(borrowed)

  // Each grain on its own clock: the knot glow uses a shallower pulse than strand dust.
  const rate = seedHash(seed, TWINKLE_SALT.rate).mul(BREATH_RATE_SPREAD).add(BREATH_RATE_MIN)
  const phase = seedHash(seed, TWINKLE_SALT.phase).mul(TAU)
  const breath = sin(t.mul(rate).add(phase)).mul(0.5).add(0.5)
  const depth = mix(float(BREATH_DEPTH), float(GLOW_BREATH_DEPTH), soft)
  const glow = pow(breath, float(BREATH_SHARPNESS)).mul(depth).add(float(1).sub(depth))
  const peak = mix(float(1), float(GLOW_PEAK), soft)
  const lit = varying(color.mul(glow).mul(attenuation).mul(peak))
  const softness = varying(soft)

  mat.positionNode = center
    .add(asVec3Node(right).mul(positionGeometry.x.mul(drawn)))
    .add(asVec3Node(up).mul(positionGeometry.y.mul(drawn)))

  // The grain's profile is a disc on the quad’s UV, softer at the rim of a knot.
  const q = uv().sub(0.5).mul(2)
  const edge = float(1).sub(dot(q, q)).clamp(0, 1)
  const power = mix(float(DUST_EDGE_POWER), float(GLOW_EDGE_POWER), softness)
  mat.colorNode = lit.mul(pow(edge, power))
  return mat
}

// The grains' extent is a walk over every grain of input that never changes, and the layer remounts
// over the same points each time the outer scene returns: measured once per points object.
const heldReaches = new WeakMap<WebDustPoints, number>()

/** How far the first `count` grains reach from the origin, each by its centre plus its radius. */
function webDustReach(points: WebDustPoints, count: number): number {
  const held = heldReaches.get(points)
  if (held !== undefined) return held
  let reach = 0
  for (let i = 0; i < count; i++) {
    const x = points.positions[i * 3] ?? 0
    const y = points.positions[i * 3 + 1] ?? 0
    const z = points.positions[i * 3 + 2] ?? 0
    reach = Math.max(reach, Math.hypot(x, y, z) + (points.sizes[i] ?? 0))
  }
  heldReaches.set(points, reach)
  return reach
}

/** One quad per grain, with the per-grain attributes; the colour attribute is the pass's to rewrite. */
export function createWebDustGeometry(points: WebDustPoints) {
  const quad = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex(quad.getIndex())
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  const count = Math.max(0, Math.min(points.count, Math.floor(points.positions.length / 3)))
  geometry.instanceCount = count
  geometry.setAttribute(
    WEB_DUST_CENTER,
    new THREE.InstancedBufferAttribute(points.positions.slice(0, count * 3), 3),
  )
  geometry.setAttribute(
    WEB_DUST_SIZE,
    new THREE.InstancedBufferAttribute(points.sizes.slice(0, count), 1),
  )
  geometry.setAttribute(
    WEB_DUST_SOFT,
    new THREE.InstancedBufferAttribute(points.softness.slice(0, count), 1),
  )
  geometry.setAttribute(
    WEB_DUST_SEED,
    new THREE.InstancedBufferAttribute(points.seeds.slice(0, count), 1),
  )
  const colors = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3), 3)
  colors.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(WEB_DUST_COLOR, colors)
  // Computed from the unit quad, the bounds would be a one-unit ball at the origin; the mesh is never
  // frustum-culled, but anything else reading the bounds gets the grains' real extent.
  const reach = webDustReach(points, count)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach)
  return geometry
}

/** Camera basis in world space: the columns of the camera's world matrix. */
export function writeCameraBasis(
  camera: THREE.Camera,
  right: { value: THREE.Vector3 },
  up: { value: THREE.Vector3 },
) {
  const e = camera.matrixWorld.elements
  right.value.set(e[0] ?? 1, e[1] ?? 0, e[2] ?? 0).normalize()
  up.value.set(e[4] ?? 0, e[5] ?? 1, e[6] ?? 0).normalize()
}

// Shared R3F layer: the dust of an unlit web, lit where its lights are. Ambience: neither tests nor
// writes depth, draws behind every real body (renderOrder -1), and is invisible to picking.
export function WebDust({
  points,
  base,
  litGain,
  litLift,
  lights = NO_WEB_LIGHTS,
  positions,
  mask,
  paceScale = 1,
  reducedMotion = false,
}: WebDustProps) {
  const uTime = useMemo(() => uniform(0), [])
  const uRight = useMemo(() => uniform(new THREE.Vector3(1, 0, 0)), [])
  const uUp = useMemo(() => uniform(new THREE.Vector3(0, 1, 0)), [])
  const uPixelScale = useMemo(() => uniform(0), [])

  const geometry = useMemo(() => createWebDustGeometry(points), [points])
  const material = useMemo(
    () => createWebDustMaterial({ time: uTime, right: uRight, up: uUp, pixelScale: uPixelScale }),
    [uTime, uRight, uUp, uPixelScale],
  )
  const mesh = useMemo(() => {
    const object = new THREE.Mesh(geometry, material)
    object.frustumCulled = false
    object.raycast = () => {}
    object.renderOrder = -1
    // Sized to its live count and hidden at zero (VIS-30): an empty instanced draw inside the post
    // pass is what wedges the device.
    object.visible = false
    return object
  }, [geometry, material])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const pass = useMemo(() => {
    const colors = geometry.getAttribute(WEB_DUST_COLOR) as THREE.InstancedBufferAttribute
    const count = geometry.instanceCount
    return createWebLightingPass({
      grid: webPointGridOf(points, points.positions, count),
      points: points.positions,
      dims: points.dims,
      count,
      base,
      litGain,
      litLift,
      repeat: 1,
      out: colors.array as Float32Array,
    })
  }, [geometry, points, base, litGain, litLift])
  const pace = Number.isFinite(paceScale) && paceScale > 0 ? paceScale : 1

  const frozen = useRef(false)
  useFrame((state, delta) => {
    if (geometry.instanceCount <= 0) {
      mesh.visible = false
      return
    }
    writeCameraBasis(state.camera, uRight, uUp)
    const height = state.size.height * state.viewport.dpr
    uPixelScale.value =
      height > 0 ? 2 / (height * (state.camera.projectionMatrix.elements[5] ?? 1)) : 0
    if (reducedMotion) {
      if (!frozen.current) {
        uTime.value = REDUCED_MOTION_FROZEN_TIME
        frozen.current = true
      }
    } else {
      frozen.current = false
      uTime.value += delta * pace
    }
    const buffer = positions?.current ?? null
    const version = positions?.version ?? Number.NaN
    if (pass(lights, buffer, version, delta, mask)) {
      const colors = geometry.getAttribute(WEB_DUST_COLOR) as THREE.InstancedBufferAttribute
      colors.needsUpdate = true
    }
    mesh.visible = true
  })

  if (geometry.instanceCount <= 0) return null
  return <primitive object={mesh} />
}
