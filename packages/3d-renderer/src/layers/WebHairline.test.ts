import { describe, expect, it } from 'vitest'
import { cameraPosition, positionGeometry, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  HAIRLINE_END_FADE,
  HAIRLINE_GAIN,
  HAIRLINE_HALF_PIXELS,
  HAIRLINE_LIGHT_HALF_WIDTH,
  HAIRLINE_MIN_HALF_WIDTH,
  WEB_HAIRLINE_COLOR,
  WEB_HAIRLINE_DIR,
  WEB_HAIRLINE_EDGE,
  createWebHairlineGeometry,
  createWebHairlineMaterial,
  hairlineDepthLight,
  type WebHairlineSegments,
} from './WebHairline.tsx'

interface NodeLike {
  readonly type?: string
  traverse: (visit: (node: NodeLike) => void) => void
}

function kindsIn(node: unknown): ReadonlySet<string> {
  const kinds = new Set<string>()
  ;(node as NodeLike).traverse((child) => {
    if (child.type !== undefined) kinds.add(child.type)
  })
  return kinds
}

const hairline: WebHairlineSegments = {
  segments: new Float32Array([0, 0, 0, 10, 0, 0, 10, 0, 0, 10, 5, 0]),
  midpoints: new Float32Array([5, 0, 0, 10, 2.5, 0]),
  dims: new Float32Array([1, 0.5]),
  count: 2,
}

describe('web hairline material', () => {
  it('is additive ambience that faces the eye from the vertex stage', () => {
    const material = createWebHairlineMaterial({ pixelScale: uniform(0.002) })
    expect(material.transparent).toBe(true)
    expect(material.blending).toBe(THREE.AdditiveBlending)
    expect(material.depthWrite).toBe(false)
    expect(material.depthTest).toBe(false)
    expect(material.side).toBe(THREE.DoubleSide)
    expect(material.forceSinglePass).toBe(true)
    const nodes = new Set<THREE.Node>()
    material.positionNode?.traverse((node) => nodes.add(node))
    expect(nodes.has(cameraPosition)).toBe(true)
    expect(nodes.has(positionGeometry)).toBe(true)
    expect(kindsIn(material.positionNode)).toContain('AttributeNode')
    expect(kindsIn(material.positionNode)).not.toContain('IndexNode')
    expect(kindsIn(material.colorNode)).toContain('VaryingNode')
    material.dispose()
  })

  it('thins the colour with depth from the camera and the pixel scale', () => {
    const pixelScale = uniform(0.002)
    const material = createWebHairlineMaterial({ pixelScale })
    const nodes = new Set<unknown>()
    material.colorNode?.traverse((node) => nodes.add(node))
    expect(nodes.has(cameraPosition)).toBe(true)
    expect(nodes.has(pixelScale)).toBe(true)
    material.dispose()
  })
})

// The host's pixel scale, as WebHairline's frame callback computes it:
// 2 / (heightInPhysicalPixels × projectionMatrix.elements[5]), with elements[5] = 1 / tan(fov / 2).
function pixelScaleOf(heightInPhysicalPixels: number, fovDegrees: number): number {
  const elements5 = 1 / Math.tan((fovDegrees * Math.PI) / 360)
  return 2 / (heightInPhysicalPixels * elements5)
}

const VIEWPORT_A = pixelScaleOf(1000, 55)
const VIEWPORT_B = pixelScaleOf(2532, 55)

// Dust-side fixture literals; @cosimosi/3d-renderer cannot import their owners.
/** MIN_GRAIN_PIXELS, layers/WebDust.tsx. */
const MIN_GRAIN_PIXELS = 1.5
/** MOTE_SIZE_MIN, packages/universe/src/latent-web.ts: the smallest grain. */
const MOTE_SIZE_MIN = 0.1
/** LATENT_WEB_DUST_BASE, packages/universe-render/src/LatentWebLayer.tsx. */
const DUST_BASE = [0.06, 0.07, 0.095] as const
/** LATENT_WEB_HAIRLINE_BASE, packages/universe-render/src/LatentWebLayer.tsx. */
const HAIRLINE_BASE = [0.018, 0.02, 0.026] as const

