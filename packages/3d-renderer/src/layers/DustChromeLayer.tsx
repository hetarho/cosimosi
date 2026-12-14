import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { attribute, positionGeometry, select, uniform, varying, vec2, vec4 } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, asVec3Node, asVec4Node } from '../tsl.ts'

import {
  DUST_BODY_STRIDE,
  DUST_LEAVE_MS,
  DUST_POINT_STRIDE,
  DustChromeSim,
  type DustChromeHost,
  type DustChromeRect,
  type DustChromeSource,
  type DustFrameSurface,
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

const POINT_ATTRIBUTE = 'dustPoint'
const TINT_ATTRIBUTE = 'dustTint'
const BODY_RECT = 'dustBodyRect'
const BODY_RADII = 'dustBodyRadii'
const BODY_TINT = 'dustBodyTint'
const BODY_FEATHER = 'dustBodyFeather'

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

/** One soft point: a disc whose edge falls off over about a pixel and a half. */
function pointMaterial(viewport: ViewportUniform): THREE.NodeMaterial {
  const material = overlayMaterial()
  const point = varying(asVec4Node(attribute(POINT_ATTRIBUTE, 'vec4')))
  const tint = varying(asVec3Node(attribute(TINT_ATTRIBUTE, 'vec3')))
  const half = point.z.add(1.5)
  const offset = varying(positionGeometry.xy.mul(half))
  material.vertexNode = screenQuad(viewport, point.xy.add(offset))
  const distance = offset.length()
  const disc = distance.smoothstep(point.z.sub(0.7), point.z.add(0.9)).oneMinus()
  material.fragmentNode = vec4(tint, point.w.mul(disc))
  return material
}

/** The soft dark body: a rounded box whose edge is feathered over a few pixels, like a blur. */
function bodyMaterial(viewport: ViewportUniform): THREE.NodeMaterial {
  const material = overlayMaterial()
  const rect = varying(asVec4Node(attribute(BODY_RECT, 'vec4')))
  const radii = varying(asVec4Node(attribute(BODY_RADII, 'vec4')))
  const tint = varying(asVec4Node(attribute(BODY_TINT, 'vec4')))
  const feather = varying(asFloatNode(attribute(BODY_FEATHER, 'float')))
  const half = rect.zw.mul(0.5)
  const centre = rect.xy.add(half)
  const local = varying(positionGeometry.xy.mul(half.add(feather)))
  material.vertexNode = screenQuad(viewport, centre.add(local))
  // The corner this pixel belongs to picks its radius; y grows downward, so "bottom" is +y.
  const right = local.x.greaterThan(0)
  const bottom = local.y.greaterThan(0)
  const radius = select(right, select(bottom, radii.z, radii.y), select(bottom, radii.w, radii.x))
  const q = local.abs().sub(half).add(radius)
  const outside = q.max(0).length()
  const inside = q.x.max(q.y).min(0)
  const signed = outside.add(inside).sub(radius)
  const cover = signed.smoothstep(feather.mul(-0.5), feather).oneMinus()
  material.fragmentNode = vec4(tint.xyz, tint.w.mul(cover))
  return material
}

interface Resources {
  readonly scene: THREE.Scene
  readonly camera: THREE.OrthographicCamera
  readonly viewport: ViewportUniform
  readonly points: THREE.Mesh
  readonly pointGeometry: THREE.InstancedBufferGeometry
  readonly pointAttribute: THREE.InstancedBufferAttribute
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

  const pointGeometry = instancedQuad()
  const pointAttribute = new THREE.InstancedBufferAttribute(sim.points, DUST_POINT_STRIDE)
  pointAttribute.setUsage(THREE.DynamicDrawUsage)
  pointGeometry.setAttribute(POINT_ATTRIBUTE, pointAttribute)
  pointGeometry.setAttribute(
    TINT_ATTRIBUTE,
    new THREE.InstancedBufferAttribute(new Float32Array(sim.capacity * 3), 3),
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
  ]
  const bodyAttributes = [
    new THREE.InstancedBufferAttribute(bodyScratch[0]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[1]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[2]!, 4),
    new THREE.InstancedBufferAttribute(bodyScratch[3]!, 1),
  ]
  for (const attributeNode of bodyAttributes) attributeNode.setUsage(THREE.DynamicDrawUsage)
  bodyGeometry.setAttribute(BODY_RECT, bodyAttributes[0]!)
  bodyGeometry.setAttribute(BODY_RADII, bodyAttributes[1]!)
  bodyGeometry.setAttribute(BODY_TINT, bodyAttributes[2]!)
  bodyGeometry.setAttribute(BODY_FEATHER, bodyAttributes[3]!)
  bodyGeometry.instanceCount = 0
  const bodies = new THREE.Mesh(bodyGeometry, bodyMaterial(viewport))
  bodies.frustumCulled = false
  bodies.renderOrder = 0

  scene.add(bodies, points)
  return {
    scene,
    camera,
    viewport,
    points,
    pointGeometry,
    pointAttribute,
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

/** A surface the DOM has dropped, kept just long enough to scatter from where it was. */
interface Ghost {
  readonly surface: DustFrameSurface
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
 * Each frame it reads the registry, measures every open surface, tells the registry which ones it
 * is drawing (those fully inside its canvas — the design system paints the CSS form on the rest),
 * steps the simulation and uploads the two attribute arrays. A closed surface is kept as a ghost
 * for the length of the scatter, at the last box it had, because the DOM drops it before the
 * points are done leaving.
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

  const host = useRef<DustChromeHost | null>(null)
  useEffect(() => {
    const handle = source.attachHost()
    host.current = handle
    return () => {
      handle.release()
      host.current = null
    }
  }, [source])

  useEffect(() => {
    const palette = source.palette()
    const [r, g, b] = channels(palette.depth)
    sim.setBodyColor(r, g, b)
    const tints = palette.tints.length > 0 ? palette.tints : [palette.specular]
    const tintArray = resources.pointGeometry.getAttribute(TINT_ATTRIBUTE) as THREE.BufferAttribute
    for (let slot = 0; slot < sim.capacity; slot++) {
      const [tr, tg, tb] = channels(tints[sim.tintIndex[slot]! % tints.length]!)
      tintArray.setXYZ(slot, tr, tg, tb)
    }
    tintArray.needsUpdate = true
  }, [resources, sim, source])

  const ghosts = useRef(new Map<number, Ghost>())
  // The last frame each surface was drawn at, so one that goes can scatter from where it was.
  const last = useRef(new Map<number, DustFrameSurface>())
  const frame = useRef<DustFrameSurface[]>([])

  useFrame(() => {
    const now = performance.now()
    // The native canvas shim has no DOM declarations; a canvas without a box sits at the origin.
    const element: { getBoundingClientRect?: () => { left: number; top: number } } =
      renderer.domElement
    const canvas = element.getBoundingClientRect?.() ?? { left: 0, top: 0 }
    const width = size.width
    const height = size.height
    const list = frame.current
    list.length = 0
    const present = new Set<number>()

    for (const surface of source.surfaces()) {
      present.add(surface.id)
      // A surface on its way out holds the box it had: the DOM may be sliding it away.
      const measured = surface.leftAt === null ? surface.measure() : null
      const rect = measured
        ? ({
            x: measured.x - canvas.left,
            y: measured.y - canvas.top,
            width: measured.width,
            height: measured.height,
            radii: measured.radii,
          } satisfies DustChromeRect)
        : last.current.get(surface.id)?.rect
      if (!rect) {
        host.current?.claim(surface.id, false)
        last.current.delete(surface.id)
        continue
      }
      const inside =
        rect.x >= -1 &&
        rect.y >= -1 &&
        rect.x + rect.width <= width + 1 &&
        rect.y + rect.height <= height + 1 &&
        (coversViewport || !surface.scrim)
      host.current?.claim(surface.id, inside)
      if (!inside) {
        last.current.delete(surface.id)
        continue
      }
      const item: DustFrameSurface = {
        id: surface.id,
        kind: surface.kind,
        scrim: surface.scrim && coversViewport,
        enteredAt: surface.enteredAt,
        leftAt: surface.leftAt,
        rect,
      }
      last.current.set(surface.id, item)
      list.push(item)
    }

    // Anything drawn before and gone now scatters from where it was.
    for (const [id, was] of last.current) {
      if (present.has(id) || ghosts.current.has(id)) continue
      ghosts.current.set(id, {
        surface: { ...was, scrim: false, leftAt: was.leftAt ?? now },
      })
    }
    for (const [id, ghost] of ghosts.current) {
      if (now - (ghost.surface.leftAt ?? now) > DUST_LEAVE_MS + 40) {
        ghosts.current.delete(id)
        last.current.delete(id)
        continue
      }
      list.push(ghost.surface)
    }

    sim.step(list, now, reducedMotion, { width, height })

    const { pointGeometry, pointAttribute, bodyGeometry, bodyAttributes, bodyScratch, viewport } =
      resources
    viewport.value.set(width, height)

    pointGeometry.instanceCount = sim.pointCount
    pointAttribute.needsUpdate = true
    resources.points.visible = sim.pointCount > 0

    for (let i = 0; i < sim.bodyCount; i++) {
      const base = i * DUST_BODY_STRIDE
      bodyScratch[0]!.set(sim.bodies.subarray(base, base + 4), i * 4)
      bodyScratch[1]!.set(sim.bodies.subarray(base + 4, base + 8), i * 4)
      bodyScratch[2]!.set(sim.bodies.subarray(base + 8, base + 12), i * 4)
      bodyScratch[3]![i] = sim.bodies[base + 12]!
    }
    bodyGeometry.instanceCount = sim.bodyCount
    for (const attributeNode of bodyAttributes) attributeNode.needsUpdate = true
    resources.bodies.visible = sim.bodyCount > 0

    if (sim.pointCount === 0 && sim.bodyCount === 0) return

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
  }, 2)

  return null
}
