import { describe, expect, it } from 'vitest'
import { cameraPosition, positionGeometry, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  HAIRLINE_END_FADE,
  WEB_HAIRLINE_COLOR,
  WEB_HAIRLINE_DIR,
  WEB_HAIRLINE_EDGE,
  createWebHairlineGeometry,
  createWebHairlineMaterial,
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

describe('web hairline statics', () => {
  const STATIC = ['position', WEB_HAIRLINE_DIR, WEB_HAIRLINE_EDGE] as const
  const withSpans = (): WebHairlineSegments => ({
    ...hairline,
    spans: new Float32Array([0, 0.5, 0.5, 1]),
  })

  it('shares one set of static arrays per segments object, equal to a separate build', () => {
    const held = withSpans()
    const first = createWebHairlineGeometry(held)
    const second = createWebHairlineGeometry(held)
    const separate = createWebHairlineGeometry(withSpans())
    expect(second).not.toBe(first)
    for (const name of STATIC) {
      expect(second.getAttribute(name)).not.toBe(first.getAttribute(name))
      expect(second.getAttribute(name).array).toBe(first.getAttribute(name).array)
      expect(separate.getAttribute(name).array).not.toBe(first.getAttribute(name).array)
      expect(Array.from(separate.getAttribute(name).array)).toEqual(
        Array.from(first.getAttribute(name).array),
      )
    }
    expect(second.getIndex()!.array).toBe(first.getIndex()!.array)
    expect(separate.getIndex()!.array).not.toBe(first.getIndex()!.array)
    expect(Array.from(separate.getIndex()!.array)).toEqual(Array.from(first.getIndex()!.array))
    // The colour is the lighting pass's to write: one array per geometry.
    expect(second.getAttribute(WEB_HAIRLINE_COLOR).array).not.toBe(
      first.getAttribute(WEB_HAIRLINE_COLOR).array,
    )
    expect(second.drawRange).toEqual(first.drawRange)
    expect(second.boundingSphere).not.toBe(first.boundingSphere)
    expect(second.boundingSphere).toEqual(first.boundingSphere)
    expect(separate.boundingSphere).toEqual(first.boundingSphere)
    first.dispose()
    second.dispose()
    separate.dispose()
  })

  it('leaves a later geometry intact when the earlier one is disposed', () => {
    const held = withSpans()
    const first = createWebHairlineGeometry(held)
    const before = STATIC.map((name) => Array.from(first.getAttribute(name).array))
    const index = Array.from(first.getIndex()!.array)
    first.dispose()
    const second = createWebHairlineGeometry(held)
    expect(STATIC.map((name) => Array.from(second.getAttribute(name).array))).toEqual(before)
    expect(Array.from(second.getIndex()!.array)).toEqual(index)
    expect(second.getAttribute('position').count).toBe(8)
    second.dispose()
  })
})
