import { useEffect, useMemo } from 'react'
import * as THREE from 'three/webgpu'

export interface RingLinesProps {
  /** Ring centres, interleaved xyz (stride 3). */
  readonly centers: Float32Array
  /** One radius for every ring. */
  readonly radius: number
  /** The axis every ring lies across. */
  readonly normal: readonly [number, number, number]
  /** Linear RGB, added to the frame. */
  readonly color: readonly [number, number, number]
  readonly segments?: number
}

const DEFAULT_SEGMENTS = 96

/** Every ring's segments, as line-segment pairs, in one position array. Pure. */
export function ringLinePositions(
  centers: Float32Array,
  radius: number,
  normal: readonly [number, number, number],
  segments: number,
): Float32Array {
  const count = Math.floor(centers.length / 3)
  const axis = new THREE.Vector3(...normal).normalize()
  const helper = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const u = new THREE.Vector3().crossVectors(helper, axis).normalize()
  const v = new THREE.Vector3().crossVectors(axis, u).normalize()
  const out = new Float32Array(count * segments * 6)
  let k = 0
  for (let ring = 0; ring < count; ring++) {
    const cx = centers[ring * 3] ?? 0
    const cy = centers[ring * 3 + 1] ?? 0
    const cz = centers[ring * 3 + 2] ?? 0
    for (let s = 0; s < segments; s++) {
      for (const step of [s, s + 1]) {
        const angle = (step / segments) * Math.PI * 2
        const c = Math.cos(angle) * radius
        const d = Math.sin(angle) * radius
        out[k++] = cx + u.x * c + v.x * d
        out[k++] = cy + u.y * c + v.y * d
        out[k++] = cz + u.z * c + v.z * d
      }
    }
  }
  return out
}

// Shared R3F layer: a set of equal circles across one axis — a passage's rings — as ONE line-segment
// draw with one additive, depth-ignoring material. Hairline-thin and of one colour, so no ring reads
// brighter or thicker than another. Nothing is mounted while there is no ring (VIS-30).
export function RingLines({
  centers,
  radius,
  normal,
  color,
  segments = DEFAULT_SEGMENTS,
}: RingLinesProps) {
  const [nx, ny, nz] = normal
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(ringLinePositions(centers, radius, [nx, ny, nz], segments), 3),
    )
    return geo
  }, [centers, radius, nx, ny, nz, segments])
  const [r, g, b] = color
  const material = useMemo(
    () =>
      new THREE.LineBasicNodeMaterial({
        color: new THREE.Color(r, g, b),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    [r, g, b],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  if (centers.length < 3) return null
  return (
    <lineSegments geometry={geometry} material={material} frustumCulled={false} dispose={null} />
  )
}
