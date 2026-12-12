import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'

import { createPrimitiveBodySource } from '../../primitive-body-source.ts'
import { withAwakenFlareLight } from './awaken-flare.ts'

it('queues the additive awakening light with the transparent layers while respecting solid depth', async () => {
  const id = 'awaken-pulse'
  const color = '#fff1d6'
  const primitive = createPrimitiveBodySource({ [id]: { color, radius: 1 } })
  const source = withAwakenFlareLight(primitive)
  const mesh = (await source.resolve({ kind: 'primitive', id })) as THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshBasicNodeMaterial
  >
  const { geometry, material } = mesh
  expect(geometry).toBeInstanceOf(THREE.SphereGeometry)
  expect(geometry.parameters.radius).toBe(1)
  expect(material.color).toEqual(new THREE.Color(color))
  const inputs: unknown[] = []
  material.colorNode?.traverse((node) => {
    if ('value' in node) inputs.push(node.value)
  })
  // The original colour feeds both the hot core and its faint veil.
  expect(inputs).toEqual(expect.arrayContaining([material.color, 6.4, 0.54]))
  expect(material.blending).toBe(THREE.AdditiveBlending)
  expect(material.depthTest).toBe(true)
  expect(material.depthWrite).toBe(false)
  expect(material.transparent).toBe(true)
  geometry.dispose()
  material.dispose()
})
