import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  cameraPosition,
  dot,
  exp2,
  float,
  positionGeometry,
  sin,
  uniform,
  uv,
  vec3,
  varying,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import { asFloatNode, asVec3Node, attributeFloatNode, attributeVec3Node } from '../tsl.ts'

export type LightCloud = {
  positions: Float32Array
  sizes: Float32Array
  colours: Float32Array
  kind: 'core' | 'star' | 'gas' | 'dust'
  floor: number
  gain: number
  dynamic?: boolean
}
function makeCloud(data: LightCloud) {
  const plane = new THREE.PlaneGeometry()
  const g = new THREE.InstancedBufferGeometry()
  g.setIndex(plane.getIndex())
  for (const key of ['position', 'uv']) g.setAttribute(key, plane.getAttribute(key))
  g.instanceCount = data.sizes.length
  g.setAttribute('offsetXYZ', new THREE.InstancedBufferAttribute(data.positions, 3))
  g.setAttribute('diameter', new THREE.InstancedBufferAttribute(data.sizes, 1))
  const colour = new THREE.InstancedBufferAttribute(data.colours, 3)
  g.setAttribute('tintRGB', colour)
  const mat = new THREE.MeshBasicNodeMaterial()
  mat.depthWrite = mat.depthTest = false
  mat.transparent = true
  mat.blending = THREE.AdditiveBlending
  const right = uniform(new THREE.Vector3(1, 0, 0)),
    up = uniform(new THREE.Vector3(0, 1, 0))
  const pixel = uniform(0.001),
    gain = uniform(1),
    clock = uniform(0)
  const p = attributeVec3Node('offsetXYZ')
  const diameter = attributeFloatNode('diameter')
  const tint = attributeVec3Node('tintRGB')
  const distance = cameraPosition.sub(p).length()
  const screen = distance.mul(pixel)
  const star = data.kind === 'star',
    core = data.kind === 'core',
    dust = data.kind === 'dust'
  const span = diameter
    .max(screen.mul(data.floor))
    .min(screen.mul(core ? 1600 : star ? 460 : dust ? 30 : 1200))
  const drift = sin(p.mul(vec3(0.19, 0.31, 0.12)).add(vec3(0.17, 0.11, 0.09).mul(clock)))
  const origin =
    dust || data.kind === 'gas' ? p.add(drift.mul(diameter.mul(dust ? 0.85 : 0.09))) : p
  mat.positionNode = origin
    .add(asVec3Node(right).mul(positionGeometry.x.mul(span)))
    .add(asVec3Node(up).mul(positionGeometry.y.mul(span)))
  const pulse = sin(
    p.x
      .mul(7)
      .add(p.z.mul(3))
      .add(clock.mul(core ? 1.5 : 1.15)),
  )
    .mul(core ? 0.045 : 0.16)
    .add(1)
  const strength = distance.sub(0.28).mul(1.5).clamp(0, 1).mul(gain).mul(pulse)
  const lit = varying(tint.mul(strength))
  const q = uv().sub(0.5).mul(2)
  const r2 = asFloatNode(dot(q, q))
  const edge = float(1).sub(r2).clamp(0, 1)
  if (star || core) {
    const x = q.x.abs(),
      y = q.y.abs()
    // A luminous photosphere, a soft corona and a pair of fine diffraction spikes.
    const disc = exp2(r2.mul(core ? -275 : -380))
    const halo = exp2(r2.sqrt().mul(core ? -5 : -9))
    const rayX = exp2(y.mul(core ? -108 : -132).sub(x.mul(6)))
    const rayY = exp2(x.mul(-124).sub(y.mul(core ? 13 : 7)))
    const glow = halo
      .mul(core ? 0.71 : 0.59)
      .add(rayX.add(rayY).mul(core ? 1.35 : 0.49))
      .add(disc.mul(3))
    mat.colorNode = lit
      .mul(glow)
      .add(
        varying(strength.mul(tint.x.max(tint.y).max(tint.z).min(1)))
          .mul(disc.mul(disc))
          .mul(0.97),
      )
      .mul(edge)
  } else {
    mat.colorNode = lit.mul(exp2(r2.mul(dust ? -3.6 : -2.65))).mul(edge.mul(edge))
  }
  const offset = g.getAttribute('offsetXYZ')
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  return {
    mesh,
    update(camera: THREE.Camera, height: number, time: number) {
      mesh.visible = data.gain > 0 && g.instanceCount > 0
      if (!mesh.visible) return
      right.value.setFromMatrixColumn(camera.matrixWorld, 0)
      up.value.setFromMatrixColumn(camera.matrixWorld, 1)
      pixel.value = 2 / Math.max(1, height * camera.projectionMatrix.elements[5])
      gain.value = data.gain
      clock.value = time
      if (data.dynamic) offset.needsUpdate = true
    },
    dispose() {
      mat.dispose()
      g.dispose()
      plane.dispose()
    },
  }
}

interface FlightCamera {
  readonly eye: { x: number; y: number; z: number; pitch: number; yaw: number }
  readonly progress: number
}
export function StellarVolume({
  populations,
  flight,
  advance,
  onEnter,
  hitRadius = 0,
}: {
  populations: readonly LightCloud[]
  flight?: FlightCamera
  advance: (delta: number, width: number, height: number) => number
  onEnter?: () => void
  hitRadius?: number
}) {
  const clouds = useMemo(
    () => populations.filter((p) => p.sizes.length > 0).map(makeCloud),
    [populations],
  )
  const camera = useThree((state) => state.camera)
  const saved = useMemo(
    () => ({ position: new THREE.Vector3(), rotation: new THREE.Quaternion(), far: 0 }),
    [],
  )
  useLayoutEffect(() => {
    if (!flight) return
    saved.position.copy(camera.position)
    saved.rotation.copy(camera.quaternion)
    saved.far = camera.far
    camera.far = 20000
    camera.updateProjectionMatrix()
    return () => {
      camera.position.copy(saved.position)
      camera.quaternion.copy(saved.rotation)
      camera.far = saved.far
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
  }, [camera, flight, saved])
  useEffect(
    () => () => {
      for (const cloud of clouds) cloud.dispose()
    },
    [clouds],
  )
  useFrame(
    ({ size }, delta) => {
      const time = advance(delta, size.width, size.height)
      if (flight) {
        const p = flight.eye
        camera.position.set(p.x, p.y, p.z)
        camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
        // Turn from the actual held view into the passage and back along the reverse arc.
        const t = Math.min(1, flight.progress * 2.5)
        if (t < 1) camera.quaternion.slerp(saved.rotation, 1 - t * t * (3 - 2 * t))
        camera.updateMatrixWorld()
      }
      for (const cloud of clouds) cloud.update(camera, size.height, time)
    },
    flight ? -1 : 0,
  )
  return (
    <>
      {clouds.map((cloud, i) => (
        <primitive key={i} object={cloud.mesh} />
      ))}
      {onEnter && hitRadius > 0 && (
        <mesh
          onClick={(event) => {
            if (event.delta > 5) return
            event.stopPropagation()
            onEnter()
          }}
        >
          <sphereGeometry args={[hitRadius, 16, 12]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      )}
    </>
  )
}
