import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Color,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
  type Camera,
  type PerspectiveCamera,
} from 'three/webgpu'

import type { CrossingState } from './CrossingRig.tsx'

/** Below this cover the veil is not drawn at all. */
const VEIL_EPSILON = 0.002
/** How far past the near plane the veil sits, in near-plane distances. */
const VEIL_NEAR_MULTIPLE = 4
/** Margin past the frustum edge, so no corner shows the scene under full light. */
const VEIL_OVERSCAN = 1.2
/** Drawn after everything in the scene. */
const VEIL_RENDER_ORDER = 1000

function isPerspective(camera: Camera): camera is PerspectiveCamera {
  return (camera as PerspectiveCamera).isPerspectiveCamera === true
}

export interface CrossingVeilProps {
  readonly crossingRef: { readonly current: CrossingState }
  /** The light's colour, linear RGB. Kept under the bloom threshold: a flat field has no halo to bloom. */
  readonly color: readonly [number, number, number]
}

// Shared R3F layer: the light filling the frame while a crossing swaps sides. One camera-facing quad
// just past the near plane, sized to the frustum, drawn last with the crossing's cover as its opacity;
// hidden (no draw) whenever the cover is zero. Mount it AFTER the rig, so it sits in front of the
// camera the rig placed this frame rather than the one before.
export function CrossingVeil({ crossingRef, color }: CrossingVeilProps) {
  const mesh = useRef<Mesh>(null)
  const forward = useMemo(() => new Vector3(), [])
  const geometry = useMemo(() => new PlaneGeometry(2, 2), [])
  const [r, g, b] = color
  const material = useMemo(
    () =>
      new MeshBasicNodeMaterial({
        color: new Color(r, g, b),
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      }),
    [r, g, b],
  )
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame(({ camera }) => {
    const node = mesh.current
    if (!node) return
    const veil = crossingRef.current.veil
    node.visible = veil > VEIL_EPSILON
    if (!node.visible) return
    material.opacity = Math.min(veil, 1)
    const perspective = isPerspective(camera)
    const distance = (perspective ? camera.near : 0.1) * VEIL_NEAR_MULTIPLE
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    node.position.copy(camera.position).addScaledVector(forward, distance)
    node.quaternion.copy(camera.quaternion)
    const fov = perspective ? camera.fov : 60
    const aspect = perspective ? camera.aspect : 1
    const halfHeight = distance * Math.tan((fov * Math.PI) / 360) * VEIL_OVERSCAN
    node.scale.set(halfHeight * aspect, halfHeight, 1)
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      renderOrder={VEIL_RENDER_ORDER}
      frustumCulled={false}
      visible={false}
      dispose={null}
    />
  )
}
