import type * as THREE from 'three/webgpu'

/** Release unique geometries and materials in a source body. A ribbon can keep its root material. */
export function disposeBodyResources(object: THREE.Object3D, retainedMaterial?: THREE.Material) {
  const released = new Set<THREE.BufferGeometry | THREE.Material>()
  function dispose(resource: THREE.BufferGeometry | THREE.Material) {
    if (resource === retainedMaterial || released.has(resource)) return
    released.add(resource)
    resource.dispose()
  }
  object.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    dispose(mesh.geometry)
    if (Array.isArray(mesh.material)) mesh.material.forEach(dispose)
    else dispose(mesh.material)
  })
}
