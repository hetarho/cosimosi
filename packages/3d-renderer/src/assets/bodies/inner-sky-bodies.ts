// The two bodies of the inner sky (one-universe prototype): the `core-glow`, one light at the
// universe centre where every published gist overlaps when seen from outside, and the `inner-star`,
// one sparkle per published gist around a viewer standing inside that light.
//
// Both are light on a unit sphere, additive, testing depth without writing it, and both read one
// fade uniform the layer sets per frame so the crossing can hand the light from one to the other
// without rebuilding a material (a uniform's value is not a pipeline compile). TSL only (VIS-21).
//
// The inner star is deliberately unlike every other body: a four-pointed sparkle with a small hot
// nucleus, the same size and the same light for every gist — only its tint differs. An episodic
// star is a seed-shaped solid and a filament is a line, so neither can be mistaken for it (VIS-31),
// and nothing in it says one gist matters more than another.
import { float, mix, normalView, positionViewDirection, uniform, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'

import type { VisualBodySource } from '../../asset-source.ts'
import { attributeVec3Node } from '../../tsl.ts'

/** Per-instance tint of an inner star (vec3, linear 0..1) — its memory's emotion colour. */
export const INNER_STAR_INSTANCE_TINT = 'aInnerStarTint'
/** Per-instance tint of the core glow's haze (vec3, linear 0..1). */
export const CORE_GLOW_INSTANCE_TINT = 'aCoreGlowTint'

/** A body source whose whole layer fades together through one uniform. */
export interface FadingBodySource extends VisualBodySource {
  /** 0 is dark, 1 full light. Cheap: it writes a uniform, it compiles nothing. */
  setFade(value: number): void
}

// The sparkle's grammar — visual, so it lives here rather than in values.yaml.
/** How tightly the nucleus gathers; the higher, the smaller the hot point. */
const SPARKLE_NUCLEUS_CONCENTRATION = 90
/** The nucleus's light. It alone crosses the bloom threshold, equally for every star. */
const SPARKLE_NUCLEUS_GAIN = 1.6
/** Half-width of a spike, in units of the body radius. */
const SPARKLE_SPIKE_WIDTH = 0.045
/** A spike's light at its root; it falls to nothing at the rim. Under the bloom threshold. */
const SPARKLE_SPIKE_GAIN = 0.55
/** The soft halo around the nucleus, and how wide it spreads. */
const SPARKLE_HALO_GAIN = 0.18
const SPARKLE_HALO_SPREAD = 10
/** How far the nucleus whitens the tint, so the hot point reads as light rather than paint. */
const SPARKLE_NUCLEUS_WHITENING = 0.7

/** The glow's nucleus, warm core and wide haze: gather, then gain. */
const GLOW_NUCLEUS_CONCENTRATION = 160
const GLOW_NUCLEUS_GAIN = 1.4
const GLOW_CORE_CONCENTRATION = 22
const GLOW_CORE_GAIN = 0.45
const GLOW_HAZE_SPREAD = 4
const GLOW_HAZE_GAIN = 0.12
/** The warm white the glow's core burns at, linear RGB. */
const GLOW_CORE_COLOR: readonly [number, number, number] = [1, 0.86, 0.7]

/**
 * Where a fragment of a sphere lies on the disc it projects to, in units of the radius: `r2` is the
 * squared distance from the disc centre, `u` and `v` the offsets along the screen's right and up.
 * Measured against each fragment's own view ray, so a body off the view axis keeps its shape.
 */
function discCoordinates() {
  const view = positionViewDirection
  const facing = normalView.dot(view)
  const impact = normalView.sub(view.mul(facing))
  const upAxis = vec3(0, 1, 0).sub(view.mul(view.y)).normalize()
  const rightAxis = upAxis.cross(view)
  return {
    u: impact.dot(rightAxis),
    v: impact.dot(upAxis),
    r2: facing.mul(facing).oneMinus().clamp(0, 1),
  }
}

type DiscRadius = ReturnType<typeof discCoordinates>['r2']

/** 1 / (1 + k·r²)² — a concentrated lobe with long, soft wings. */
function lobe(r2: DiscRadius, concentration: number) {
  const profile = r2.mul(concentration).add(1)
  return float(1).div(profile.mul(profile))
}

function createFadeUniform() {
  return uniform(1)
}

type FadeUniform = ReturnType<typeof createFadeUniform>

function additive(material: THREE.MeshBasicNodeMaterial): THREE.MeshBasicNodeMaterial {
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  return material
}

function buildInnerStar(fade: FadeUniform): THREE.Mesh {
  const material = additive(new THREE.MeshBasicNodeMaterial())
  const tint = attributeVec3Node(INNER_STAR_INSTANCE_TINT)
  const { u, v, r2 } = discCoordinates()
  const nucleus = lobe(r2, SPARKLE_NUCLEUS_CONCENTRATION)
  const width2 = SPARKLE_SPIKE_WIDTH * SPARKLE_SPIKE_WIDTH
  const horizontal = v.mul(v).div(width2).negate().exp().mul(u.abs().oneMinus().clamp(0, 1).pow(2))
  const vertical = u.mul(u).div(width2).negate().exp().mul(v.abs().oneMinus().clamp(0, 1).pow(2))
  const halo = float(SPARKLE_HALO_GAIN).div(r2.mul(SPARKLE_HALO_SPREAD).add(1))
  const light = nucleus
    .mul(SPARKLE_NUCLEUS_GAIN)
    .add(horizontal.add(vertical).mul(SPARKLE_SPIKE_GAIN))
    .add(halo)
  const color = mix(tint, vec3(1, 1, 1), nucleus.mul(SPARKLE_NUCLEUS_WHITENING))
  material.colorNode = color.mul(light)
  // The rim fades out before the sphere's silhouette can draw a disc.
  const envelope = r2.oneMinus()
  material.opacityNode = envelope.mul(envelope).mul(fade)
  return new THREE.Mesh(new THREE.SphereGeometry(1, 20, 20), material)
}

function buildCoreGlow(fade: FadeUniform): THREE.Mesh {
  const material = additive(new THREE.MeshBasicNodeMaterial())
  // Both walls: from outside the light doubles through the body; from inside the viewer still sees
  // the shell around them, which is what fills the frame on the way through.
  material.side = THREE.DoubleSide
  const tint = attributeVec3Node(CORE_GLOW_INSTANCE_TINT)
  const { r2 } = discCoordinates()
  const nucleus = lobe(r2, GLOW_NUCLEUS_CONCENTRATION).mul(GLOW_NUCLEUS_GAIN)
  const core = lobe(r2, GLOW_CORE_CONCENTRATION).mul(GLOW_CORE_GAIN)
  const haze = float(GLOW_HAZE_GAIN).div(r2.mul(GLOW_HAZE_SPREAD).add(1))
  material.colorNode = vec3(1, 1, 1)
    .mul(nucleus)
    .add(vec3(...GLOW_CORE_COLOR).mul(core))
    .add(tint.mul(haze))
  const envelope = r2.oneMinus()
  material.opacityNode = envelope.mul(envelope).mul(fade)
  return new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), material)
}

function fadingSource(build: (fade: FadeUniform) => THREE.Mesh): FadingBodySource {
  // One uniform per source: every mesh this source resolves reads it, so the layer fades as one.
  const fade = createFadeUniform()
  return {
    resolve: () => build(fade),
    setFade(value: number) {
      fade.value = value
    },
  }
}

/** The inner star: a four-pointed sparkle on a unit sphere, tinted per instance. */
export function createInnerStarBodySource(): FadingBodySource {
  return fadingSource(buildInnerStar)
}

/** The core glow: a white nucleus, a warm core and a haze in the gists' mixed tint, both walls lit. */
export function createCoreGlowBodySource(): FadingBodySource {
  return fadingSource(buildCoreGlow)
}
