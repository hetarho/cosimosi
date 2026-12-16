import { useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  attribute,
  float,
  mix,
  positionGeometry,
  select,
  uniform,
  varying,
  vec2,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, asVec2Node, asVec3Node, asVec4Node } from '../tsl.ts'

import {
  DUST_BODY_STRIDE,
  DUST_POINT_STRIDE,
  DUST_SEAT,
  DustChromeRoster,
  DustChromeSim,
  type DustChromeSource,
} from './dust-chrome.ts'
import { dustViewportHosts } from './dust-viewport-hosts.ts'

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
  /**
   * Draw the points alone: no body quad under a surface and no scrim quad over the page. The
   * shared host above a page's content draws this way, since the face and the dim there are the
   * DOM's (UI-67). A viewport canvas that draws the full pass holds its place in
   * `dustViewportHosts` while mounted; a points-only one never does.
   */
  readonly pointsOnly?: boolean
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
const BODY_FALLOFF = 'dustBodyFalloff'
const BODY_LIFT = 'dustBodyLift'

/** The core alpha at which a point's seat is whole; a mote still fading in or in flight carries a
 *  fainter one, so a scattered cloud never reads as dark specks. */
const SEAT_PRESENCE = 0.4

/** `#rrggbb` → 0..1 channels, left in the display encoding: this pass writes to the canvas as-is. */
function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

const viewportUniform = () => uniform(new THREE.Vector2(1, 1))
type ViewportUniform = ReturnType<typeof viewportUniform>
const colorUniform = () => uniform(new THREE.Vector3(0, 0, 0))
type ColorUniform = ReturnType<typeof colorUniform>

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
  return geometry
}

function overlayMaterial(): THREE.NodeMaterial {
  const material = new THREE.NodeMaterial()
  material.transparent = true
  material.depthTest = false
  material.depthWrite = false
  material.blending = THREE.NormalBlending
  material.side = THREE.DoubleSide
  // These are flat quads. Drawing back faces in a second transparent pass adds no coverage.
  material.forceSinglePass = true
  material.toneMapped = false
  return material
}

/**
 * One point: a disc whose edge falls off over `soft` pixels — a pixel or so when seated, several
 * while it is still in flight, which is what reads as the dust sharpening as it gathers. A seated
 * point's radius, softness and alpha already carry the band's depth (`BAND_DEPTH`), so the shader
 * draws a stray out on the sky side larger and softer with no extra input. Under the
 * core sits its seat, a `depth` disc with a per-point reach, composited in the same fragment so
 * the seam reads as a light core on a dark ring over any sky (UI-65). A glint carries a wider,
 * fainter halo on top of both.
 */
function pointMaterial(viewport: ViewportUniform, depth: ColorUniform): THREE.NodeMaterial {
  const material = overlayMaterial()
  const point = varying(asVec4Node(attribute(POINT_ATTRIBUTE, 'vec4')))
  const falloff = varying(asVec2Node(attribute(SOFT_ATTRIBUTE, 'vec2')))
  const soft = falloff.x
  const tint = varying(asVec3Node(attribute(TINT_ATTRIBUTE, 'vec3')))
  const glow = varying(asFloatNode(attribute(GLOW_ATTRIBUTE, 'float')))
  const radius = point.z
  const haloReach = radius.mul(2).add(1.5).mul(glow)
  const seatEdge = radius.add(falloff.y)
  // Core, seat and halo overlap. Empty slots inside the active range collapse to a degenerate quad.
  const half = select(point.w.greaterThan(0), seatEdge.add(soft).max(haloReach), 0)
  const offset = varying(positionGeometry.xy.mul(half))
  material.vertexNode = screenQuad(viewport, point.xy.add(offset))
  const distance = offset.length()
  const core = distance.smoothstep(radius.sub(soft), radius.add(soft)).oneMinus().mul(point.w)
  const seatCover = distance.smoothstep(seatEdge.sub(soft), seatEdge.add(soft)).oneMinus()
  const presence = point.w.div(SEAT_PRESENCE).min(1)
  const seat = seatCover.mul(presence).mul(DUST_SEAT.alpha)
  const halo = distance.div(haloReach.max(0.001)).smoothstep(0, 1).oneMinus()
  const haloWeight = halo.mul(halo).mul(0.22).mul(glow).mul(point.w)
  // The core over its seat, then the halo over both: plain "over", so the colour runs from the
  // depth to the tint by the core's coverage.
  const under = seat.mul(core.oneMinus())
  const seated = core.add(under)
  const seatedColor = mix(depth, tint, core.div(seated.max(0.0001)))
  const alpha = haloWeight.add(seated.mul(haloWeight.oneMinus()))
  const colour = mix(seatedColor, tint, haloWeight.div(alpha.max(0.0001)))
  material.fragmentNode = vec4(colour, alpha.min(float(1)))
  return material
}

