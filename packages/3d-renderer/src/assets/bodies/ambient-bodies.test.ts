import { describe, expect, it } from 'vitest'
import { positionViewDirection, time } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { createCellStarBodySource } from './cell-star-body.ts'
import { createFilamentBodySource } from './filament-body.ts'
import { buildFilamentFrame, FILAMENT_VERTEX_EDGE } from '../../layers/ribbon-contract.ts'
import { solidStarRenderOrder } from '../../layers/solid-star.ts'

// The contracts behind the neuron point and the synapse strand, not their looks: each TSL graph must
// actually build (a graph that throws only shows up as a blank canvas), the filament has to keep the
// blending its glow depends on, and the ribbon frame has to match the corner order the layer writes —
// a swapped corner would move the cord's bright centre line onto a rim.
describe('cell-star body', () => {
  it('lights the rim of a unit sphere relative to the eye ray', () => {
    const object = createCellStarBodySource().resolve({ kind: 'primitive', id: 'cell-star' })
    expect(object).toBeInstanceOf(THREE.Mesh)
    const mesh = object as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    expect(material.transparent).toBe(true)
    expect(material.blending).toBe(THREE.NoBlending)
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(true)
    expect(solidStarRenderOrder(material)).toBeGreaterThan(-1)
    expect(solidStarRenderOrder(material)).toBeLessThan(0)
    let readsEyeRay = false
    material.colorNode?.traverse((node) => {
      if (node === positionViewDirection) readsEyeRay = true
    })
    expect(readsEyeRay).toBe(true)
    mesh.geometry.computeBoundingSphere()
    expect(mesh.geometry.boundingSphere?.radius).toBeCloseTo(1, 2)
    mesh.geometry.dispose()
    material.dispose()
  })

  it('leaves the default order on unrelated materials with matching flags and on arrays', () => {
    const external = new THREE.MeshBasicNodeMaterial()
    external.transparent = true
    external.blending = THREE.NoBlending
    expect(solidStarRenderOrder(external)).toBe(0)
    expect(solidStarRenderOrder([external])).toBe(0)
    external.dispose()
  })
})

// Sample the actual frozen colour graph at unit tint and zero phase. Supply
// the two local pixel footprints that a rasterizer would measure on the quad.
function strandLight(graph: THREE.Node, sideStep: number, alongStep: number, dx = 0) {
  return (side: number, along: number) => {
    function read(node: unknown): number {
      if (node instanceof THREE.VarNode) return read(node.node)
      if (node instanceof THREE.ConstNode) return Number(node.value)
      if (node instanceof THREE.AttributeNode) return 1
      if (node instanceof THREE.VaryingNode) return side
      if (node instanceof THREE.SplitNode)
        return node.components === 'x' ? side : node.components === 'y' ? along : 0
      if (node instanceof THREE.OperatorNode) {
        const a = read(node.aNode)
        const b = read(node.bNode)
        if (node.op === '*') return a * b
        if (node.op === '+') return a + b
        if (node.op === '-') return a - b
        if (node.op === '/') return a / b
      }
      if (node instanceof THREE.MathNode) {
        const a = read(node.aNode)
        const b = node.bNode && read(node.bNode)
        const c = node.cNode && read(node.cNode)
        if (node.method === 'fwidth')
          return node.aNode instanceof THREE.SplitNode && node.aNode.components === 'y'
            ? alongStep
            : sideStep + Math.abs(dx)
        if (node.method === 'dFdx') return dx
        if (node.method === 'dFdy') return sideStep
        if (node.method === 'abs') return Math.abs(a)
        if (node.method === 'sin') return Math.sin(a)
        if (node.method === 'exp2') return 2 ** a
        if (node.method === 'oneMinus') return 1 - a
        if (node.method === 'pow' && b !== null) return a ** b
        if (node.method === 'max' && b !== null) return Math.max(a, b)
        if (node.method === 'min' && b !== null) return Math.min(a, b)
        if (b !== null && c !== null) {
          // Equal edges are undefined on the GPU, even if the CPU returns zero.
          if (node.method === 'smoothstep' && a < b) return THREE.MathUtils.smoothstep(c, a, b)
          if (node.method === 'clamp') return THREE.MathUtils.clamp(a, b, c)
          if (node.method === 'mix') return THREE.MathUtils.lerp(a, b, c)
        }
      }
      throw new Error('Unsupported filament expression')
    }
    return read(graph)
  }
}

