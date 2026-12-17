import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { float, mix, uniform, uv, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'

export interface HaloSpriteProps {
  /** World point the halo is centred on. */
  readonly center: readonly [number, number, number]
  /** World radius of the halo's light. A camera inside it sees the light fill the frame. */
  readonly radius: number
  /** Polled every frame: the halo's light as a multiple of its authored light. 0 hides it. */
  readonly getIntensity: () => number
  /** The colour at the heart of the light and the colour its wings fade toward (linear RGB). */
  readonly coreColor: readonly [number, number, number]
  readonly edgeColor: readonly [number, number, number]
}

/** Steepness of the bright nucleus: 1 / (1 + k·r²)². */
const NUCLEUS_SHARPNESS = 30
/**
 * The nucleus's peak light. Above the bloom threshold on purpose: the halo is the one entrance and
 * has to read as the brightest point in the sky — but it is ONE point whatever sits inside it, so the
 * bloom it adds is bounded.
 */
const NUCLEUS_GAIN = 1.1
/** The wings' peak light, kept under the bloom threshold so the web behind stays legible (VIS-35). */
const WING_GAIN = 0.18
/** Where the heart's colour has fully given way to the edge colour, as a share of the radius. */
const TONE_RAMP_END = 0.7
/** Where the light reaches nothing, as a share of the radius — the quad's edge never shows. */
const EDGE_FADE_START = 0.8
/** How far in front of the camera the halo rides once the camera is inside it, × its radius. */
const INSIDE_DISTANCE = 0.25
/** The largest the inside halo grows, × its radius, before it simply covers the frame. */
const INSIDE_MAX_SCALE = 4_000
/** Hidden below this light. */
const VISIBLE_FLOOR = 0.001

function createHaloMaterial(
  coreColor: HaloSpriteProps['coreColor'],
  edgeColor: HaloSpriteProps['edgeColor'],
) {
  const intensity = uniform(0)
  const material = new THREE.MeshBasicNodeMaterial()
  const r = uv().sub(0.5).length().mul(2)
  const r2 = r.mul(r)
  const lobe = r2.mul(NUCLEUS_SHARPNESS).add(1)
  const nucleus = float(1).div(lobe.mul(lobe)).mul(NUCLEUS_GAIN)
  const wing = r.oneMinus().clamp(0, 1)
  const light = nucleus.add(wing.mul(wing).mul(WING_GAIN))
  const tone = mix(vec3(...coreColor), vec3(...edgeColor), r.smoothstep(0, TONE_RAMP_END))
  const fade = r.smoothstep(EDGE_FADE_START, 1).oneMinus()
  material.colorNode = tone.mul(light.mul(fade).mul(intensity))
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  material.depthTest = false
  return { material, intensity }
}

/**
 * Shared R3F layer: one round light a camera can fly into. From outside it is a billboard at its
 * centre — a bright nucleus with soft wings. Once the camera is inside its radius it rides just in
 * front of the camera at the size it would have had, so as the camera nears the centre the frame
 * fills with the light's heart. One quad, one material; its light is a uniform, so a crossing
 * animates it without a rebuild (VIS-9's one-material rule).
 */
export function HaloSprite({
  center,
  radius,
  getIntensity,
  coreColor,
  edgeColor,
}: HaloSpriteProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), [])
  const { material, intensity } = useMemo(
    () => createHaloMaterial(coreColor, edgeColor),
    [coreColor, edgeColor],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const centreVec = useMemo(() => new THREE.Vector3(), [])
  const toCentre = useMemo(() => new THREE.Vector3(), [])
  const forward = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera }) => {
    const sprite = mesh.current
    if (!sprite) return
    const light = getIntensity()
    sprite.visible = light > VISIBLE_FLOOR
    if (!sprite.visible) return
    intensity.value = light
    centreVec.set(center[0], center[1], center[2])
    toCentre.copy(centreVec).sub(camera.position)
    const distance = toCentre.length()
    if (distance >= radius) {
      sprite.position.copy(centreVec)
      sprite.scale.setScalar(radius)
    } else {
      // Inside: keep the angular size the halo would have at this distance, in front of the view.
      const ahead = radius * INSIDE_DISTANCE
      camera.getWorldDirection(forward)
      sprite.position.copy(camera.position).addScaledVector(forward, ahead)
      sprite.scale.setScalar(
        Math.min(radius * INSIDE_MAX_SCALE, (radius * ahead) / Math.max(distance, 1e-4)),
      )
    }
    sprite.quaternion.copy(camera.quaternion)
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      visible={false}
      dispose={null}
    />
  )
}
