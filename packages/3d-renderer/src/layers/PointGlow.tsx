import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { dot, float, uniform, uv, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asVec3Node } from '../tsl.ts'

export interface PointGlowProps {
  /** Where the light sits, world units. */
  readonly position: readonly [number, number, number]
  /** World radius the light's wings reach to. */
  readonly radius: number
  /** The wings' colour, linear RGB; the core is a fixed warm white. */
  readonly tint: readonly [number, number, number]
  /** Polled every frame, 0..1: how much of the light shows. At zero it is not drawn at all. */
  readonly getPresence: () => number
}

/** The core's colour, linear RGB: a warm white, so the light reads as light before it reads as hue. */
const CORE_COLOR: readonly [number, number, number] = [1, 0.95, 0.88]
/**
 * The core's peak, deliberately over the skin's bloom threshold (0.4): this is the one light in the
 * scene meant to read as a source, and a bloomed core is what makes a point read as bright rather
 * than as a pale disc. Its amplitude is fixed — it never sums with how much it stands for.
 */
const CORE_GAIN = 1.5
/** How tightly the core gathers: half its peak at about a tenth of the radius. */
const CORE_CONCENTRATION = 45
/** The tinted wings' peak, under the bloom threshold so the colour stays a haze, never a bloom. */
const WING_GAIN = 0.3
/** Below this presence the mesh is hidden rather than drawn black. */
const HIDDEN_PRESENCE = 0.002

// Shared R3F layer: one soft light at a point — a camera-facing quad (one draw, one material) whose
// warm core falls off steeply into wide tinted wings. Additive, testing depth without writing it, so
// a body in front still covers it and nothing behind is hidden by it. The presence uniform moves per
// frame without recompiling; the tint moves only when the caller's colour does. TSL only.
export function PointGlow({ position, radius, tint, getPresence }: PointGlowProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const presence = useMemo(() => uniform(1), [])
  const wingTint = useMemo(() => uniform(new THREE.Vector3(1, 1, 1)), [])
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), [])
  const material = useMemo(() => {
    const mat = new THREE.MeshBasicNodeMaterial()
    mat.transparent = true
    mat.blending = THREE.AdditiveBlending
    mat.depthWrite = false
    const centred = uv().sub(float(0.5)).mul(float(2))
    const radiusSquared = dot(centred, centred)
    const lobe = radiusSquared.mul(float(CORE_CONCENTRATION)).add(float(1))
    const core = float(1).div(lobe.mul(lobe))
    const reach = float(1).sub(radiusSquared).clamp(0, 1)
    const wings = reach.mul(reach).mul(reach)
    const light = vec3(CORE_COLOR[0], CORE_COLOR[1], CORE_COLOR[2])
      .mul(core.mul(float(CORE_GAIN)))
      .add(asVec3Node(wingTint).mul(wings.mul(float(WING_GAIN))))
    mat.colorNode = light.mul(presence)
    // The quad's corners lie outside the circle the light reaches; nothing may trace its edge.
    mat.opacityNode = reach
    return mat
  }, [presence, wingTint])

  useLayoutEffect(() => {
    wingTint.value.set(tint[0], tint[1], tint[2])
  }, [wingTint, tint])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame(({ camera }) => {
    const glow = mesh.current
    if (!glow) return
    const shown = Math.min(1, Math.max(0, getPresence()))
    glow.visible = shown > HIDDEN_PRESENCE
    if (!glow.visible) return
    presence.value = shown
    glow.position.set(position[0], position[1], position[2])
    glow.quaternion.copy(camera.quaternion)
    glow.scale.setScalar(radius)
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      renderOrder={2}
      frustumCulled={false}
      dispose={null}
    />
  )
}
