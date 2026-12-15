import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  attribute,
  mix,
  positionGeometry,
  select,
  step,
  uniform,
  varying,
  vec2,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, asVec3Node, asVec4Node } from '../tsl.ts'

import {
  DUST_BODY_STRIDE,
  DUST_POINT_STRIDE,
  DustChromeRoster,
  DustChromeSim,
  type DustChromeHost,
  type DustChromeSource,
  type DustPointer,
} from './dust-chrome.ts'

export interface DustChromeLayerProps {
  /** The design system's surface registry, handed in at the web app boundary. */
  readonly source: DustChromeSource
  readonly reducedMotion?: boolean
  /**
   * Whether this canvas fills the viewport. Only such a host dims the sky under a surface that
   * interrupts; a canvas that is one specimen on a page draws the surfaces inside it and leaves
   * the scrim to the DOM.
   */
  readonly coversViewport?: boolean
}

/** What the pass cost on the last frame, for a diagnostics readout; the layer writes it, no one
 *  else does. `stepMs` is the simulation on the CPU, `submitMs` the attribute upload and the
 *  render call (the GPU's own time is not in it — the call returns before the GPU is done). */
export const dustChromeStats = {
  points: 0,
  slots: 0,
  bodies: 0,
  surfaces: 0,
  stepMs: 0,
  submitMs: 0,
}

const POINT_ATTRIBUTE = 'dustPoint'
const SOFT_ATTRIBUTE = 'dustSoft'
const TINT_ATTRIBUTE = 'dustTint'
const GLOW_ATTRIBUTE = 'dustGlow'
const BODY_RECT = 'dustBodyRect'
const BODY_RADII = 'dustBodyRadii'
const BODY_TINT = 'dustBodyTint'
const BODY_FEATHER = 'dustBodyFeather'
const BODY_RIM = 'dustBodyRim'
const BODY_EDGE = 'dustBodyEdge'

/** The size of one grain of a seated rim, in CSS px. */
const RIM_GRAIN_PX = 2
/** How far a grain may sit off the rim's centre line, in px: packed by hand, not ruled. */
const RIM_JITTER_PX = 0.5

/** `#rrggbb` → 0..1 channels, left in the display encoding: this pass writes to the canvas as-is. */
function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

const viewportUniform = () => uniform(new THREE.Vector2(1, 1))
type ViewportUniform = ReturnType<typeof viewportUniform>

/** Canvas pixels (y down) → clip space, for a quad that never meets the camera. */
function screenQuad(viewport: ViewportUniform, px: THREE.Node<'vec2'>) {
  const ndcX = px.x.div(viewport.x).mul(2).sub(1)
  const ndcY = px.y.div(viewport.y).mul(-2).add(1)
  return vec4(vec2(ndcX, ndcY), 0, 1)
}