/**
 * The body: the dark reading backing (every visible grain on the edge is a point instance) and,
 * on the same quad grown by its reach, its lift: the `depth` cast below it at its distance step
 * (UI-42), drawn only where the body itself thins out.
 */
function bodyMaterial(viewport: ViewportUniform, depth: ColorUniform) {
  const material = overlayMaterial()
  const rect = varying(asVec4Node(attribute(BODY_RECT, 'vec4')))
  const radii = varying(asVec4Node(attribute(BODY_RADII, 'vec4')))
  const tint = varying(asVec4Node(attribute(BODY_TINT, 'vec4')))
  const falloff = varying(asVec2Node(attribute(BODY_FALLOFF, 'vec2')))
  const lift = varying(asVec4Node(attribute(BODY_LIFT, 'vec4')))
  const feather = falloff.x
  const margin = falloff.y
  const liftY = lift.x
  const liftBlur = lift.y
  const liftAlpha = lift.z
  const half = rect.zw.mul(0.5)
  const centre = rect.xy.add(half)
  const reach = feather.add(margin).max(liftY.add(liftBlur))
  const local = varying(positionGeometry.xy.mul(half.add(reach)))
  material.vertexNode = screenQuad(viewport, centre.add(local))
  // The corner this pixel belongs to picks its radius; y grows downward, so "bottom" is +y.
  const right = local.x.greaterThan(0)
  const bottom = local.y.greaterThan(0)
  const radius = select(right, select(bottom, radii.z, radii.y), select(bottom, radii.w, radii.x))
  const rounded = (p: THREE.Node<'vec2'>) => {
    const q = p.abs().sub(half).add(radius)
    return q.max(0).length().add(q.x.max(q.y).min(0)).sub(radius)
  }
  const signed = rounded(local)
  const cover = signed.sub(margin).smoothstep(feather.mul(-0.5), feather).oneMinus()
  // A box-shadow's blur is two standard deviations; this falloff spans the same reach.
  const cast = rounded(local.sub(vec2(0, liftY)))
  const shade = cast.smoothstep(liftBlur.mul(-0.5), liftBlur).oneMinus().mul(liftAlpha)
  const body = tint.w.mul(cover)
  const under = shade.mul(body.oneMinus())
  const alpha = body.add(under)
  material.fragmentNode = vec4(mix(depth, tint.xyz, body.div(alpha.max(0.0001))), alpha)
  return material
}

// Reuse one span per buffer. Three consumes the list after an update but may leave it on the
// initial upload or a skipped draw. The span includes any newly vacated slots below the last one.
function prefix(buffer: THREE.InstancedBufferAttribute | THREE.InstancedInterleavedBuffer) {
  const range = { start: 0, count: 0 }
  return (count: number) => {
    range.count = count
    buffer.clearUpdateRanges()
    buffer.updateRanges.push(range)
    buffer.needsUpdate = true
  }
}

