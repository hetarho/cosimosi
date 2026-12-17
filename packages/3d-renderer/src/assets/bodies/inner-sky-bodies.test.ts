import { describe, expect, it } from 'vitest'
import { positionViewDirection } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  createCoreGlowBodySource,
  createInnerStarBodySource,
  type FadingBodySource,
} from './inner-sky-bodies.ts'

// The contracts behind the inner sky's two bodies, not their looks: each TSL graph has to build (a
// graph that throws only shows up as a blank canvas), both must stay additive light that never writes
// depth, and the crossing's fade has to reach the material through the one shared uniform.
function uniformValues(node: THREE.Node | null | undefined): number[] {
  const values: number[] = []
  node?.traverse((child) => {
    const value = (child as { value?: unknown }).value
    if ((child as { isUniformNode?: boolean }).isUniformNode && typeof value === 'number') {
      values.push(value)
    }
  })
  return values
}

function resolveMesh(source: FadingBodySource, id: string): THREE.Mesh {
  const object = source.resolve({ kind: 'shader', id })
  expect(object).toBeInstanceOf(THREE.Mesh)
  return object as THREE.Mesh
}

describe.each([
  ['inner-star', createInnerStarBodySource, THREE.FrontSide],
  ['core-glow', createCoreGlowBodySource, THREE.DoubleSide],
] as const)('%s body', (id, create, side) => {
  it('is additive light on a unit sphere, measured against the eye ray', () => {
    const mesh = resolveMesh(create(), id)
    const material = mesh.material as THREE.MeshBasicNodeMaterial
    expect(material.blending).toBe(THREE.AdditiveBlending)
    expect(material.depthWrite).toBe(false)
    expect(material.depthTest).toBe(true)
    expect(material.side).toBe(side)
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

  it('fades every mesh it resolved through one uniform', () => {
    const source = create()
    const first = resolveMesh(source, id)
    const second = resolveMesh(source, id)
    source.setFade(0.25)
    for (const mesh of [first, second]) {
      const material = mesh.material as THREE.MeshBasicNodeMaterial
      expect(uniformValues(material.opacityNode)).toContain(0.25)
      mesh.geometry.dispose()
      material.dispose()
    }
  })
})
