// Star-shape catalogue — the bench of candidate LOOKS for the episodic-memory big star, so the
// star's visual grammar can be chosen by eye instead of argued in the abstract. Each entry pairs a
// FORM (sphere / polyhedron / spiked or noise-displaced hull) with a SURFACE (relief shimmer, flat
// facets, thin-film sheen, cell veins, needle tips, plasma flow, contour lines, formless haze), and
// every entry reads the SAME per-instance channels — tint, brightness, seed — that the production
// star body reads, so a look can be swapped under a live universe without touching any layer.
//
// `orb` delegates to createStarBodySource, so the ORIGINAL body is in the comparison as the real
// thing rather than a re-typed copy that could drift from it. It is not what ships — `facet` is
// (DEFAULT_STAR_SHAPE below), and that is the entry to change when the shipped star's look moves.
//
// TSL only (one source → WGSL + GLSL, §3.3). Like the shipped bodies, the graph constants here are
// the looks' visual grammar — frequency, relief, gain — not values.yaml tuning, and every body is
// authored at unit radius so the layer applies size as per-instance scale.
//
// COORDINATE SPACES (the trap these bodies are built around): the node pipeline bakes the instance
// transform INTO `positionLocal`, so inside the material it already carries the star's world
// position and world size. Anything body-shaped therefore reads `positionGeometry` / `normalGeometry`
// — the untouched unit-radius attributes — and converts back to world units with the per-instance
// scale channel. Sampling a noise field off `positionLocal` would anchor the surface to the sky
// instead of the star, and turning `positionLocal` would move the star rather than rotate it.
import {
  cameraPosition,
  cross,
  dot,
  float,
  mix,
  normalGeometry,
  normalView,
  normalize,
  positionGeometry,
  positionLocal,
  positionWorld,
  sin,
  time,
  varying,
  vec2,
  vec3,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

import type { VisualBodySource } from '../../asset-source.ts'
import { domainWarp } from '../../shader-art/field.ts'
import { iridescent } from '../../shader-art/finish.ts'
import { seededTurn } from '../../shader-art/motion.ts'
import { fbm01, ridged, worley } from '../../shader-art/noise.ts'
import { cellEdge, contourSteps, isoLine } from '../../shader-art/pattern.ts'
import { asFloatNode, asVec3Node, attributeFloatNode, attributeVec3Node } from '../../tsl.ts'
import {
  STAR_INSTANCE_BRIGHTNESS,
  STAR_EMISSIVE_GAIN,
  STAR_INSTANCE_SEED,
  STAR_INSTANCE_SCALE,
  STAR_INSTANCE_TINT,
  createStarBodySource,
  starLife,
} from './star-body.ts'

const TAU = Math.PI * 2
const RIGID_TURN_SPEED = 2.25

/** The one fixed key light every lit look shades against (unit, body axes == world axes). */
const KEY_LIGHT = normalize(vec3(0.42, 0.74, 0.52))

/** A near-white highlight tint — pushes lit crests off the emotion hue so edges stay crisp under bloom. */
const HIGHLIGHT = vec3(1, 0.97, 0.92)

export interface StarShapeOptions {
  /** Let rigid turns and living surfaces move; false freezes the seed-derived pose. */
  readonly animate?: boolean
}

export interface StarShape {
  /** Stable id (kebab-case), also the body id the layer requests. */
  readonly key: string
  /** Builds this look's body source; each resolve yields a fresh mesh (the layer owns disposal). */
  readonly source: (options: StarShapeOptions) => VisualBodySource
}

// ── per-instance inputs ──────────────────────────────────────────────────────────────────────

interface InstanceInputs {
  readonly seed: ReturnType<typeof asFloatNode>
  readonly tint: ReturnType<typeof asVec3Node>
  readonly brightness: ReturnType<typeof asFloatNode>
  /** Body units → world units (the instance's uniform scale). */
  readonly scale: ReturnType<typeof asFloatNode>
}

function instanceInputs(): InstanceInputs {
  return {
    seed: attributeFloatNode(STAR_INSTANCE_SEED),
    tint: attributeVec3Node(STAR_INSTANCE_TINT),
    brightness: attributeFloatNode(STAR_INSTANCE_BRIGHTNESS),
    scale: attributeFloatNode(STAR_INSTANCE_SCALE),
  }
}

/** Offset a noise field by the seed so each instance samples a different region → a different form. */
function seedOffset(seed: InstanceInputs['seed']) {
  return vec3(seed.mul(4.1), seed.mul(1.7), seed.mul(0.3))
}

/** Push the surface out along its own normal by `relief` BODY units (converted to world units). */
function displaced(relief: unknown, scale: InstanceInputs['scale']) {
  return positionLocal.add(normalGeometry.mul(asFloatNode(relief)).mul(scale))
}

// ── shared shading / orientation ─────────────────────────────────────────────────────────────

/** The turned body's world position: the instance's own point plus the world-space delta the turn
 *  moved this vertex by. Turning `positionLocal` itself would swing the star around the origin. */
function turnedInto(
  seed: InstanceInputs['seed'],
  scale: InstanceInputs['scale'],
  animate: boolean,
  life: unknown,
) {
  return positionLocal.add(
    seededTurn(positionGeometry, seed, animate, asFloatNode(life).mul(RIGID_TURN_SPEED))
      .sub(positionGeometry)
      .mul(scale),
  )
}

/** Half-lambert against the key light: a face turned away dims but never goes to pure black, so a
 *  silhouette still reads its form in an unlit scene (there are no lights here — this IS the light). */
function keyShade(normal: unknown, ambient: number, contrast: number) {
  const wrapped = asFloatNode(dot(asVec3Node(normal), KEY_LIGHT))
    .mul(0.5)
    .add(0.5)
  return wrapped
    .pow(float(contrast))
    .mul(float(1 - ambient))
    .add(float(ambient))
}

// Every animated body reads its phase from here, so `life` reaching this one place slows all ten of
// them together: a star that is no longer returned to quiets down whatever its own motion happens to
// be — a turn, a swell, a travelling wave (see `starLife`).
function flowPhase(animate: boolean, rate: number, life: unknown) {
  return animate ? asFloatNode(time).mul(rate).mul(asFloatNode(life)) : float(0)
}

function surfaceDrift(seed: InstanceInputs['seed'], animate: boolean, rate: number, life: unknown) {
  const phase = flowPhase(animate, rate, life)
  return vec3(
    phase.mul(seed.mul(0.21).add(0.7)),
    phase.mul(seed.mul(0.13).add(0.45)).mul(float(-1)),
    phase.mul(seed.mul(0.17).add(0.3)),
  )
}

/** Wrap a mesh builder as a body source — a fresh mesh per resolve, as the port requires. */
function meshSource(build: () => THREE.Mesh): VisualBodySource {
  return { resolve: build }
}

// ── the shell the round looks are carved out of ──────────────────────────────────────────────

/**
 * A smooth unit sphere cut into `segments` steps along each icosahedron edge — 20 × segments²
 * triangles, indexed, with no uv set.
 *
 * An icosphere rather than a UV sphere because these bodies sample their relief UNIFORMLY over the
 * surface: a UV sphere crowds most of its triangles at the poles, so it costs several times as much
 * to resolve the same displacement everywhere else. Built by hand rather than handed
 * `IcosahedronGeometry` directly because three builds polyhedra non-indexed and uv-seamed — three
 * vertices per triangle for a body that reads neither uv nor a flat normal, which would have traded
 * triangles for vertices instead of cutting both (`rendering.star_shape_triangle_budget`).
 *
 * Smooth normals only: `segments: 1` would need three's flat per-face normals, which is the whole
 * point of `facet`/`prism` — those keep `IcosahedronGeometry`/`DodecahedronGeometry` directly.
 */
function icosphere(segments: number): THREE.BufferGeometry {
  const shell = new THREE.IcosahedronGeometry(1, segments - 1)
  const source = shell.getAttribute('position')
  const positions: number[] = []
  const indices: number[] = []
  const merged = new Map<string, number>()
  for (let i = 0; i < source.count; i++) {
    const x = source.getX(i)
    const y = source.getY(i)
    const z = source.getZ(i)
    // A shared vertex is computed independently by each face that touches it, so the two copies
    // agree only to float error — far below the ~0.06 spacing of the finest shell used here.
    const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`
    let index = merged.get(key)
    if (index === undefined) {
      index = positions.length / 3
      merged.set(key, index)
      positions.push(x, y, z)
    }
    indices.push(index)
  }
  shell.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  // On a unit-radius shell a smooth vertex normal IS the vertex position.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([...positions], 3))
  geometry.setIndex(indices)
  return geometry
}

// ── the looks ────────────────────────────────────────────────────────────────────────────────

// One tangent per actual polygon. Its length maps the distance from the face centre to an edge
// to one. The three triangles making up a dodecahedron's pentagon all receive the same tangent.
const CUT_AXIS = 'aCutFaceAxis'

function cutGeometry(sides: 3 | 5) {
  const geometry =
    sides === 3 ? new THREE.IcosahedronGeometry(1, 0) : new THREE.DodecahedronGeometry(1, 0)
  const positions = geometry.getAttribute('position')
  const normals = geometry.getAttribute('normal')
  const axes = new Float32Array(positions.count * 3)
  const normal = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const faceVertices = (sides - 2) * 3
  for (let start = 0; start < positions.count; start += faceVertices) {
    normal.fromBufferAttribute(normals, start)
    axis.fromBufferAttribute(positions, start).projectOnPlane(normal)
    axis.multiplyScalar(1 / (axis.lengthSq() * Math.cos(Math.PI / sides)))
    for (let vertex = start; vertex < start + faceVertices; vertex++) {
      axis.toArray(axes, vertex * 3)
    }
  }
  geometry.setAttribute(CUT_AXIS, new THREE.BufferAttribute(axes, 3))
  return geometry
}

/** Which true edge is closest, and how that edge faces the light as the stone turns. Coordinates
 *  and light vectors interpolate across a whole face; only choosing the side happens per pixel. */
function cutFace(sides: 3 | 5, seed: InstanceInputs['seed'], animate: boolean, life: unknown) {
  const axis = attributeVec3Node(CUT_AXIS)
  const side = cross(axis, normalGeometry)
  const point = varying(vec2(dot(positionGeometry, side), dot(positionGeometry, axis)))
  const speed = asFloatNode(life).mul(RIGID_TURN_SPEED)
  const normal = seededTurn(normalGeometry, seed, animate, speed)
  const up = seededTurn(normalize(axis), seed, animate, speed)
  const right = cross(up, normal)
  const light = varying(vec3(dot(right, KEY_LIGHT), dot(up, KEY_LIGHT), dot(normal, KEY_LIGHT)))
  const half = normalize(KEY_LIGHT.add(normalize(cameraPosition.sub(positionWorld))))
  const polish = varying(vec3(dot(right, half), dot(up, half), dot(normal, half)))
  let radius = point.y.negate()
  let edgeLight = light.y.negate()
  let edgePolish = polish.y.negate()
  // One edge faces down; the others occur in mirrored pairs about the vertex at the top.
  for (let i = 0; i < (sides - 1) / 2; i++) {
    const angle = ((2 * i + 1) * Math.PI) / sides
    const dx = Math.sin(angle)
    const dy = Math.cos(angle)
    const distance = point.x.abs().mul(dx).add(point.y.mul(dy))
    const signedX = point.x.sign().mul(dx)
    const nearest = distance.greaterThan(radius)
    edgeLight = nearest.select(light.x.mul(signedX).add(light.y.mul(dy)), edgeLight)
    edgePolish = nearest.select(polish.x.mul(signedX).add(polish.y.mul(dy)), edgePolish)
    radius = radius.max(distance)
  }
  return { point, radius, light, polish, edgeLight, edgePolish }
}

// A triangular table surrounded by three sloping crown cuts. Only the shoulder turned toward the
// light catches the fine reflection at its junction with the table.
function buildFacetBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  material.positionNode = turnedInto(seed, scale, animate, life)
  const { point, radius, light, polish, edgeLight, edgePolish } = cutFace(3, seed, animate, life)
  const cut = radius.add(point.x.mul(0.14)).sub(point.y.mul(0.09))
  const tableEdge = light.z.mul(0.08).add(0.76)
  const pixel = cut.fwidth().clamp(0.012, 0.25)
  const crown = cut.smoothstep(tableEdge.sub(pixel), tableEdge.add(pixel))
  const shoulder = light.z.mul(0.79).add(edgeLight.mul(0.61))
  const shade = mix(light.z, shoulder, crown).mul(0.5).add(0.5).clamp(0, 1)
  // A little of the opposite pavilion shows through the table. It rolls with the viewing angle
  // and stays the colour of the stone, including on faces that catch no direct glint.
  const pavilion = dot(point, polish.xy).mul(1.4).add(polish.z.mul(0.42)).smoothstep(-0.09, 0.17)
  const transmission = mix(pavilion.mul(0.18).add(0.86), float(1), crown)
  const glow = shade.pow(1.8).mul(1.06).add(0.22).mul(STAR_EMISSIVE_GAIN).mul(transmission)
  const hairline = cut.sub(tableEdge).abs().smoothstep(0.012, pixel.add(0.022)).oneMinus()
  const bevelPolish = polish.z.mul(0.79).add(edgePolish.mul(0.61))
  const reflection = bevelPolish
    .clamp(0, 1)
    .pow(22)
    .mul(crown)
    .mul(0.41)
    .add(bevelPolish.smoothstep(0.75, 0.98).mul(hairline).mul(0.56))
    .add(polish.z.clamp(0, 1).pow(18).mul(0.14))
  material.colorNode = tint
    .mul(glow)
    .add(mix(tint, HIGHLIGHT, 0.58).mul(reflection))
    .mul(brightness)
  return new THREE.Mesh(cutGeometry(3), material)
}

// A pentagonal terrace carries two reflections through a thin film. The slanted sweep breaks
// the reflections on the unlit side and leaves pools of clear emotion colour between them.
function buildPrismBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  material.positionNode = turnedInto(seed, scale, animate, life)
  const { point, radius, light, polish } = cutFace(5, seed, animate, life)
  const along = point.x.mul(0.88).add(point.y.mul(0.48))
  const depth = point.y
    .mul(0.88)
    .sub(point.x.mul(0.48))
    .add(radius.mul(0.12))
    .add(polish.x.mul(0.4))
  const pixel = depth.fwidth().clamp(0.012, 0.18)
  const broad = depth.sub(0.18).abs().smoothstep(0.016, pixel.add(0.19)).oneMinus()
  const fine = depth.sub(0.42).abs().smoothstep(0.012, pixel.add(0.046)).oneMinus()
  const taper = along.smoothstep(-1.04, 0.09).mul(along.smoothstep(0.66, 1.18).oneMinus())
  const lamellae = broad.mul(0.9).add(fine).mul(taper).mul(polish.z.smoothstep(-0.09, 0.86))
  const phase = depth.mul(8.4).add(light.z.mul(2)).add(seed.mul(TAU))
  const film = iridescent(phase, { baseHue: 0.53, range: 0.27, sat: 0.55, val: 0.94 })
  const shade = light.z.mul(0.5).add(0.5).pow(1.6)
  const body = tint.mul(shade.mul(0.99).add(0.23))
  const reflection = mix(tint, film, 0.53).mul(lamellae).mul(shade.mul(0.86).add(0.35))
  material.colorNode = body.add(reflection).mul(brightness)
  return new THREE.Mesh(cutGeometry(5), material)
}

// Geode: a cracked crystal shell. Worley cells pull their interiors in and leave the boundaries
// standing, then those same edges light up as veins — the emotion glowing out of the fractures
// rather than off the surface.
function buildGeodeBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const phase = flowPhase(animate, 0.64, life)
  const drift = surfaceDrift(seed, animate, 0.24, life)
  const field = domainWarp(positionGeometry.mul(float(2.2)).add(seedOffset(seed)).add(drift), {
    amount: 0.38,
    octaves: 2,
  })
  const { f1, f2 } = worley(field, 1)
  const unevenFlow = asFloatNode(
    fbm01(
      domainWarp(
        positionGeometry
          .mul(float(1.15))
          .add(seedOffset(seed))
          .add(surfaceDrift(seed, animate, 0.19, life)),
        { amount: 0.72, octaves: 2 },
      ),
      { octaves: 3 },
    ),
  )
  const crystalWave = sin(
    positionGeometry.x
      .mul(float(2.2))
      .add(positionGeometry.y.mul(float(1.35)))
      .add(positionGeometry.z.mul(float(2.65)))
      .add(unevenFlow.mul(float(TAU * 1.4)))
      .sub(phase.mul(seed.mul(float(0.35)).add(float(1.05))))
      .add(seed.mul(TAU)),
  )
    .mul(float(0.5))
    .add(float(0.5))
  const crystalRelief = f1
    .mul(float(0.32))
    .sub(float(0.14))
    .add(crystalWave.sub(float(0.5)).mul(float(0.18)))
  material.positionNode = displaced(crystalRelief, scale)
  const veins = asFloatNode(cellEdge(f1, f2, 6))
  const veinPulse = crystalWave.mul(float(0.35)).add(float(0.75))
  const shade = keyShade(normalGeometry, 0.2, 1.3)
  material.colorNode = tint
    .mul(shade.mul(float(0.9)))
    .add(mix(tint, HIGHLIGHT, float(0.35)).mul(veins.mul(veinPulse).mul(float(1.8))))
    .mul(brightness)
  return new THREE.Mesh(icosphere(4), material)
}

// Bubble: a hollow shell with nothing in the middle — all the light sits at the limb, tinted by a
// thin-film sheen. Double-sided and additive, so the far wall glows through the near one and two
// overlapping stars read as soap film rather than as two discs.
function buildBubbleBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const phase = flowPhase(animate, 0.48, life)
  const field = domainWarp(
    positionGeometry
      .mul(float(0.9))
      .add(seedOffset(seed))
      .add(surfaceDrift(seed, animate, 0.12, life)),
    { amount: 0.55, octaves: 2 },
  )
  const softWave = sin(
    positionGeometry.x
      .mul(float(1.7))
      .add(positionGeometry.y.mul(float(2.1)))
      .add(positionGeometry.z.mul(float(1.3)))
      .add(phase)
      .add(seed.mul(TAU)),
  )
  const swell = asFloatNode(fbm01(field, { octaves: 3 }))
    .sub(float(0.5))
    .mul(float(0.36))
    .add(softWave.mul(float(0.055)))
  material.positionNode = displaced(swell, scale)
  const facing = asFloatNode(normalView.z).abs().clamp(0, 1)
  const rim = facing.oneMinus().pow(float(2.4))
  const film = iridescent(rim.mul(float(5.5)).add(seed.mul(TAU)), {
    baseHue: 0.52,
    range: 0.4,
    sat: 0.45,
    val: 1,
  })
  material.colorNode = mix(tint, film, float(0.45))
    .mul(rim.mul(float(3.2)).add(float(0.14)))
    .mul(brightness)
  material.opacityNode = rim.mul(float(0.85)).add(float(0.1))
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  material.side = THREE.DoubleSide
  return new THREE.Mesh(icosphere(8), material)
}

// Spire: the eight-point star — a broad core with low pyramids toward the cube corners, cut into
// flat crystalline facets. Its form is carved into the geometry rather than into the shader.
const SPIRE_CORE = 0.48
const SPIRE_TIP_RADIUS = 0.9

function buildEightPointSpireGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const appendFace = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    const centroid = new THREE.Vector3().addVectors(a, b).add(c)
    const [second, third] = normal.dot(centroid) >= 0 ? [b, c] : [c, b]
    positions.push(a.x, a.y, a.z, second.x, second.y, second.z, third.x, third.y, third.z)
  }

  for (const xSign of [-1, 1]) {
    for (const ySign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const tip = new THREE.Vector3(xSign, ySign, zSign)
          .normalize()
          .multiplyScalar(SPIRE_TIP_RADIUS)
        const x = new THREE.Vector3(xSign * SPIRE_CORE, 0, 0)
        const y = new THREE.Vector3(0, ySign * SPIRE_CORE, 0)
        const z = new THREE.Vector3(0, 0, zSign * SPIRE_CORE)
        appendFace(tip, x, y)
        appendFace(tip, y, z)
        appendFace(tip, z, x)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

function buildSpireBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  material.positionNode = turnedInto(seed, scale, animate, life)
  const shade = keyShade(
    seededTurn(normalGeometry, seed, animate, asFloatNode(life).mul(RIGID_TURN_SPEED)),
    0.16,
    1.5,
  )
  // The tips are the point of this look, so they carry the light: body radius doubles as the falloff.
  const tip = positionGeometry
    .length()
    .smoothstep(float(SPIRE_CORE + 0.16), float(SPIRE_TIP_RADIUS))
  material.colorNode = tint
    .mul(shade.mul(float(1.6)))
    .add(mix(tint, HIGHLIGHT, float(0.4)).mul(tip.mul(float(0.8))))
    .mul(brightness)
  return new THREE.Mesh(buildEightPointSpireGeometry(), material)
}

// Urchin: a dim body under a coat of needles, each needle incandescent at the tip. Where the facet
// looks cut and the orb looks grown, this one looks defensive — worth seeing next to a high-arousal
// emotion.
function buildUrchinBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const field = positionGeometry.mul(float(3.6)).add(seedOffset(seed))
  const { f1 } = worley(field, 1)
  const phase = flowPhase(animate, 0.92, life)
  const wavePhase = positionGeometry.x
    .mul(float(4.4))
    .add(positionGeometry.y.mul(float(3.2)))
    .add(positionGeometry.z.mul(float(3.7)))
    .sub(phase)
    .add(seed.mul(TAU))
  const leadingWave = sin(wavePhase).mul(float(0.5)).add(float(0.5))
  const trailingWave = sin(
    positionGeometry.x
      .mul(float(-2.1))
      .add(positionGeometry.y.mul(float(3.8)))
      .add(positionGeometry.z.mul(float(1.9)))
      .add(phase.mul(float(0.63)))
      .add(seed.mul(float(3.4))),
  )
    .mul(float(0.5))
    .add(float(0.5))
  const spikePulse = leadingWave
    .mul(float(0.72))
    .add(trailingWave.mul(float(0.28)))
    .pow(float(1.35))
    .mul(float(0.2))
    .add(float(0.8))
  const needle = f1.oneMinus().clamp(0, 1).pow(float(6)).mul(spikePulse)
  material.positionNode = displaced(needle.mul(float(0.95)), scale)
  const shade = keyShade(normalGeometry, 0.16, 1.2)
  material.colorNode = tint
    .mul(shade.mul(float(1.1)))
    .add(mix(tint, HIGHLIGHT, float(0.22)).mul(needle.pow(float(0.5)).mul(float(0.5))))
    .mul(brightness)
  // The needles ARE the silhouette, so this look is the one that genuinely spends vertices — its
  // shell sets `rendering.star_shape_triangle_budget`, and no shape may go past it. 16 steps put
  // the vertex spacing at the 96x96 UV sphere it replaces, for 28% of the triangles.
  return new THREE.Mesh(icosphere(16), material)
}

// Plasma: a churning surface — warped fbm banded into hot steps with ridged filaments over it. Its
// relief surges like burning gas instead of rotating as a solid body.
function buildPlasmaBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const phase = flowPhase(animate, 0.32, life)
  const drift = vec3(
    sin(phase.mul(float(0.7)).add(seed.mul(TAU))).mul(float(0.28)),
    phase,
    sin(phase.mul(float(0.53)).add(seed.mul(float(3.7)))).mul(float(0.24)),
  )
  const field = domainWarp(positionGeometry.mul(float(0.9)).add(seedOffset(seed)).add(drift), {
    amount: 0.9,
    octaves: 2,
  })
  const heat = asFloatNode(fbm01(field.mul(float(0.8)), { octaves: 2 }))
  const bands = asFloatNode(contourSteps(heat, 4))
  const veins = asFloatNode(ridged(field.mul(float(1.2)), { octaves: 2 })).pow(float(6))
  const surge = sin(
    positionGeometry.y
      .mul(float(2.2))
      .add(positionGeometry.x.mul(float(1.1)))
      .sub(phase.mul(float(1.6)))
      .add(seed.mul(TAU)),
  ).mul(float(0.04))
  material.positionNode = displaced(heat.sub(float(0.5)).mul(float(0.24)).add(surge), scale)
  material.colorNode = tint
    .mul(bands.mul(float(1.3)).add(float(0.28)))
    .add(mix(tint, HIGHLIGHT, float(0.5)).mul(veins.mul(float(0.6))))
    .mul(brightness)
  return new THREE.Mesh(icosphere(9), material)
}

// Contour: a lumpy hull wearing its own topographic map — the relief that shapes the body is the
// same value the isolines are drawn from, so the lines describe the form exactly. A quiet,
// cartographic reading of a memory.
function buildContourBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness, scale } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const phase = flowPhase(animate, 0.3, life)
  const field = positionGeometry
    .mul(float(0.85))
    .add(seedOffset(seed))
    .add(surfaceDrift(seed, animate, 0.12, life))
  const relief = asFloatNode(fbm01(field, { octaves: 3 }))
  const contourTide = sin(
    positionGeometry.y
      .mul(float(3.4))
      .add(positionGeometry.x.mul(float(1.2)))
      .sub(phase)
      .add(seed.mul(TAU)),
  )
    .mul(float(0.5))
    .add(float(0.5))
  const terrain = relief.mul(float(0.88)).add(contourTide.mul(float(0.12)))
  material.positionNode = displaced(terrain.sub(float(0.5)).mul(float(0.44)), scale)
  const lines = asFloatNode(isoLine(terrain, 6, 4))
  const shade = keyShade(normalGeometry, 0.24, 1.1)
  material.colorNode = tint
    .mul(shade.mul(float(0.6)))
    .add(mix(tint, HIGHLIGHT, float(0.3)).mul(lines.mul(float(1.3))))
    .mul(brightness)
  // The isolines are drawn per-fragment off `positionGeometry`, so they keep their crispness at any
  // tessellation — only the relief that shapes the hull needs vertices.
  return new THREE.Mesh(icosphere(12), material)
}

// Haze: no surface at all. A facing falloff eaten by soft noise, additive — the emotion as a breath
// of light with no edge to point at. The soft end of the range, and the closest to the gist body's
// vocabulary, kept here so the contrast against a hard-edged look is visible in one screen.
function buildHazeBody(animate: boolean): THREE.Mesh {
  const { seed, tint, brightness } = instanceInputs()
  const life = starLife(brightness)
  const material = new THREE.MeshBasicNodeMaterial()
  const facing = asFloatNode(normalView.z).abs().clamp(0, 1)
  const falloff = facing.pow(float(1.5))
  const phase = flowPhase(animate, 0.78, life)
  const puff = asFloatNode(
    fbm01(
      positionGeometry
        .mul(float(2.4))
        .add(seedOffset(seed))
        .add(surfaceDrift(seed, animate, 0.21, life)),
      { octaves: 3 },
    ),
  )
  const breath = sin(
    positionGeometry.x
      .mul(float(2.1))
      .add(positionGeometry.y.mul(float(1.6)))
      .add(phase)
      .add(seed.mul(TAU)),
  )
    .mul(float(0.12))
    .add(float(0.88))
  material.colorNode = tint
    .mul(falloff.add(puff.mul(float(0.24))))
    .mul(float(1.9))
    .mul(brightness)
  material.opacityNode = falloff
    .mul(puff.mul(float(0.5)).add(float(0.6)))
    .mul(breath)
    .clamp(0, 1)
  material.transparent = true
  material.blending = THREE.AdditiveBlending
  material.depthWrite = false
  // Nothing here moves a vertex and the body fades out at its own silhouette, so the shell only has
  // to carry a smooth view normal — the coarsest one that does.
  return new THREE.Mesh(icosphere(4), material)
}

// ── the registry ─────────────────────────────────────────────────────────────────────────────

export const STAR_SHAPES = [
  {
    key: 'orb',
    source: ({ animate = true }) => createStarBodySource({ animate }),
  },
  {
    key: 'facet',
    source: ({ animate = true }) => meshSource(() => buildFacetBody(animate)),
  },
  {
    key: 'prism',
    source: ({ animate = true }) => meshSource(() => buildPrismBody(animate)),
  },
  {
    key: 'geode',
    source: ({ animate = true }) => meshSource(() => buildGeodeBody(animate)),
  },
  {
    key: 'bubble',
    source: ({ animate = true }) => meshSource(() => buildBubbleBody(animate)),
  },
  {
    key: 'spire',
    source: ({ animate = true }) => meshSource(() => buildSpireBody(animate)),
  },
  {
    key: 'urchin',
    source: ({ animate = true }) => meshSource(() => buildUrchinBody(animate)),
  },
  {
    key: 'plasma',
    source: ({ animate = true }) => meshSource(() => buildPlasmaBody(animate)),
  },
  {
    key: 'contour',
    source: ({ animate = true }) => meshSource(() => buildContourBody(animate)),
  },
  {
    key: 'haze',
    source: ({ animate = true }) => meshSource(() => buildHazeBody(animate)),
  },
] as const satisfies readonly StarShape[]

export type StarShapeKey = (typeof STAR_SHAPES)[number]['key']

/** The shape every universe opens on — the free entry point. `orb` remains the bench's baseline (it
 *  IS the primitive body source), so it stays in the registry without being what a universe wears. */
export const DEFAULT_STAR_SHAPE: StarShapeKey = 'facet'

/** Resolve a shape key to its definition. An unknown or retired key falls back to the DEFAULT — the
 *  same look an undecorated universe wears — rather than to whatever sits first in the registry, so
 *  reordering the bench cannot change what a stale key renders as. Keeps the narrow key literals, so
 *  callers get a `StarShapeKey` rather than a widened `string`. */
export function resolveStarShape(key: string): (typeof STAR_SHAPES)[number] {
  return (
    STAR_SHAPES.find((shape) => shape.key === key) ??
    STAR_SHAPES.find((shape) => shape.key === DEFAULT_STAR_SHAPE) ??
    STAR_SHAPES[0]
  )
}

/** The body source for a shape key — hand it to an instanced layer alongside the star channels. */
export function createStarShapeBodySource(
  key: string,
  options: StarShapeOptions = {},
): VisualBodySource {
  return resolveStarShape(key).source(options)
}
