// A memory's hue and strength own the light and its size. The default gist
// has no seed geometry. Its optical halo widens with the published stage.
import { float, normalView, positionViewDirection, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'

import type { VisualBodySource } from '../../asset-source.ts'
import { attributeFloatNode, attributeVec3Node } from '../../tsl.ts'

/** Per-instance emotion color (vec3, linear 0..1) — filled by the gist layer's channels. */
export const GIST_INSTANCE_TINT = 'aGistTint'
/** Per-instance softness (float 0..1) — deeper gist stages feed a higher value [V5]. */
export const GIST_INSTANCE_DIFFUSE = 'aGistDiffuse'

/** Squared impact radius on the projected sphere. The normal and the view ray move with the
 *  observer, so a translated camera/body pair sees exactly the same light, even off the view axis. */
export function gistRadialDistanceSquared() {
  const facing = normalView.dot(positionViewDirection).clamp(0, 1)
  return facing.mul(facing).oneMinus()
}

function createGistMaterial(): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial()
  const tint = attributeVec3Node(GIST_INSTANCE_TINT)
  const softness = attributeFloatNode(GIST_INSTANCE_DIFFUSE).clamp(0, 1)
  // Resolve the projected normal in the plane perpendicular to the ray. This
  // keeps the centre on the pick target even for stars at the edge of the view.
  const ray = positionViewDirection
  const right = vec3(ray.z, 0, ray.x.negate()).normalize()
  const up = ray.cross(right)
  const u = normalView.dot(right)
  const v = normalView.dot(up)
  const radiusSquared = u.mul(u).add(v.mul(v)).clamp(0, 1)
  const radius = radiusSquared.sqrt()
  // Keep distant cores and the fine diffraction lines at least a pixel wide.
  // A brighter point inside a restrained halo leaves dark gaps between neighbours.
  const pixel = u.fwidth().max(v.fwidth()).min(0.25)
  const width = softness.mul(softness).mul(0.055).add(0.023).max(pixel.mul(0.72))
  const core = radiusSquared.div(width.mul(width)).negate().exp2()
  const wings = radius.mul(softness.mul(4).sub(13)).exp2()
  const line = pixel.mul(0.52).max(0.008).add(wings.mul(0.036))
  const horizontal = v.abs().div(line).add(u.abs().mul(4.5)).negate().exp2()
  const vertical = u.abs().div(line).add(v.abs().mul(3.2)).negate().exp2()
  const rays = horizontal.add(vertical).mul(float(1.45).sub(softness))
  const light = core
    .mul(float(6.5).sub(softness.mul(3)))
    .add(wings.mul(1.15))
    .add(rays)
  material.colorNode = tint.mul(light)

  // The edge of the shared unit sphere never draws a visible disc.
  material.opacityNode = radiusSquared.smoothstep(0.16, 1).oneMinus()
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  return material
}

// The gist body is a `shader` source (TSL): a unit sphere carrying the diffuse material.
// The layer instances it and feeds size (scale) / tint / softness per instance.
export function createGistStarBodySource(): VisualBodySource {
  return {
    resolve(): THREE.Mesh {
      return new THREE.Mesh(new THREE.SphereGeometry(1, 20, 20), createGistMaterial())
    },
  }
}
