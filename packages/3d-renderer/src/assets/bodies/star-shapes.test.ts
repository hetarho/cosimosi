import { LIFE_FLOOR } from './star-body.ts'
import { describe, expect, it } from 'vitest'
import { positionViewDirection } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { VALUES } from '@cosimosi/config'

import { solidStarRenderOrder } from '../../layers/solid-star.ts'
import {
  DEFAULT_STAR_SHAPE,
  STAR_SHAPES,
  createStarShapeBodySource,
  resolveStarShape,
} from './star-shapes.ts'

// The catalogue's contract, not its looks: every entry must actually build (a TSL graph that throws
// only shows up as a blank canvas otherwise), carry a unit-radius mesh so the layer's per-instance
// scale IS the star size, and keep its key unique — the key is the body id the layer requests.
describe('star shape catalogue', () => {
  it.each(STAR_SHAPES)('keeps the depth and blending contract of $key', ({ key }) => {
    const mesh = createStarShapeBodySource(key).resolve({ kind: 'shader', id: key }) as THREE.Mesh
    const material = mesh.material as THREE.Material
    const additive = key === 'bubble' || key === 'haze'
    expect(material.transparent).toBe(true)
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(!additive)
    expect(material.blending).toBe(additive ? THREE.AdditiveBlending : THREE.NoBlending)
    const order = solidStarRenderOrder(material)
    if (additive) expect(order).toBe(0)
    else {
      expect(order).toBeGreaterThan(-1)
      expect(order).toBeLessThan(0)
    }
    mesh.geometry.dispose()
    material.dispose()
  })

  it.each(['bubble', 'haze'])('follows the eye ray in both %s light and opacity', (key) => {
    const source = createStarShapeBodySource(key, { animate: false })
    const mesh = source.resolve({ kind: 'shader', id: key }) as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    if (key === 'bubble') expect(material.side).toBe(THREE.DoubleSide)
    for (const graph of [material.colorNode, material.opacityNode]) {
      let readsEyeRay = false
      graph?.traverse((node) => {
        if (node === positionViewDirection) readsEyeRay = true
      })
      expect(readsEyeRay).toBe(true)
    }
    mesh.geometry.dispose()
    material.dispose()
  })

  it('keeps every shape key unique', () => {
    const keys = STAR_SHAPES.map((shape) => shape.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('builds a unit-radius mesh with geometry and material for every shape', () => {
    for (const shape of STAR_SHAPES) {
      const object = createStarShapeBodySource(shape.key).resolve({ kind: 'shader', id: shape.key })
      expect(object, shape.key).toBeInstanceOf(THREE.Mesh)
      const mesh = object as THREE.Mesh
      expect(mesh.material, shape.key).toBeDefined()
      mesh.geometry.computeBoundingSphere()
      // Every candidate is authored inside the unit sphere.
      expect(mesh.geometry.boundingSphere?.radius, shape.key).toBeGreaterThan(0)
      expect(mesh.geometry.boundingSphere?.radius, shape.key).toBeLessThanOrEqual(1.001)
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
  })

  // The perf guard the catalogue never had: a shape is a PURCHASABLE decoration multiplied by every
  // memory in a universe, so an entry that reaches for raw subdivision instead of the shader must
  // fail here rather than ship a per-instance cliff on the display path the shop monetizes.
  it('keeps every registered shape under the declared triangle budget', () => {
    const budget = VALUES.rendering.starShapeTriangleBudget
    for (const shape of STAR_SHAPES) {
      const mesh = createStarShapeBodySource(shape.key).resolve({
        kind: 'shader',
        id: shape.key,
      }) as THREE.Mesh
      const { index } = mesh.geometry
      const triangles = (index ? index.count : mesh.geometry.getAttribute('position').count) / 3
      expect(Number.isInteger(triangles), shape.key).toBe(true)
      expect(triangles, `${shape.key} draws ${triangles} triangles`).toBeLessThanOrEqual(budget)
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
  })

  it.each([
    ['facet', 3, 20],
    ['prism', 5, 12],
  ] as const)('gives every true face of %s one continuous cut plane', (key, sides, faces) => {
    const mesh = createStarShapeBodySource(key).resolve({ kind: 'shader', id: key }) as THREE.Mesh
    const positions = mesh.geometry.getAttribute('position')
    const normals = mesh.geometry.getAttribute('normal')
    const axes = mesh.geometry.getAttribute('aCutFaceAxis')
    const faceAxes = new Map<string, THREE.Vector3>()
    expect(positions.count).toBe(faces * (sides - 2) * 3)
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const normal = new THREE.Vector3().fromBufferAttribute(normals, vertex)
      const up = new THREE.Vector3().fromBufferAttribute(axes, vertex)
      const plane = normal
        .toArray()
        .map((n) => Math.round(n * 1e5))
        .join('/')
      const existing = faceAxes.get(plane)
      if (existing) expect(up.distanceTo(existing)).toBeLessThan(1e-6)
      else faceAxes.set(plane, up)
      // A true corner lies on two perimeter edges in the shader's plane, regardless of which
      // triangles reference it. Using each triangle's own chart would cut diagonals into a prism.
      const corner = new THREE.Vector3().fromBufferAttribute(positions, vertex)
      const x = corner.dot(new THREE.Vector3().crossVectors(up, normal))
      const y = corner.dot(up)
      const edges = Array.from({ length: sides }, (_, i) => {
        const angle = ((i * 2 + 1) * Math.PI) / sides
        return x * Math.sin(angle) + y * Math.cos(angle)
      }).sort((a, b) => b - a)
      expect(edges[0]).toBeCloseTo(1, 5)
      expect(edges[1]).toBeCloseTo(1, 5)
    }
    expect(faceAxes.size).toBe(faces)
    mesh.geometry.dispose()
    ;(mesh.material as THREE.Material).dispose()
  })

  it('builds every look in animated and reduced-motion modes', () => {
    for (const shape of STAR_SHAPES) {
      const still = createStarShapeBodySource(shape.key, { animate: false }).resolve({
        kind: 'shader',
        id: shape.key,
      })
      const moving = createStarShapeBodySource(shape.key, { animate: true }).resolve({
        kind: 'shader',
        id: shape.key,
      })
      expect(still, shape.key).toBeInstanceOf(THREE.Mesh)
      expect(moving, shape.key).toBeInstanceOf(THREE.Mesh)
      for (const object of [still, moving]) {
        const mesh = object as THREE.Mesh
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
      }
    }
  })

  it('gives the spire exactly eight shortened tips around a broad core', () => {
    const object = createStarShapeBodySource('spire', { animate: false }).resolve({
      kind: 'shader',
      id: 'spire',
    })
    const mesh = object as THREE.Mesh
    const position = mesh.geometry.getAttribute('position')
    const directions = new Set<string>()
    const tipRadii: number[] = []
    const coreRadii: number[] = []
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      const radius = Math.hypot(x, y, z)
      if (radius > 0.89) {
        directions.add(`${Math.sign(x)},${Math.sign(y)},${Math.sign(z)}`)
        tipRadii.push(radius)
      } else {
        coreRadii.push(radius)
      }
    }
    expect(directions).toEqual(
      new Set(['-1,-1,-1', '-1,-1,1', '-1,1,-1', '-1,1,1', '1,-1,-1', '1,-1,1', '1,1,-1', '1,1,1']),
    )
    expect(tipRadii.every((radius) => Math.abs(radius - 0.9) < 0.001)).toBe(true)
    expect(coreRadii.every((radius) => Math.abs(radius - 0.48) < 0.001)).toBe(true)
    mesh.geometry.dispose()
    ;(mesh.material as THREE.Material).dispose()
  })

  // A retired or stale key renders the DEFAULT look — the same one an undecorated universe wears —
  // rather than whatever happens to sit first in the bench.
  it('falls back to the default shape for an unknown key', () => {
    expect(resolveStarShape('no-such-shape').key).toBe(DEFAULT_STAR_SHAPE)
    expect(STAR_SHAPES[0].key).not.toBe(DEFAULT_STAR_SHAPE)
  })
})

// The one thing forgetting is allowed to take besides light is MOVEMENT (see `starLife`). The curve
// itself only resolves on a GPU, so what is guarded here is the contract around it: a star at the
// brightness floor keeps a whisper of movement rather than freezing into a prop, and it never
// moves more than a memory just returned to.
describe('forgetting and movement', () => {
  it('leaves a forgotten star quiet but not frozen', () => {
    expect(LIFE_FLOOR).toBeGreaterThan(0)
    expect(LIFE_FLOOR).toBeLessThan(1)
  })
})
