import * as THREE from 'three/webgpu'

const solidStars = new WeakSet<THREE.Material>()

// Three sorts opaque and transparent queues separately. Join the fields' queue
// for ordering only. Each solid still replaces colour and tests and writes depth.
export function createSolidStarMaterial(): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial()
  material.transparent = true
  material.blending = THREE.NoBlending
  solidStars.add(material)
  return material
}

// Draw after gas (−2), dust and band fog (−1), before foreground light (0).
// An external body with identical flags still gets the layer's default order.
export function solidStarRenderOrder(material: THREE.Material | THREE.Material[]): number {
  return !Array.isArray(material) && solidStars.has(material) ? -0.5 : 0
}