function createPass(source: DustChromeSource, pointsOnly: boolean) {
  const sim = new DustChromeSim(undefined, undefined, { pointsOnly })
  const palette = source.palette()
  const glint = channels(palette.glint)
  const dust = palette.dust.length > 0 ? palette.dust.map(channels) : [glint]
  const depthChannels = channels(palette.depth)
  sim.setBodyColor(...depthChannels)
  sim.setChromeColors({
    dust,
    well: palette.well ? channels(palette.well) : null,
    rim: dust[Math.min(1, dust.length - 1)]!,
    glint,
    danger: palette.danger ? channels(palette.danger) : null,
    success: palette.success ? channels(palette.success) : null,
    warning: palette.warning ? channels(palette.warning) : null,
    secondary: palette.secondary ? channels(palette.secondary) : null,
    tertiary: palette.tertiary ? channels(palette.tertiary) : null,
    neutral: palette.neutral ? channels(palette.neutral) : null,
  })
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const viewport = viewportUniform()
  const depth = colorUniform()
  depth.value.set(...depthChannels)
  const pointGeometry = instancedQuad()
  const pointAttribute = new THREE.InstancedBufferAttribute(sim.points, DUST_POINT_STRIDE)
  const softAttribute = new THREE.InstancedBufferAttribute(sim.falloff, 2)
  const tintAttribute = new THREE.InstancedBufferAttribute(sim.tints, 3)
  pointAttribute.setUsage(THREE.DynamicDrawUsage)
  softAttribute.setUsage(THREE.DynamicDrawUsage)
  // Three uploads DynamicDrawUsage on every draw even without a new version. Request an upload
  // for tints explicitly when the simulation changes them, or a longer prefix is needed.
  tintAttribute.setUsage(THREE.StreamDrawUsage)
  pointGeometry.setAttribute(POINT_ATTRIBUTE, pointAttribute)
  pointGeometry.setAttribute(SOFT_ATTRIBUTE, softAttribute)
  pointGeometry.setAttribute(TINT_ATTRIBUTE, tintAttribute)
  pointGeometry.setAttribute(
    GLOW_ATTRIBUTE,
    new THREE.InstancedBufferAttribute(new Float32Array(sim.glint), 1),
  )
  const points = new THREE.Mesh(pointGeometry, pointMaterial(viewport, depth))
  points.frustumCulled = false
  points.renderOrder = 1

  // The simulation already writes each body in GPU order. All five views share that one upload.
  const bodyGeometry = instancedQuad()
  const body = new THREE.InstancedInterleavedBuffer(sim.bodies, DUST_BODY_STRIDE)
  body.setUsage(THREE.DynamicDrawUsage)
  bodyGeometry.setAttribute(BODY_RECT, new THREE.InterleavedBufferAttribute(body, 4, 0))
  bodyGeometry.setAttribute(BODY_RADII, new THREE.InterleavedBufferAttribute(body, 4, 4))
  bodyGeometry.setAttribute(BODY_TINT, new THREE.InterleavedBufferAttribute(body, 4, 8))
  bodyGeometry.setAttribute(BODY_FALLOFF, new THREE.InterleavedBufferAttribute(body, 2, 12))
  bodyGeometry.setAttribute(BODY_LIFT, new THREE.InterleavedBufferAttribute(body, 4, 14))
  const bodies = new THREE.Mesh(bodyGeometry, bodyMaterial(viewport, depth))
  bodies.frustumCulled = false
  bodies.renderOrder = 0
  scene.add(bodies, points)

  const uploadPoints = prefix(pointAttribute)
  const uploadSoft = prefix(softAttribute)
  const uploadTint = prefix(tintAttribute)
  const uploadBodies = prefix(body)
  let tintVersion = -1
  let tintCount = 0
  return {
    sim,
    pointsOnly,
    /** Something from an earlier frame is still on a canvas only this pass clears. */
    painted: false,
    roster: new DustChromeRoster(),
    gatherOf: (id: number) => sim.readout(id)?.gather ?? null,
    box: { left: 0, top: 0, width: 0, height: 0 },
    pointer: { x: 0, y: 0 },
    active: false,
    draw(renderer: THREE.WebGPURenderer) {
      viewport.value.set(this.box.width, this.box.height)
      pointGeometry.instanceCount = sim.pointCount
      points.visible = sim.pointCount > 0
      if (points.visible) {
        uploadPoints(sim.pointCount * DUST_POINT_STRIDE)
        uploadSoft(sim.pointCount * 2)
        if (sim.tintVersion !== tintVersion || sim.pointCount > tintCount) {
          uploadTint(sim.pointCount * 3)
          tintVersion = sim.tintVersion
          tintCount = sim.pointCount
        }
      }
      bodyGeometry.instanceCount = sim.bodyCount
      bodies.visible = sim.bodyCount > 0
      if (bodies.visible) uploadBodies(sim.bodyCount * DUST_BODY_STRIDE)

      // Draw straight onto the finished frame, then restore the renderer even on device loss.
      const { toneMapping, outputColorSpace, autoClear } = renderer
      try {
        renderer.toneMapping = THREE.NoToneMapping
        renderer.outputColorSpace = THREE.LinearSRGBColorSpace
        // Over a scene the pass blends onto the finished frame. Points only, the canvas is the
        // pass's alone and nothing else clears it, so each frame starts from transparent.
        renderer.autoClear = pointsOnly
        renderer.render(scene, camera)
      } finally {
        renderer.toneMapping = toneMapping
        renderer.outputColorSpace = outputColorSpace
        renderer.autoClear = autoClear
      }
    },
    dispose() {
      pointGeometry.dispose()
      bodyGeometry.dispose()
      points.material.dispose()
      bodies.material.dispose()
      scene.clear()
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
  pointsOnly = false,
}: DustChromeLayerProps) {
  const renderer = useThree((state) => state.gl) as unknown as THREE.WebGPURenderer
  const size = useThree((state) => state.size)
  const running = useThree((state) => state.frameloop !== 'never')
  const pass = useRef<ReturnType<typeof createPass> | null>(null)
  const claim = useRef<((id: number, drawn: boolean) => void) | null>(null)
  const cursor = useRef({ x: 0, y: 0, present: false })

  // One pass per device and registry, created only by a frame that needs it. A parked canvas
  // retains the same buffers for resume, but relinquishes its claims and all input listeners.
  useLayoutEffect(
    () => () => {
      pass.current?.dispose()
      pass.current = null
    },
    [renderer, source, pointsOnly],
  )

  // Held from mount, running or parked: a viewport canvas behind a hidden tab still owns the page.
  useLayoutEffect(
    () => (coversViewport && !pointsOnly ? dustViewportHosts.hold() : undefined),
    [coversViewport, pointsOnly],
  )

  useLayoutEffect(() => {
    if (!running) return
    pass.current?.roster.resume(source.surfaces())
    // A points-only pass draws no body, so what it claims keeps its CSS face.
    const handle = source.attachHost({ drawsFace: !pointsOnly })
    claim.current = (id, drawn) => handle.claim(id, drawn)
    return () => {
      claim.current = null
      handle.release()
    }
  }, [renderer, source, running, pointsOnly])

  useLayoutEffect(() => {
    if (!running) return
    // Reached through `globalThis` with a local shape rather than the DOM lib: the native entry
    // compiles this file too, and its tsconfig carries no DOM declarations.
    const { window: view, document: page } = globalThis as unknown as {
      window?: PointerSource
      document?: PointerSource
    }
    if (!view || !page) return
    const location = cursor.current
    const move = (event: { clientX: number; clientY: number }) => {
      location.x = event.clientX
      location.y = event.clientY
      location.present = true
    }
    const leave = () => {
      location.present = false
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
      leave()
    }
  }, [running])

  useFrame(() => {
    const reportClaim = claim.current
    if (!reportClaim) return
    const live = source.surfaces()
    // Process the final empty frame to release ghost slots before idling.
    if (!live.length && !pass.current?.active) return
    const now = performance.now()
    const stage = (pass.current ??= createPass(source, pointsOnly))
    const { sim, roster, box, pointer } = stage
    // The native canvas shim has no DOM declarations; a canvas without a box sits at the origin
    // and is as large as the renderer says. The box is read live rather than taken from the
    // renderer's size, which trails a resize by a frame or two — long enough to find a surface
    // "outside" a canvas it never left.
    const element: {
      getBoundingClientRect?: () => { left: number; top: number; width: number; height: number }
    } = renderer.domElement
    const bounds = element.getBoundingClientRect?.()
    box.left = bounds?.left ?? 0
    box.top = bounds?.top ?? 0
    box.width = bounds && bounds.width > 0 ? bounds.width : size.width
    box.height = bounds && bounds.height > 0 ? bounds.height : size.height
    const list = roster.frame(live, box, coversViewport, now, reportClaim, stage.gatherOf)
    stage.active = live.length > 0 || list.length > 0
    const location = cursor.current
    pointer.x = location.x - box.left
    pointer.y = location.y - box.top
    sim.step(list, now, reducedMotion, box, location.present ? pointer : null)

    // Each surface drawn this frame hears where it is, so its content can follow the dust. One
    // that is only a ghost here is not told: the registry has already reset it for its return.
    for (const surface of live) {
      if (!roster.drawn.has(surface.id)) continue
      const readout = sim.readout(surface.id, reducedMotion)
      if (readout) surface.report(readout)
    }
    const stepped = performance.now()

    dustChromeStats.points = sim.pointCount
    dustChromeStats.slots = sim.slotsInUse
    dustChromeStats.bodies = sim.bodyCount
    dustChromeStats.surfaces = list.length
    dustChromeStats.stepMs = stepped - now

    if (sim.pointCount === 0 && sim.bodyCount === 0) {
      dustChromeStats.submitMs = 0
      if (stage.pointsOnly && stage.painted) {
        renderer.clear()
        stage.painted = false
      }
      return
    }

    stage.draw(renderer)
    stage.painted = stage.pointsOnly
    dustChromeStats.submitMs = performance.now() - stepped
  }, 2)

  return null
}