const DISTANCES = [20, 64, 100, 162, 253, 420, 720] as const

/** The smallest unlit grain's centre light under the dust's rule, steady, without twinkle. */
function grainLight(base: number, distance: number, pixelScale: number): number {
  const borrowed = Math.min(1, MOTE_SIZE_MIN / (pixelScale * distance * MIN_GRAIN_PIXELS))
  return base * borrowed * borrowed
}

function hairlineLight(base: number, distance: number, pixelScale: number) {
  const before = HAIRLINE_GAIN * base
  return { before, after: before * hairlineDepthLight(distance, pixelScale) }
}

describe('web hairline depth light', () => {
  const sweep = Array.from({ length: 400 }, (_, i) => 0.5 * 1.02 ** i)

  it('never exceeds 1 and never grows with distance', () => {
    for (const pixelScale of [VIEWPORT_A, VIEWPORT_B, 0.004]) {
      let previous = Number.POSITIVE_INFINITY
      for (const distance of [0, ...sweep]) {
        const light = hairlineDepthLight(distance, pixelScale)
        expect(light).toBeLessThanOrEqual(1)
        expect(light).toBeLessThanOrEqual(previous)
        previous = light
      }
    }
  })

  it('is whole while the drawn half-width is at most the constant', () => {
    for (const pixelScale of [VIEWPORT_A, VIEWPORT_B]) {
      for (const distance of [0, ...sweep]) {
        const drawn = Math.max(
          pixelScale * distance * HAIRLINE_HALF_PIXELS,
          HAIRLINE_MIN_HALF_WIDTH,
        )
        if (drawn <= HAIRLINE_LIGHT_HALF_WIDTH) {
          expect(hairlineDepthLight(distance, pixelScale)).toBe(1)
        }
      }
    }
  })

  it('falls as the inverse square of distance beyond the knee', () => {
    for (const pixelScale of [VIEWPORT_A, VIEWPORT_B]) {
      const knee = HAIRLINE_LIGHT_HALF_WIDTH / (pixelScale * HAIRLINE_HALF_PIXELS)
      const reference = hairlineDepthLight(knee * 1.5, pixelScale) * (knee * 1.5) ** 2
      for (const distance of sweep.filter((d) => d > knee)) {
        const product = hairlineDepthLight(distance, pixelScale) * distance ** 2
        expect(Math.abs(product - reference) / reference).toBeLessThan(1e-9)
      }
    }
  })

  it('puts the knee 100 units out for a 1000-pixel, 55° viewport', () => {
    expect(HAIRLINE_LIGHT_HALF_WIDTH).toBeCloseTo(HAIRLINE_HALF_PIXELS * 100 * VIEWPORT_A, 6)
    for (const channel of [0, 1, 2]) {
      const base = HAIRLINE_BASE[channel]!
      for (const distance of [20, 64]) {
        const { before, after } = hairlineLight(base, distance, VIEWPORT_A)
        expect(after).toBe(before)
      }
      const { before, after } = hairlineLight(base, 100, VIEWPORT_A)
      expect(Math.abs(after - before) / before).toBeLessThanOrEqual(0.01)
    }
  })

  it('keeps the line under half the smallest grain at every depth, where before it outshone it', () => {
    for (const pixelScale of [VIEWPORT_A, VIEWPORT_B]) {
      for (const distance of DISTANCES) {
        for (const channel of [0, 1, 2]) {
          const { before, after } = hairlineLight(HAIRLINE_BASE[channel]!, distance, pixelScale)
          const grain = grainLight(DUST_BASE[channel]!, distance, pixelScale)
          expect(after).toBeLessThanOrEqual(before)
          expect(after).toBeLessThanOrEqual(grain / 2)
        }
      }
    }
    // Without the depth light the far line outshone the dust it runs through.
    for (const distance of [253, 420, 720]) {
      for (const channel of [0, 1, 2]) {
        const { before } = hairlineLight(HAIRLINE_BASE[channel]!, distance, VIEWPORT_A)
        expect(before).toBeGreaterThan(grainLight(DUST_BASE[channel]!, distance, VIEWPORT_A))
      }
    }
  })
})

