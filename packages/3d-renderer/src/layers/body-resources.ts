import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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

/** Own a resolved GPU resource even if React discards the render that would have adopted it. */
export function useOwnedBodyResource<T extends THREE.Material | THREE.Mesh>(
  dispose: (resource: T) => void,
) {
  const [resource, setResource] = useState<T | null>(null)
  const pending = useRef<T | null>(null)
  const committed = useRef<T | null>(null)
  useLayoutEffect(() => {
    committed.current = resource
    if (pending.current === resource) pending.current = null
  }, [resource])
  useEffect(() => {
    // A committed resource survives until its mesh has been detached or replaced.
    if (resource) return () => dispose(resource)
  }, [resource, dispose])

  const replace = useCallback(
    (next: T | null) => {
      // Source cleanup can run after resolution but before React commits the state update.
      const previous = pending.current
      pending.current = next === committed.current ? null : next
      if (previous && previous !== next) dispose(previous)
      setResource(next)
    },
    [dispose],
  )
  return [resource, replace] as const
}
