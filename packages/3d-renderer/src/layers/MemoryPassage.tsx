import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { float, positionGeometry, uniform, vec4 } from 'three/tsl'
import * as THREE from 'three/webgpu'

// Work in the original camera's frame throughout. No global +Z launch point,
// lookAt, FOV cut or interpolation towards a different heading.
type Passage = {
  readonly progress: number
  readonly eye: { readonly yaw: number; readonly pitch: number }
}
const ease = (value: number) => {
  const x = Math.max(0, Math.min(1, value))
  return x * x * (3 - 2 * x)
}

export function holdCamera(camera: THREE.Camera) {
  return {
    origin: camera.position.clone(),
    rotation: camera.quaternion.clone(),
    local: new THREE.Quaternion(),
    angles: new THREE.Euler(),
  }
}

export function advancePassage(
  camera: THREE.Camera,
  pose: ReturnType<typeof holdCamera>,
  flight: Passage,
) {
  const t = flight.progress
  const inside = t >= 0.68
  // Keep moving through the last fraction of the passage. At the handover the
  // eye is within the small inner shell, even from the farthest allowed zoom.
  const remaining = 1 - ease(t)
  const approach = Math.min(1, 60 / Math.max(1, pose.origin.length()))
  const travel = remaining ** 4 * (1 - (1 - approach) * ease(t / 0.68))
  camera.position.copy(pose.origin).multiplyScalar(travel)
  camera.quaternion.copy(pose.rotation)
  if (inside) {
    pose.angles.set(flight.eye.pitch, flight.eye.yaw, 0, 'YXZ')
    camera.quaternion.multiply(pose.local.setFromEuler(pose.angles))
  }
  camera.updateMatrixWorld()
  return inside ? 1 - ease((t - 0.7) / 0.3) : ease((t - 0.31) / 0.33)
}

export function MemoryPassage({
  exterior,
  children,
  flight,
  advance,
}: {
  exterior: ReactNode
  children: ReactNode
  flight: Passage | null
  advance: (dt: number, width: number, height: number) => void
}) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const outside = useRef<THREE.Group>(null)
  const inside = useRef<THREE.Group>(null)
  const pose = useMemo(() => holdCamera(camera), [camera])
  const dark = useMemo(() => new THREE.Color(0), [])
  const shade = useMemo(() => {
    const material = new THREE.MeshBasicNodeMaterial()
    const alpha = uniform(0)
    material.vertexNode = vec4(positionGeometry.xy, 0, 1)
    material.colorNode = float(0)
    material.opacityNode = alpha
    material.transparent = true
    material.depthTest = material.depthWrite = false
    return { material, alpha }
  }, [])
  useLayoutEffect(() => {
    if (!flight) return
    const outer = outside.current!
    const inner = inside.current!
    const previous = scene.background
    const near = camera.near
    pose.origin.copy(camera.position)
    pose.rotation.copy(camera.quaternion)
    inner.quaternion.copy(pose.rotation)
    // The interior occupies a hundredth of the exterior's scene units.
    camera.near = Math.min(near, 0.01)
    camera.updateProjectionMatrix()
    scene.background = dark
    return () => {
      outer.visible = true
      inner.visible = false
      scene.background = previous
      camera.near = near
      camera.position.copy(pose.origin)
      camera.quaternion.copy(pose.rotation)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      shade.alpha.value = 0
    }
  }, [camera, scene, pose, flight, dark, shade])
  useFrame(({ size }, dt) => {
    if (!flight) return
    advance(dt, size.width, size.height)
    shade.alpha.value = advancePassage(camera, pose, flight)
    outside.current!.visible = flight.progress < 0.68
    inside.current!.visible = !outside.current!.visible
  }, -1)
  return (
    <>
      <group ref={outside}>{exterior}</group>
      <group ref={inside} scale={0.01} visible={false}>
        {children}
      </group>
      {flight && (
        <mesh material={shade.material} frustumCulled={false} renderOrder={10000}>
          <planeGeometry args={[2, 2]} />
        </mesh>
      )}
    </>
  )
}
