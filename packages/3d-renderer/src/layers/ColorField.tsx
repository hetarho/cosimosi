import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { cameraPosition, clamp, dot, float, normalize, positionWorld, sqrt, uv } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { volumeScattering } from '../shader-art/volume.ts'
import { attributeFloatNode, attributeVec3Node } from '../tsl.ts'
import {
  createInstanceFrameKey,
  recordInstanceFrame,
  resetInstanceFrame,
  sameInstanceFrame,
  createCameraRevision,
  updateCameraRevision,
} from './instance-frame-gate.ts'

import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'

/** Per-contributor emotion color (vec3, linear 0..1) — filled by the field's tints channel. */
const FIELD_INSTANCE_TINT = 'aFieldTint'
const FIELD_INSTANCE_RADIUS = 'aFieldRadius'

export interface ColorFieldProps {
  /** The live simulation coordinate buffer (interleaved xyz, stride 3), read per frame. */
  readonly positions: CoordinateBufferRef
  /** Active contributor count; only the first `count` entries of the arrays below are drawn. */
  readonly count: number
  /**
   * Absolute node index into the coordinate buffer for each contributor (a contributor may be
   * any slot, since callers select the strongest — so this is not a contiguous range).
   */
  readonly nodeIndices: Int32Array | null
  /** Per-contributor color, linear RGB (stride 3). */
  readonly tints: Float32Array | null
  /** Per-contributor bleed radius in world units — the instance scale (wider = stronger). */
  readonly radii: Float32Array | null
  /** Local-region density falloff sharpness; higher keeps a denser core. Caller-supplied
   * (from generated config) — no in-code default, so the field can never render tuning that
   * silently disagrees with values.yaml. */
  readonly falloffExponent: number
  /** Overall ambient amplitude of the field (caller-supplied from generated config). */
  readonly baseIntensity: number
  /** Kernel silhouette tessellation (the per-platform fidelity lever; mobile lower;
   * caller-supplied from generated config). */
  readonly resolution: number
}