/** A quad per instance, its corners at ±1, read by the two materials below. */
function instancedQuad(): THREE.InstancedBufferGeometry {
  const plane = new THREE.PlaneGeometry(2, 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex(plane.getIndex())
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  return geometry
}

function overlayMaterial(): THREE.NodeMaterial {
  const material = new THREE.NodeMaterial()
  material.transparent = true
  material.depthTest = false
  material.depthWrite = false
  material.blending = THREE.NormalBlending
  material.side = THREE.DoubleSide
  material.toneMapped = false
  return material
}

/**
 * One point: a disc whose edge falls off over `soft` pixels — a pixel or so when seated, several
 * while it is still in flight, which is what reads as the dust sharpening as it gathers. A glint
 * carries a wider, fainter halo on top of its core.
 */
function pointMaterial(viewport: ViewportUniform): THREE.NodeMaterial {
  const material = overlayMaterial()
  const point = varying(asVec4Node(attribute(POINT_ATTRIBUTE, 'vec4')))
  const soft = varying(asFloatNode(attribute(SOFT_ATTRIBUTE, 'float')))
  const tint = varying(asVec3Node(attribute(TINT_ATTRIBUTE, 'vec3')))
  const glow = varying(asFloatNode(attribute(GLOW_ATTRIBUTE, 'float')))
  const radius = point.z
  const haloReach = radius.mul(2).add(1.5).mul(glow)
  const half = radius.add(soft).add(1).add(haloReach)
  const offset = varying(positionGeometry.xy.mul(half))
  material.vertexNode = screenQuad(viewport, point.xy.add(offset))
  const distance = offset.length()
  const core = distance.smoothstep(radius.sub(soft), radius.add(soft)).oneMinus()
  const halo = distance.div(haloReach.max(0.001)).smoothstep(0, 1).oneMinus()
  const haloWeight = halo.mul(halo).mul(0.22).mul(glow)
  material.fragmentNode = vec4(tint, point.w.mul(core.add(haloWeight)))
  return material
}

/**
 * The body: a rounded box whose edge is feathered over a few pixels, like a blur — and, for the
 * kinds that carry one, the seated rim on its boundary.
 *
 * The rim is dust packed down until it reads as a line. It is drawn here, per pixel, rather than
 * as more points: a field's rim is over a thousand pixels long, and seating a point a pixel along
 * it would take the budget of a whole dialog for one textarea. So the line is cut into grains a
 * couple of pixels across, each with its own strength and its own small offset from the centre
 * line, and a few of them lit toward the glint. It moves with the box (the grains are laid out in
 * the box's own coordinates), it is heavier along the bottom edge by the instance's `baseline`,
 * and its strength, width and how closely the grains match come from the simulation each frame.
 */
function bodyMaterial(viewport: ViewportUniform, glint: ReturnType<typeof glintUniform>) {
  const material = overlayMaterial()
  const rect = varying(asVec4Node(attribute(BODY_RECT, 'vec4')))
  const radii = varying(asVec4Node(attribute(BODY_RADII, 'vec4')))
  const tint = varying(asVec4Node(attribute(BODY_TINT, 'vec4')))
  const feather = varying(asFloatNode(attribute(BODY_FEATHER, 'float')))
  const rim = varying(asVec4Node(attribute(BODY_RIM, 'vec4')))
  // x: half the rim's width · y: baseline · z: margin · w: the weakest grain
  const edge = varying(asVec4Node(attribute(BODY_EDGE, 'vec4')))
  const half = rect.zw.mul(0.5)
  const centre = rect.xy.add(half)
  const local = varying(positionGeometry.xy.mul(half.add(feather).add(edge.z)))
  material.vertexNode = screenQuad(viewport, centre.add(local))
  // The corner this pixel belongs to picks its radius; y grows downward, so "bottom" is +y.
  const right = local.x.greaterThan(0)
  const bottom = local.y.greaterThan(0)
  const radius = select(right, select(bottom, radii.z, radii.y), select(bottom, radii.w, radii.x))
  const q = local.abs().sub(half).add(radius)
  const outside = q.max(0).length()
  const inside = q.x.max(q.y).min(0)
  const signed = outside.add(inside).sub(radius)
  // The body holds its strength out to the margin, so the rim has the dark on both sides.
  const cover = signed.sub(edge.z).smoothstep(feather.mul(-0.5), feather).oneMinus()

  // How much this pixel belongs to the BOTTOM edge: the downward share of the boundary's normal.
  const inCorner = step(0, q.x).mul(step(0, q.y))
  const cornerDown = q.y.max(0).div(outside.max(0.0001))
  const down = mix(step(q.x, q.y), cornerDown, inCorner)
  const downward = down.mul(step(0, local.y))
  const baseline = downward.mul(downward).mul(edge.y)

  // One grain: a cell of the box's own grid, with a strength and an offset drawn from its index.
  const cell = local.div(RIM_GRAIN_PX).floor()
  const strength = cell.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract()
  const offset = cell.dot(vec2(39.3468, 11.1351)).sin().mul(24634.6345).fract()
  const halfWidth = edge.x.mul(baseline.mul(0.6).add(1))
  // Centred half a width inside the boundary, so the rim is the box's own outermost pixels.
  const fromLine = signed
    .add(halfWidth)
    .add(offset.sub(0.5).mul(RIM_JITTER_PX * 2))
    .abs()
  const stroke = fromLine.smoothstep(halfWidth.sub(0.5), halfWidth.add(0.5)).oneMinus()
  const grain = edge.w.add(strength.mul(edge.w.oneMinus()))
  const rimAlpha = rim.w.mul(stroke).mul(grain).mul(baseline.add(1)).clamp(0, 1)
  const lit = strength.smoothstep(0.88, 1).mul(0.5)
  const rimTint = rim.xyz.add(asVec3Node(glint).sub(rim.xyz).mul(lit))

  const bodyAlpha = tint.w.mul(cover).mul(rimAlpha.oneMinus())
  const alpha = rimAlpha.add(bodyAlpha)
  const colour = rimTint.mul(rimAlpha).add(tint.xyz.mul(bodyAlpha)).div(alpha.max(0.0001))
  material.fragmentNode = vec4(colour, alpha)
  return material
}

const glintUniform = () => uniform(new THREE.Vector3(1, 1, 1))

interface Resources {
  readonly scene: THREE.Scene
  readonly camera: THREE.OrthographicCamera
  readonly viewport: ViewportUniform
  readonly glint: ReturnType<typeof glintUniform>
  readonly points: THREE.Mesh
  readonly pointGeometry: THREE.InstancedBufferGeometry
  readonly pointAttribute: THREE.InstancedBufferAttribute
  readonly softAttribute: THREE.InstancedBufferAttribute
  readonly bodies: THREE.Mesh
  readonly bodyGeometry: THREE.InstancedBufferGeometry
  readonly bodyAttributes: readonly THREE.InstancedBufferAttribute[]
  readonly bodyScratch: Float32Array[]
  dispose(): void
}

function createResources(sim: DustChromeSim): Resources {
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const viewport = viewportUniform()
  const glint = glintUniform()

  const pointGeometry = instancedQuad()
  const pointAttribute = new THREE.InstancedBufferAttribute(sim.points, DUST_POINT_STRIDE)
  pointAttribute.setUsage(THREE.DynamicDrawUsage)
  const softAttribute = new THREE.InstancedBufferAttribute(sim.soft, 1)
  softAttribute.setUsage(THREE.DynamicDrawUsage)
  pointGeometry.setAttribute(POINT_ATTRIBUTE, pointAttribute)
  pointGeometry.setAttribute(SOFT_ATTRIBUTE, softAttribute)
  pointGeometry.setAttribute(
    TINT_ATTRIBUTE,
    new THREE.InstancedBufferAttribute(new Float32Array(sim.capacity * 3), 3),
  )
  pointGeometry.setAttribute(
    GLOW_ATTRIBUTE,
    new THREE.InstancedBufferAttribute(new Float32Array(sim.capacity), 1),
  )
  pointGeometry.instanceCount = 0
  const points = new THREE.Mesh(pointGeometry, pointMaterial(viewport))
  points.frustumCulled = false
  points.renderOrder = 1

  const bodyGeometry = instancedQuad()
  const bodyCapacity = sim.bodies.length / DUST_BODY_STRIDE
  const bodyScratch = [
    new Float32Array(bodyCapacity * 4),
    new Float32Array(bodyCapacity * 4),
    new Float32Array(bodyCapacity * 4),
    new Float32Array(bodyCapacity),
    new Float32Array(bodyCapacity * 4),
    new Float32Array(bodyCapacity * 4),
  ]
  const bodyAttributes = [
    new THREE.InstancedBufferAttribute(bodyScratch[0]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[1]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[2]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[3]!, 1),
    new THREE.InstancedBufferAttribute(bodyScratch[4]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[5]!, 4),
  ]
  for (const attributeNode of bodyAttributes) attributeNode.setUsage(THREE.DynamicDrawUsage)
  bodyGeometry.setAttribute(BODY_RECT, bodyAttributes[0]!)
  bodyGeometry.setAttribute(BODY_RADII, bodyAttributes[1]!)
  bodyGeometry.setAttribute(BODY_TINT, bodyAttributes[2]!)
  bodyGeometry.setAttribute(BODY_FEATHER, bodyAttributes[3]!)
  bodyGeometry.setAttribute(BODY_RIM, bodyAttributes[4]!)
  bodyGeometry.setAttribute(BODY_EDGE, bodyAttributes[5]!)
  bodyGeometry.instanceCount = 0
  const bodies = new THREE.Mesh(bodyGeometry, bodyMaterial(viewport, glint))
  bodies.frustumCulled = false
  bodies.renderOrder = 0

  scene.add(bodies, points)
  return {
    scene,
    camera,
    viewport,
    glint,
    points,
    pointGeometry,
    pointAttribute,
    softAttribute,
    bodies,
    bodyGeometry,
    bodyAttributes,
    bodyScratch,
    dispose() {
      pointGeometry.dispose()
      bodyGeometry.dispose()
      ;(points.material as THREE.Material).dispose()
      ;(bodies.material as THREE.Material).dispose()
    },
  }
}

/** As much of `window` / `document` as the pointer tracking needs. */
interface PointerSource {
  addEventListener(
    type: string,
    listener: (event: { clientX: number; clientY: number }) => void,
    options?: { passive: boolean },
  ): void
  removeEventListener(
    type: string,
    listener: (event: { clientX: number; clientY: number }) => void,
  ): void
}

/**
 * The dust chrome's draw: a screen-space pass over the composed frame.
 *
 * Where it sits (VIS-29): after `PostFX` has written the scene and its bloom to the canvas, and
 * before the DOM. It runs as its own render with the clear and the output transform switched off,
 * so it blends straight over the finished picture — the points are never bloomed, never tone
 * mapped, and come out in exactly the colours the design system named. Two instanced draws: the
 * bodies (one quad per surface, plus one per scrim) and the points (one quad per slot, up to the
 * ceiling). Nothing of it goes through the scene graph or the camera.
 *
 * Each frame it reads the registry, decides which surfaces this canvas draws and tells the
 * registry (`DustChromeRoster` — a surface that is closed, or hidden, is kept as a ghost at the
 * last box it had until its scatter is over, because the DOM lets go of it before the points are
 * done leaving), steps the simulation, hands each surface it draws its readout (so the DOM
 * content can follow the dust), and uploads the attribute arrays.
 *
 * The layer is a host only while its canvas is drawing frames: a parked canvas, or one whose
 * renderer is still starting, has no say over any surface, so nothing waits on it unseen.
 */
export function DustChromeLayer({
  source,
  reducedMotion = false,
  coversViewport = true,
}: DustChromeLayerProps) {
  const renderer = useThree((state) => state.gl) as unknown as THREE.WebGPURenderer
  const size = useThree((state) => state.size)
  const sim = useMemo(() => new DustChromeSim(), [])
  const resources = useMemo(() => createResources(sim), [sim])
  useEffect(() => () => resources.dispose(), [resources])

  const roster = useMemo(() => new DustChromeRoster(), [])
  const running = useThree((state) => state.frameloop !== 'never')
  const host = useRef<DustChromeHost | null>(null)
  useEffect(() => {
    if (!running) return
    roster.resume(source.surfaces())
    const handle = source.attachHost()
    host.current = handle
    return () => {
      handle.release()
      host.current = null
    }
  }, [roster, source, running])

  useEffect(() => {
    const palette = source.palette()
    const [r, g, b] = channels(palette.depth)
    sim.setBodyColor(r, g, b)
    const dust = palette.dust.length > 0 ? palette.dust : [palette.glint]
    // The seated rim is the dust a step toward the glint: the middle of the palette's own lifts.
    sim.setChromeColors({
      well: palette.well ? channels(palette.well) : null,
      rim: channels(dust[Math.min(1, dust.length - 1)]!),
      glint: channels(palette.glint),
      danger: palette.danger ? channels(palette.danger) : null,
      success: palette.success ? channels(palette.success) : null,
      secondary: palette.secondary ? channels(palette.secondary) : null,
      tertiary: palette.tertiary ? channels(palette.tertiary) : null,
      neutral: palette.neutral ? channels(palette.neutral) : null,
    })
    resources.glint.value.set(...channels(palette.glint))
    const tintArray = resources.pointGeometry.getAttribute(TINT_ATTRIBUTE) as THREE.BufferAttribute
    const glowArray = resources.pointGeometry.getAttribute(GLOW_ATTRIBUTE) as THREE.BufferAttribute
    const glint = channels(palette.glint)
    for (let slot = 0; slot < sim.capacity; slot++) {
      const [tr, tg, tb] =
        sim.glint[slot] === 1 ? glint : channels(dust[sim.tintIndex[slot]! % dust.length]!)
      tintArray.setXYZ(slot, tr, tg, tb)
      glowArray.setX(slot, sim.glint[slot] === 1 ? 1 : 0)
    }
    tintArray.needsUpdate = true
    glowArray.needsUpdate = true
  }, [resources, sim, source])

  // The pointer in viewport pixels; converted to canvas pixels each frame. The native shim has
  // no window, so the listener is only ever bound where there is one.
  const pointer = useRef<DustPointer | null>(null)
  useEffect(() => {
    // Reached through `globalThis` with a local shape rather than the DOM lib: the native entry
    // compiles this file too, and its tsconfig carries no DOM declarations.
    const { window: view, document: page } = globalThis as unknown as {
      window?: PointerSource
      document?: PointerSource
    }
    if (!view || !page) return
    const move = (event: { clientX: number; clientY: number }) => {
      pointer.current = { x: event.clientX, y: event.clientY }
    }
    const leave = () => {
      pointer.current = null
    }
    view.addEventListener('pointermove', move, { passive: true })
    view.addEventListener('pointerdown', move, { passive: true })
    view.addEventListener('blur', leave)
    page.addEventListener('pointerleave', leave)
    return () => {
      view.removeEventListener('pointermove', move)
      view.removeEventListener('pointerdown', move)
      view.removeEventListener('blur', leave)
      page.removeEventListener('pointerleave', leave)
    }
  }, [])

  useFrame(() => {
    const handle = host.current
    if (!handle) return
    const now = performance.now()
    const started = now
    // The native canvas shim has no DOM declarations; a canvas without a box sits at the origin
    // and is as large as the renderer says. The box is read live rather than taken from the
    // renderer's size, which trails a resize by a frame or two — long enough to find a surface
    // "outside" a canvas it never left.
    const element: {
      getBoundingClientRect?: () => { left: number; top: number; width: number; height: number }
    } = renderer.domElement
    const box = element.getBoundingClientRect?.()
    const left = box?.left ?? 0
    const top = box?.top ?? 0
    const width = box && box.width > 0 ? box.width : size.width
    const height = box && box.height > 0 ? box.height : size.height
    const live = source.surfaces()
    const list = roster.frame(
      live,
      { left, top, width, height },
      coversViewport,
      now,
      (id, drawn) => handle.claim(id, drawn),
      (id) => sim.readout(id)?.gather ?? null,
    )

    const cursor = pointer.current
    sim.step(
      list,
      now,
      reducedMotion,
      { width, height },
      cursor ? { x: cursor.x - left, y: cursor.y - top } : null,
    )

    // Each surface drawn this frame hears where it is, so its content can follow the dust. One
    // that is only a ghost here is not told: the registry has already reset it for its return.
    for (const surface of live) {
      if (!roster.drawn.has(surface.id)) continue
      const readout = sim.readout(surface.id, reducedMotion)
      if (readout) surface.report(readout)
    }
    const stepped = performance.now()

    const {
      pointGeometry,
      pointAttribute,
      softAttribute,
      bodyGeometry,
      bodyAttributes,
      bodyScratch,
      viewport,
    } = resources
    viewport.value.set(width, height)

    pointGeometry.instanceCount = sim.pointCount
    pointAttribute.needsUpdate = true
    softAttribute.needsUpdate = true
    resources.points.visible = sim.pointCount > 0

    for (let i = 0; i < sim.bodyCount; i++) {
      const base = i * DUST_BODY_STRIDE
      bodyScratch[0]!.set(sim.bodies.subarray(base, base + 4), i * 4)
      bodyScratch[1]!.set(sim.bodies.subarray(base + 4, base + 8), i * 4)
      bodyScratch[2]!.set(sim.bodies.subarray(base + 8, base + 12), i * 4)
      bodyScratch[3]![i] = sim.bodies[base + 12]!
      bodyScratch[4]!.set(sim.bodies.subarray(base + 13, base + 17), i * 4)
      bodyScratch[5]!.set(sim.bodies.subarray(base + 17, base + 21), i * 4)
    }
    bodyGeometry.instanceCount = sim.bodyCount
    for (const attributeNode of bodyAttributes) attributeNode.needsUpdate = true
    resources.bodies.visible = sim.bodyCount > 0

    dustChromeStats.points = sim.pointCount
    dustChromeStats.slots = sim.slotsInUse
    dustChromeStats.bodies = sim.bodyCount
    dustChromeStats.surfaces = list.length
    dustChromeStats.stepMs = stepped - started

    if (sim.pointCount === 0 && sim.bodyCount === 0) {
      dustChromeStats.submitMs = 0
      return
    }

    // Straight onto the finished frame: no clear, and no output transform — with tone mapping and
    // the colour space switched off the renderer draws to the canvas directly instead of through
    // its framebuffer pass, which would otherwise replace the picture PostFX just composed.
    const toneMapping = renderer.toneMapping
    const colorSpace = renderer.outputColorSpace
    const autoClear = renderer.autoClear
    renderer.toneMapping = THREE.NoToneMapping
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.autoClear = false
    renderer.render(resources.scene, resources.camera)
    renderer.toneMapping = toneMapping
    renderer.outputColorSpace = colorSpace
    renderer.autoClear = autoClear
    dustChromeStats.submitMs = performance.now() - stepped
  }, 2)

  return null
}