describe('filament body', () => {
  it('keeps the integrated light of a subpixel strand through a one pixel pan', () => {
    const mesh = createFilamentBodySource({ animate: false }).resolve({
      kind: 'shader',
      id: 'filament',
    }) as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    // Independent quadrature of the unresolved envelope at unit tint and zero phase.
    let integral = 0
    for (let i = 0; i < 1024; i++) {
      const s = (i + 0.5) / 512 - 1
      integral += (1 - s * s) ** 1.6 / 512
    }
    for (const [radius, angle] of [
      [0.307, 0],
      [0.615, 0],
      [0.7, 0],
      [0.615, Math.PI / 4],
    ]) {
      const columnRadius = radius / Math.cos(angle)
      const light = strandLight(
        material.colorNode!,
        1 / columnRadius,
        1 / 38,
        Math.sin(angle) / radius,
      )
      for (let i = 0; i <= 16; i++) {
        let sum = 0
        for (let y = -2; y <= 2; y++) {
          const side = (y + 0.5 - i / 16) / columnRadius
          const value = light(side, 0)
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeCloseTo(light(-side, 1), 5)
          sum += value
        }
        expect(sum).toBeCloseTo(columnRadius * integral, 4)
      }
    }
    mesh.geometry.dispose()
    material.dispose()
  })

  it('rounds both exposed shoulders while keeping the axis connected at every projection', () => {
    const mesh = createFilamentBodySource({ animate: false }).resolve({
      kind: 'shader',
      id: 'filament',
    }) as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    const graph = material.colorNode!
    // A 20 px radius, 400 px long. Reversing endpoints also flips the side.
    const wide = strandLight(graph, 1 / 20, 1 / 400)
    const wing = (t: number) => wide(0.8, t) / wide(0, t)
    expect(wing(0)).toBe(0)
    // First pixel beyond a cell of radius 0.26 on a strand of half-width 0.35.
    expect(wide(0.26 / 0.35, 0.5 / 400)).toBe(0)
    expect(wing(0.025)).toBeGreaterThan(0)
    expect(wing(0.025)).toBeLessThan(wing(0.05))
    expect(wing(0.05)).toBeCloseTo(wing(0.5))
    const thin = strandLight(graph, 1, 1 / 400)
    expect(thin(0.8, 0)).toBeCloseTo((1 - 0.8 ** 2) ** 1.6)
    const coincident = strandLight(graph, 0, 0)
    const endOn = strandLight(graph, 1 / 20, 1000)
    for (const light of [wide, thin, coincident, endOn]) {
      for (const t of [0, 0.025, 0.05, 0.25, 0.5]) {
        expect(light(0, t)).toBeCloseTo(1 + 0.18 * Math.sin(14 * t))
        expect(light(0.8, t)).toBeCloseTo(light(-0.8, 1 - t))
      }
      expect(light(0.8, 0.25)).toBeGreaterThan(0)
    }
    mesh.geometry.dispose()
    material.dispose()
  })

  it.each([true, false])('filters the fibre at pixel scale with animate=%s', (animate) => {
    const mesh = createFilamentBodySource({ animate }).resolve({
      kind: 'shader',
      id: 'filament',
    }) as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    const methods = new Set<string>()
    let readsClock = false
    material.colorNode?.traverse((node) => {
      if (node === time) readsClock = true
      if ('method' in node && typeof node.method === 'string') methods.add(node.method)
    })
    // A frozen strand keeps its inward wave at a fixed phase and still filters
    // the axial highlight when the camera moves.
    expect(readsClock).toBe(animate)
    expect(methods.has('sin')).toBe(true)
    expect(methods.has('fwidth')).toBe(true)
    expect(methods.has('exp2')).toBe(true)
    mesh.geometry.dispose()
    material.dispose()
  })

  it.each([undefined, { animate: true }, { animate: false }])(
    'draws both sides of the additive ribbon in one pass with %j',
    (options) => {
      const object = createFilamentBodySource(options).resolve({
        kind: 'shader',
        id: 'filament',
      })
      expect(object).toBeInstanceOf(THREE.Mesh)
      const mesh = object as THREE.Mesh
      const material = mesh.material as THREE.MeshBasicNodeMaterial
      expect(material.colorNode).toBeDefined()
      expect(material.transparent).toBe(true)
      expect(material.depthTest).toBe(true)
      expect(material.depthWrite).toBe(false)
      expect(material.blending).toBe(THREE.AdditiveBlending)
      expect(material.side).toBe(THREE.DoubleSide)
      expect(material.forceSinglePass).toBe(true)
      expect(solidStarRenderOrder(material)).toBe(0)
      mesh.geometry.dispose()
      material.dispose()
    },
  )
})

describe('filament ribbon frame', () => {
  it('names the vertex attribute the body reads', () => {
    expect(FILAMENT_VERTEX_EDGE).toBe('aFilamentEdge')
  })

  it('writes side, along and one shared phase per edge in the layer corner order', () => {
    const frame = buildFilamentFrame(3)
    expect(frame).toHaveLength(3 * 4 * 3)
    for (let edge = 0; edge < 3; edge++) {
      const at = (corner: number) =>
        frame.slice((edge * 4 + corner) * 3, (edge * 4 + corner) * 3 + 3)
      // a(-1) · a(+1) · b(-1) · b(+1) — the two rims are ∓1 and the two ends are 0 / 1.
      expect([at(0)[0], at(1)[0], at(2)[0], at(3)[0]]).toEqual([-1, 1, -1, 1])
      expect([at(0)[1], at(1)[1], at(2)[1], at(3)[1]]).toEqual([0, 0, 1, 1])
      // One phase per EDGE: all four corners share it, or the shimmer would smear across the quad.
      const phase = at(0)[2]
      expect(phase).toBeGreaterThanOrEqual(0)
      expect(phase).toBeLessThan(1)
      for (const corner of [1, 2, 3]) expect(at(corner)[2]).toBe(phase)
    }
  })

  it('gives neighbouring edges different phases, deterministically', () => {
    const first = buildFilamentFrame(8)
    const second = buildFilamentFrame(8)
    expect(Array.from(first)).toEqual(Array.from(second))
    const phases = Array.from({ length: 8 }, (_, edge) => first[edge * 12 + 2])
    expect(new Set(phases).size).toBe(8)
  })

  it('yields an empty frame for an empty ribbon', () => {
    expect(buildFilamentFrame(0)).toHaveLength(0)
  })
})