// Shared R3F layer: the domain-agnostic color field. Colors in, pixels out — no emotion, no
// palette, no domain import (the scalars are parameters). Each contributor is a soft view-facing
// glow kernel at a coordinate-buffer position, scaled by its bleed radius; the kernels composite
// ADDITIVELY behind the bodies, so overlapping regions sum and bleed rather than collapsing to a
// mean and the overall tone is whatever the framebuffer accumulates — emergent, never stored.
// Positions are read per frame from the coordinate buffer into instance matrices (§3.3), so
// coordinates never pass through React state; the field neither drives the sim nor writes back.
// A background layer (renderOrder -2, depth off) so the latent field (-1) and every real body
// draw on top. Authored in TSL (one source → WGSL + GLSL); no raw-GLSL fork.
export function ColorField({
  positions,
  count,
  nodeIndices,
  tints,
  radii,
  falloffExponent,
  baseIntensity,
  resolution,
}: ColorFieldProps) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null)
  const matrix = useMemo(() => new THREE.Matrix4(), [])
  const position = useMemo(() => new THREE.Vector3(), [])
  const rotation = useMemo(() => new THREE.Quaternion(), [])
  const scale = useMemo(() => new THREE.Vector3(), [])
  // A zero-scale matrix collapses an instance to a point (invisible) — used for contributors whose
  // coordinate isn't in the live buffer yet, so they never draw a glow at the world origin.
  const zeroMatrix = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), [])
  const segments = Math.max(3, Math.round(resolution))
  const instanceCount = Math.max(1, count)
  const attachMesh = useCallback((mesh: THREE.InstancedMesh | null) => {
    meshRef.current = mesh
    if (mesh) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.count = 0
      mesh.visible = false
    }
  }, [])

  const geometry = useMemo(() => new THREE.CircleGeometry(1, segments), [segments])
  const material = useMemo(() => {
    const mat = new THREE.MeshBasicNodeMaterial()
    mat.transparent = true
    mat.blending = THREE.AdditiveBlending
    mat.depthWrite = false
    mat.depthTest = false
    const tint = attributeVec3Node(FIELD_INSTANCE_TINT).toVarying('vFieldTint')
    // The centred, view-facing disc reconstructs a spherical chord through the gas. Its
    // midpoint projects onto the memory at any camera angle.
    const centered = uv().sub(float(0.5)).mul(float(2))
    const radiusSquared = dot(centered, centered)
    const facing = sqrt(clamp(float(1).sub(radiusSquared), float(0), float(1)))
    const worldRadius = attributeFloatNode(FIELD_INSTANCE_RADIUS).toVarying('vFieldRadius')
    const ray = normalize(cameraPosition.sub(positionWorld))
    const halfChord = facing.mul(worldRadius)
    const gasScale = 0.29
    const start = positionWorld.sub(ray.mul(halfChord)).mul(gasScale)
    const scattering = volumeScattering(start, ray, halfChord.mul(2 * gasScale))
    // Light gathers along the folds of the gas column. Denser gas keeps a wider wash
    // between them, so the folds dissolve into the surrounding cloud.
    const fold = scattering.sub(0.98).abs().smoothstep(0.08, 0.62).oneMinus()
    const cloud = scattering.smoothstep(0.45, 1.56)
    const envelope = fold.mul(0.49).add(cloud.mul(0.38)).add(0.13)
    // The envelope is at most one. Blending it in away from the centre leaves the
    // radial peak on the memory while the outer gas varies with the world-space column.
    const outerWeight = radiusSquared.smoothstep(0.006, 0.28)
    const gas = float(1).sub(outerWeight.mul(envelope.oneMinus()))
    // Fade before the inscribed edge of the lower-resolution disc becomes visible.
    const feather = facing.smoothstep(0.32, 0.7)
    mat.colorNode = tint
    mat.opacityNode = facing
      .pow(float(falloffExponent))
      .mul(gas)
      .mul(feather)
      .mul(baseIntensity * 0.74)
    return mat
  }, [falloffExponent, baseIntensity])

  // Upload per-contributor tints as an instance attribute (not per frame): reuse the live buffer
  // in place when the count is unchanged, otherwise create a fresh attribute sized to capacity.
  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh || !tints || count <= 0) return
    const existing = mesh.geometry.getAttribute(FIELD_INSTANCE_TINT) as
      THREE.InstancedBufferAttribute | undefined
    if (existing && existing.array.length === tints.length) {
      ;(existing.array as Float32Array).set(tints)
      existing.needsUpdate = true
    } else {
      // A count change remounts the mesh but keeps the memoized geometry, so the previous tint
      // attribute is still attached — dispose its GPU buffer before replacing it, or it leaks (the
      // geometry.dispose cleanup below runs on geometry replacement or unmount, not a count change).
      existing?.dispose()
      mesh.geometry.setAttribute(FIELD_INSTANCE_TINT, new THREE.InstancedBufferAttribute(tints, 3))
    }
    if (radii) {
      const radiusAttribute = mesh.geometry.getAttribute(FIELD_INSTANCE_RADIUS) as
        THREE.InstancedBufferAttribute | undefined
      if (radiusAttribute && radiusAttribute.array.length === radii.length) {
        ;(radiusAttribute.array as Float32Array).set(radii)
        radiusAttribute.needsUpdate = true
      } else {
        radiusAttribute?.dispose()
        mesh.geometry.setAttribute(
          FIELD_INSTANCE_RADIUS,
          new THREE.InstancedBufferAttribute(radii, 1),
        )
      }
    }
  }, [geometry, tints, radii, count, instanceCount])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const lastFrame = useMemo(() => createInstanceFrameKey(), [])
  const nextFrame = useMemo(() => createInstanceFrameKey(), [])
  const cameraFrame = useMemo(() => createCameraRevision(), [])
  const lastMesh = useRef<THREE.InstancedMesh | null>(null)
  const frameChannels = useMemo(
    () => ({ nodeIndices, radii, geometry }),
    [nodeIndices, radii, geometry],
  )
  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const buffer = positions.current
    if (!buffer || !nodeIndices || !radii || count <= 0) {
      mesh.visible = false
      resetInstanceFrame(lastFrame)
      return
    }
    camera.getWorldQuaternion(rotation)
    if (lastMesh.current !== mesh) {
      resetInstanceFrame(lastFrame)
      lastMesh.current = mesh
    }
    nextFrame.buffer = buffer
    nextFrame.bufferVersion = positions.version ?? Number.NaN
    nextFrame.channels = frameChannels
    nextFrame.count = count
    nextFrame.firstNodeIndex = 0
    nextFrame.scale = 1
    nextFrame.animationRevision = updateCameraRevision(
      cameraFrame,
      rotation.x,
      rotation.y,
      rotation.z,
      rotation.w,
    )
    if (sameInstanceFrame(lastFrame, nextFrame)) return
    for (let i = 0; i < count; i++) {
      const offset = (nodeIndices[i] ?? 0) * 3
      // No live coordinate for this contributor yet — e.g. a memory inserted optimistically before
      // the next GetUniverse read grew the buffer. Draw it at zero scale (invisible) rather than
      // piling its glow at the world origin.
      if (offset < 0 || offset + 2 >= buffer.length) {
        mesh.setMatrixAt(i, zeroMatrix)
        continue
      }
      const size = radii[i] ?? 0
      position.set(buffer[offset] ?? 0, buffer[offset + 1] ?? 0, buffer[offset + 2] ?? 0)
      scale.setScalar(size)
      // A screen-parallel billboard keeps the disc's alpha peak exactly on the contributor's
      // projected coordinate, even when the camera orbits and the contributor sits off-axis.
      matrix.compose(position, rotation, scale)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.count = count
    mesh.visible = true
    mesh.instanceMatrix.needsUpdate = true
    recordInstanceFrame(lastFrame, nextFrame)
  })

  return (
    <instancedMesh
      key={instanceCount}
      ref={attachMesh}
      args={[geometry, material, instanceCount]}
      frustumCulled={false}
      renderOrder={-2}
    />
  )
}
