import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { exp2, mix, uniform, uv } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { asFloatNode, asVec3Node } from '../tsl.ts'

export interface GlowSpriteProps {
  /** World centre of the light. */
  readonly position: readonly [number, number, number]
  /** World half-size of the sprite; the light fades to nothing at its edge. */
  readonly radius: number
  /** Linear RGB of the core, of the wide light around it, and of its outer reach. */
  readonly core: readonly [number, number, number]
  readonly halo: readonly [number, number, number]
  readonly edge: readonly [number, number, number]
  /** Peak gain of the core and of the halo. */
  readonly coreGain: number
  readonly haloGain: number
  readonly visible?: boolean
}

/** How quickly the core and the halo fall off across the sprite (exp2 of −k·r²). */
const CORE_SHARPNESS = 38
const HALO_SHARPNESS = 3.2

/**
 * The glow's look: a tight core over a wide soft halo that drifts from `halo` to `edge` outward, with
 * an envelope that reaches zero before the quad's rim so no square edge ever shows. Every input is a
 * uniform, so two sprites of different colour share one pipeline. TSL only (VIS-21).
 */
function createGlowMaterial() {
  const core = uniform(new THREE.Color())
  const halo = uniform(new THREE.Color())
  const edge = uniform(new THREE.Color())
  const coreGain = uniform(1)
  const haloGain = uniform(0.3)
  const centred = uv().sub(0.5).mul(2)
  const r2 = asFloatNode(centred.dot(centred))
  const coreLight = exp2(r2.mul(-CORE_SHARPNESS)).mul(coreGain)
  const haloLight = exp2(r2.mul(-HALO_SHARPNESS)).mul(haloGain)
  const envelope = r2.oneMinus().clamp(0, 1)
  const haloColor = mix(asVec3Node(halo), asVec3Node(edge), r2.sqrt().clamp(0, 1))
  const material = new THREE.MeshBasicNodeMaterial()
  material.colorNode = asVec3Node(core)
    .mul(coreLight)
    .add(haloColor.mul(haloLight))
    .mul(envelope.mul(envelope))
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  return { material, uniforms: { core, halo, edge, coreGain, haloGain } }
}

// Shared R3F layer: one camera-facing light at a fixed world point — one quad, one draw, no pick.
// The host decides whether its core crosses the bloom threshold and says why; the halo is meant to
// stay under it (VIS-35).
export function GlowSprite({
  position,
  radius,
  core,
  halo,
  edge,
  coreGain,
  haloGain,
  visible = true,
}: GlowSpriteProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), [])
  const glow = useMemo(() => createGlowMaterial(), [])
  useEffect(
    () => () => {
      geometry.dispose()
      glow.material.dispose()
    },
    [geometry, glow],
  )
  useEffect(() => {
    glow.uniforms.core.value.setRGB(...core)
    glow.uniforms.halo.value.setRGB(...halo)
    glow.uniforms.edge.value.setRGB(...edge)
    glow.uniforms.coreGain.value = coreGain
    glow.uniforms.haloGain.value = haloGain
  }, [glow, core, halo, edge, coreGain, haloGain])

  useFrame(({ camera }) => {
    if (visible) mesh.current?.quaternion.copy(camera.quaternion)
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={glow.material}
      position={[position[0], position[1], position[2]]}
      scale={radius}
      visible={visible}
      dispose={null}
    />
  )
}
