// Inner-star body (one-universe prototype): a gist seen from inside the core glow. It wears the gist
// body's own light — the same tint and softness channels, the same falloff — so an inner star reads
// as the gist it is and never as a seed-shaped episodic star or a filament (VIS-31). What it adds is
// distance: past `nearDistance` its light falls with the square of the distance, the way a farther
// light does, and it is gone by `reach`. That one rule is how a star stepping back along its own
// direction dims without being recoloured, and how the gists overlapping at the centre leave the
// glow to speak for them from outside. TSL only (VIS-21).
import { float, positionView } from 'three/tsl'
import * as THREE from 'three/webgpu'

import type { VisualBodySource } from '../../asset-source.ts'
import { attributeVec3Node } from '../../tsl.ts'
import {
  GIST_INSTANCE_TINT,
  gistGlowColor,
  gistRadialDistanceSquared,
  gistSoftnessChannel,
} from './gist-star-body.ts'

export interface InnerStarBodyOptions {
  /** Distance (world units) inside which the star shows its full light. */
  readonly nearDistance: number
  /** Distance at which its light has fallen to nothing. */
  readonly reach: number
}

/** Where the far fade begins, as a share of the reach. */
const FADE_START = 0.6
/** Sphere tessellation — the gist body's own. */
const SPHERE_SEGMENTS = 20

function createInnerStarMaterial({
  nearDistance,
  reach,
}: InnerStarBodyOptions): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial()
  const tint = attributeVec3Node(GIST_INSTANCE_TINT)
  const softness = gistSoftnessChannel()
  const radiusSquared = gistRadialDistanceSquared()

  const distance = positionView.length()
  const near = float(nearDistance)
  const ratio = near.div(distance.max(near))
  const fade = distance.smoothstep(reach * FADE_START, reach).oneMinus()
  material.colorNode = gistGlowColor(tint, softness, radiusSquared).mul(ratio.mul(ratio).mul(fade))

  const envelope = radiusSquared.oneMinus()
  material.opacityNode = envelope.mul(envelope)
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  return material
}

export function createInnerStarBodySource(options: InnerStarBodyOptions): VisualBodySource {
  return {
    resolve(): THREE.Mesh {
      return new THREE.Mesh(
        new THREE.SphereGeometry(1, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
        createInnerStarMaterial(options),
      )
    },
  }
}