describe('web hairline geometry', () => {
  it('batches every segment as four corners in the ribbon’s fixed order', () => {
    const geometry = createWebHairlineGeometry(hairline)
    expect(geometry.getIndex()?.count).toBe(12)
    expect(geometry.drawRange.count).toBe(12)
    const position = geometry.getAttribute('position')
    const dir = geometry.getAttribute(WEB_HAIRLINE_DIR)
    const edge = geometry.getAttribute(WEB_HAIRLINE_EDGE)
    expect(position.count).toBe(8)
    // Segment 0: a(-1) · a(+1) · b(-1) · b(+1), every corner carrying the one direction b - a.
    expect([position.getX(0), position.getX(1), position.getX(2), position.getX(3)]).toEqual([
      0, 0, 10, 10,
    ])
    expect([edge.getX(0), edge.getX(1), edge.getX(2), edge.getX(3)]).toEqual([-1, 1, -1, 1])
    expect([edge.getY(0), edge.getY(1), edge.getY(2), edge.getY(3)]).toEqual([0, 0, 1, 1])
    // No spans given: each segment is a whole strand and runs 0 → 1 on its own.
    expect([edge.getZ(0), edge.getZ(1), edge.getZ(2), edge.getZ(3)]).toEqual([0, 0, 1, 1])
    expect([edge.getZ(4), edge.getZ(6)]).toEqual([0, 1])
    for (let corner = 0; corner < 4; corner++) {
      expect(dir.getX(corner)).toBe(10)
      expect(dir.getY(corner)).toBe(0)
    }
    // Segment 1 runs along y.
    expect(dir.getY(4)).toBe(5)
    const color = geometry.getAttribute(WEB_HAIRLINE_COLOR) as THREE.BufferAttribute
    expect(color.count).toBe(8)
    expect(color.usage).toBe(THREE.DynamicDrawUsage)
    expect(Array.from(geometry.getIndex()!.array.slice(0, 6))).toEqual([0, 1, 2, 2, 1, 3])
    geometry.dispose()
  })

  it('carries each segment’s run along its strand, so the ribbon fades only at the strand’s ends', () => {
    // The two segments are one strand: the first runs 0 → 0.5, the second 0.5 → 1.
    const geometry = createWebHairlineGeometry({
      ...hairline,
      spans: new Float32Array([0, 0.5, 0.5, 1]),
    })
    const edge = geometry.getAttribute(WEB_HAIRLINE_EDGE)
    expect(edge.itemSize).toBe(3)
    expect([edge.getZ(0), edge.getZ(1), edge.getZ(2), edge.getZ(3)]).toEqual([0, 0, 0.5, 0.5])
    expect([edge.getZ(4), edge.getZ(5), edge.getZ(6), edge.getZ(7)]).toEqual([0.5, 0.5, 1, 1])
    // The fade is a share of the strand, short enough to land inside a knot's dust ball.
    expect(HAIRLINE_END_FADE).toBeGreaterThan(0)
    expect(HAIRLINE_END_FADE).toBeLessThanOrEqual(0.15)
    geometry.dispose()
  })

  it('draws nothing for an empty web', () => {
    const geometry = createWebHairlineGeometry({
      segments: new Float32Array(0),
      midpoints: new Float32Array(0),
      dims: new Float32Array(0),
      count: 0,
    })
    expect(geometry.drawRange.count).toBe(0)
    geometry.dispose()
  })
})
