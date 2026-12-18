import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  cameraPosition,
  dot,
  exp2,
  float,
  positionGeometry,
  sin,
  uniform,
  uv,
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
  revision: number
  gain: number
}
type Volume = {
  sky: string
  clouds: LightCloud[]
  segments: Float32Array
  lines: number
  eye: { x: number; y: number; z: number; pitch: number; yaw: number }
  time: number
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
  const sizes = g.getAttribute('diameter')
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
  mat.positionNode = p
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
  let lastPalette = -1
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
      if ((star || data.kind === 'gas') && lastPalette !== data.revision) {
        lastPalette = data.revision
        colour.needsUpdate = true
        sizes.needsUpdate = true
      }
    },
    dispose() {
      mat.dispose()
      g.dispose()
      plane.dispose()
    },
  }
}

// Render each population in a single draw. The sky follows translation, so only
// local particles have parallax. Camera rotation applies equally to both.
export function StellarVolume({
  volume,
  advance,
}: {
  volume: Volume
  advance: (dt: number, width: number, height: number) => void
}) {
  const sky = useRef<THREE.Mesh>(null)
  const clouds = useMemo(() => volume.clouds.map(makeCloud), [volume])
  const lines = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(volume.segments, 3))
    const material = new THREE.LineBasicMaterial({
      color: 0x80bcff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
    return new THREE.LineSegments(geometry, material)
  }, [volume])
  const dome = useMemo(
    () => new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, color: 0x070918 }),
    [],
  )
  useEffect(() => {
    let cancelled = false
    const image = new THREE.TextureLoader().load(volume.sky, (tex) => {
      if (cancelled) return
      tex.colorSpace = THREE.SRGBColorSpace
      dome.map = tex
      dome.color.set(0xffffff)
      dome.needsUpdate = true
    })
    return () => {
      cancelled = true
      image.dispose()
      dome.dispose()
    }
  }, [dome, volume.sky])
  useEffect(
    () => () => {
      for (const cloud of clouds) cloud.dispose()
      lines.geometry.dispose()
      lines.material.dispose()
    },
    [clouds, lines],
  )
  useFrame(({ camera, size }, dt) => {
    advance(dt, size.width, size.height)
    const p = volume.eye
    camera.position.set(p.x, p.y, p.z)
    camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    sky.current?.position.copy(camera.position)
    for (const cloud of clouds) cloud.update(camera, size.height, volume.time)
    lines.visible = volume.lines > 0
    lines.material.opacity = volume.lines
  }, -1)
  return (
    <>
      <mesh ref={sky} material={dome} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[14000, 112, 76]} />
      </mesh>
      <primitive object={lines} />
      {clouds.map((item, i) => (
        <primitive key={i} object={item.mesh} />
      ))}
    </>
  )
}
