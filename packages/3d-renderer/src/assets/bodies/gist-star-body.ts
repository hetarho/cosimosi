// Gist-star body: the neocortical gist version of an episodic memory — a soft, diffuse glow
// ball, deliberately a DISTINCT body from the episodic seed-form star: abstraction is expressed
// by z-rise + this softer look, never by reparameterizing the seed shape [V5]. Color is the
// memory's emotion tint fed per instance ([M3][I3]); softness is fed per instance so deeper
// stages read progressively more diffuse. Size is applied by the layer as per-instance scale,
// so this body is authored at unit radius. TSL only (one source → WGSL + GLSL, §3.3); the
// falloff graph is code, not config.
import { float, normalView, positionViewDirection } from 'three/tsl'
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

/** The per-instance softness channel, bounded to 0..1. */
export function gistSoftnessChannel() {
  return attributeFloatNode(GIST_INSTANCE_DIFFUSE).clamp(0, 1)
}

/**
 * The gist body's light: its tint over a concentrated point with long luminous wings, spread wider
 * as the gist softens. Shared with every body that shows a gist, so they read as one light.
 */
export function gistGlowColor(
  tint: ReturnType<typeof attributeVec3Node>,
  softness: ReturnType<typeof gistSoftnessChannel>,
  radiusSquared: ReturnType<typeof gistRadialDistanceSquared>,
) {
  // A concentrated point with long luminous wings. The integral of 1/(1 + k·r²)² over a disk
  // scales as 1/(1 + k). Normalizing this central lobe spreads its light as the gist softens.
  const concentration = float(18).sub(softness.mul(13))
  const profile = radiusSquared.mul(concentration).add(1)
  const light = concentration.add(1).mul(0.23).div(profile.mul(profile))
  // The faint outer light persists below the bloom threshold, even when the wider nucleus no
  // longer feeds the post-process glow. Stage changes the spread within the strength-owned shell.
  const haze = softness.mul(softness).mul(softness).mul(0.3).add(0.025)
  return tint.mul(light.add(haze))
}

function createGistMaterial(): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial()
  const tint = attributeVec3Node(GIST_INSTANCE_TINT)
  const softness = gistSoftnessChannel()
  const radiusSquared = gistRadialDistanceSquared()
  material.colorNode = gistGlowColor(tint, softness, radiusSquared)

  // The envelope vanishes before the mesh silhouette can trace a hard disk over the background.
  const envelope = radiusSquared.oneMinus()
  material.opacityNode = envelope.mul(envelope)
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
