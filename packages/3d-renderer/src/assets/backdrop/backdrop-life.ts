import { float, floor, fract, instanceIndex, mix, pow, sin, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { iridescent } from '../../shader-art/finish.ts'
import { asFloatNode, asVec3Node } from '../../tsl.ts'

// LIFE and TONE — the graphs the two backdrop catalogues draw from.
//
// LIFE is how a mote's brightness moves and belongs to the FIELD (a field decides where the motes sit,
// how many there are and how they twinkle); TONE is what colour that brightness is spent on and
// belongs to the MOTE (a mote is one particle's form, size and colour). They are separate because the
// two questions are independent: a field can sparkle hard in one colour or breathe slowly through
// several, and every combination is a look someone might want.
//
// A field also carries two scalars over its life mode — how fast it twinkles and how far — so "barely
// twinkling" and "twinkling frantically" are rows in the field catalogue rather than six more modes.
//
// Both read PER-MOTE numbers from a hash of the instance id rather than from a CPU buffer, because a
// material never sees an instance — there is one graph for the whole field, and the only thing that
// distinguishes one mote from the next inside it is that id. A hash per salt gives each mote its own
// independent draw, which is what keeps a field from pulsing as one organism.

export type BackdropLifeKey = 'shimmer' | 'blitz' | 'calm' | 'still' | 'wave' | 'strobe'
export type BackdropToneKey =
  'starlight' | 'ember' | 'ice' | 'ash' | 'rose' | 'violet' | 'duotone' | 'spectrum'

/** How a field bends its life mode: `rate` scales the mode's own clock, `depth` fades the swing back
 *  toward `still` — so `depth: 0` holds every mote at its own steady brightness. */
export interface BackdropTwinkle {
  readonly rate?: number
  readonly depth?: number
}

export interface BackdropGraphInputs {
  /** Seconds, host-timed — frozen to one still frame under reduced motion. */
  readonly time: number | Parameters<typeof float>[0]
  /** The mote's world position over the shell radius, so it lies inside the unit ball. */
  readonly place: THREE.Vector3 | THREE.Node<'vec3'>
}

type BackdropBuilder<T extends 'float' | 'vec3'> = (inputs: BackdropGraphInputs) => THREE.Node<T>

const TAU = Math.PI * 2

/** A scattered 0..1 per mote, one independent draw per salt. A smooth walk over the instance id
 *  would make the field pulse as one travelling wave, so the hash deliberately shreds the order. */
function moteHash(salt: number) {
  return fract(sin(float(instanceIndex).mul(MOTE_HASH_STRETCH).add(salt)).mul(MOTE_HASH_GAIN))
}

const MOTE_HASH_STRETCH = 12.9898
const MOTE_HASH_GAIN = 43758.5453

/** The salt the `shimmer` life draws each mote's twinkle phase from. */
export const BACKDROP_SHIMMER_PHASE_SALT = 11.7
/** The salt the `shimmer` life draws each mote's twinkle rate from. */
export const BACKDROP_SHIMMER_RATE_SALT = 31.3

/** The same per-mote hash on the CPU, at double precision: what the graph above computes for
 *  instance `index`, so the field's independence can be measured without a GPU. */
export function backdropMoteHash(index: number, salt: number): number {
  const value = Math.sin(index * MOTE_HASH_STRETCH + salt) * MOTE_HASH_GAIN
  return value - Math.floor(value)
}

/** Lift a 0..1 pulse off the floor and scale it by a per-mote dim, so the field stays a mix of faint
 *  and bright motes and nothing ever blinks fully out. */
function graded(pulse: unknown, floorGlow: unknown, dim: unknown) {
  return asFloatNode(pulse)
    .mul(float(1).sub(asFloatNode(floorGlow)))
    .add(asFloatNode(floorGlow))
    .mul(asFloatNode(dim))
}

const LIFE_BUILDERS: Record<BackdropLifeKey, BackdropBuilder<'float'>> = {
  // Starlight: every mote on its own phase, rate, pulse shape and steady glow, so nothing sweeps
  // through the field in order. The ranges stay moderate on purpose — a steep exponent spends most
  // of each cycle near the floor, and the field reads as dead dots instead of a shimmering sky.
  shimmer: ({ time }) => {
    const phase = moteHash(BACKDROP_SHIMMER_PHASE_SALT).mul(TAU)
    const rate = moteHash(BACKDROP_SHIMMER_RATE_SALT).mul(2.1).add(0.5)
    const sharpness = moteHash(57.1).mul(2.5).add(1)
    const pulse = sin(asFloatNode(time).mul(rate).add(phase)).mul(0.5).add(0.5)
    return graded(
      pow(pulse, sharpness),
      moteHash(79.9).mul(0.28).add(0.22),
      moteHash(97.3).mul(0.45).add(0.55),
    )
  },

  // Hard sparks: fast rates and a steep exponent, so each mote is dark most of the time and flares
  // briefly. The floor is low, which is the whole effect — the field crackles rather than shimmers.
  blitz: ({ time }) => {
    const phase = moteHash(3.1).mul(TAU)
    const rate = moteHash(13.9).mul(5.5).add(1.8)
    const sharpness = moteHash(41.3).mul(7).add(5)
    const pulse = sin(asFloatNode(time).mul(rate).add(phase)).mul(0.5).add(0.5)
    return graded(
      pow(pulse, sharpness),
      moteHash(67.7).mul(0.06).add(0.04),
      moteHash(83.1).mul(0.3).add(0.7),
    )
  },

  // A slow breath: rates well under one cycle per second and no sharpening, so the whole field rises
  // and falls gently and no single mote ever catches the eye.
  calm: ({ time }) => {
    const phase = moteHash(5.3).mul(TAU)
    const rate = moteHash(23.7).mul(0.3).add(0.12)
    const pulse = sin(asFloatNode(time).mul(rate).add(phase)).mul(0.5).add(0.5)
    return graded(pulse, moteHash(71.3).mul(0.2).add(0.5), moteHash(89.9).mul(0.4).add(0.6))
  },

  // No movement at all: one brightness per mote, held. The field becomes a fixed backdrop, which is
  // what makes the universe's own bodies the only thing moving in frame.
  still: () => graded(moteHash(19.1), float(0.3), moteHash(43.9).mul(0.45).add(0.55)),

  // One front sweeping the sky: the phase comes from WHERE a mote is rather than from its id, so
  // neighbours light together and the pulse reads as a wave crossing the field.
  wave: ({ time, place }) => {
    const along = asVec3Node(place).dot(vec3(0.42, 0.78, 0.46))
    const pulse = sin(along.mul(6.5).sub(asFloatNode(time).mul(0.9)))
      .mul(0.5)
      .add(0.5)
    return graded(pow(pulse, float(2.2)), float(0.18), moteHash(53.3).mul(0.35).add(0.65))
  },

  // The same pulse, quantized to four levels. Brightness steps instead of easing, so the field
  // reads as switched rather than lit.
  strobe: ({ time }) => {
    const phase = moteHash(29.3).mul(TAU)
    const rate = moteHash(37.1).mul(1.6).add(0.6)
    const pulse = sin(asFloatNode(time).mul(rate).add(phase)).mul(0.5).add(0.5)
    const steps = floor(pulse.mul(4)).div(3).clamp(0, 1)
    return graded(steps, float(0.12), moteHash(61.7).mul(0.35).add(0.65))
  },
}

/** The colours the tone axis mixes. Authored as sRGB hex and converted once, so a tone reads the way
 *  it was picked rather than the way the linear pipeline would darken a raw triple. */
const TONE_COLORS = {
  starlight: 0xcfe0ff,
  starlightWarm: 0xffd8b6,
  starlightCool: 0xbcdcff,
  ember: 0xffb478,
  ice: 0xdaf6ff,
  ash: 0x9aa0b0,
  rose: 0xffb2d0,
  violet: 0xc0a6ff,
  core: 0xffd9a0,
  rim: 0x7fa8ff,
} as const

function toneColor(hex: number) {
  const color = new THREE.Color(hex)
  return vec3(color.r, color.g, color.b)
}

/** The `starlight` anchor most motes sit on and the two ends of its warm-to-cool axis, sRGB hex. */
export const BACKDROP_STARLIGHT_COLORS = {
  anchor: TONE_COLORS.starlight,
  warm: TONE_COLORS.starlightWarm,
  cool: TONE_COLORS.starlightCool,
} as const

/** The salt `starlight` draws each mote's colour temperature from. */
export const BACKDROP_STARLIGHT_TEMPERATURE_SALT = 47.9
/** Draws under this lean cool; the rest lean warm. */
const STARLIGHT_COOL_SHARE = 0.1
/** The cool lean's curve: a high power keeps most of the cool tail close to the anchor. */
const STARLIGHT_COOL_CURVE = 3
/** Warm draws below this stay on the anchor; above it they ramp linearly to the warm end. */
const STARLIGHT_WARM_ONSET = 0.64

/** How far a temperature draw moves its mote and toward which end — only one end, never both. */
function starlightLean(draw: number): { toward: 'warm' | 'cool'; amount: number } {
  if (draw < STARLIGHT_COOL_SHARE)
    return { toward: 'cool', amount: (1 - draw / STARLIGHT_COOL_SHARE) ** STARLIGHT_COOL_CURVE }
  const amount = (draw - STARLIGHT_WARM_ONSET) / (1 - STARLIGHT_WARM_ONSET)
  return { toward: 'warm', amount: Math.min(1, Math.max(0, amount)) }
}

/** The `starlight` tint on the CPU, at double precision: what the graph below computes for instance
 *  `index`, as linear rgb, so the field's colour spread and light can be measured without a GPU. */
export function backdropStarlightTint(index: number): [number, number, number] {
  const { toward, amount } = starlightLean(
    backdropMoteHash(index, BACKDROP_STARLIGHT_TEMPERATURE_SALT),
  )
  const anchor = new THREE.Color(BACKDROP_STARLIGHT_COLORS.anchor)
  const end = new THREE.Color(BACKDROP_STARLIGHT_COLORS[toward])
  return [
    anchor.r + (end.r - anchor.r) * amount,
    anchor.g + (end.g - anchor.g) * amount,
    anchor.b + (end.b - anchor.b) * amount,
  ]
}

function starlightTint() {
  const draw = moteHash(BACKDROP_STARLIGHT_TEMPERATURE_SALT)
  const anchor = toneColor(TONE_COLORS.starlight)
  const cool = pow(float(1).sub(draw.div(STARLIGHT_COOL_SHARE)).max(0), STARLIGHT_COOL_CURVE)
  const warm = draw
    .sub(STARLIGHT_WARM_ONSET)
    .div(1 - STARLIGHT_WARM_ONSET)
    .clamp(0, 1)
  return draw
    .lessThan(STARLIGHT_COOL_SHARE)
    .select(
      mix(anchor, toneColor(TONE_COLORS.starlightCool), cool),
      mix(anchor, toneColor(TONE_COLORS.starlightWarm), warm),
    )
}

const TONE_BUILDERS: Record<BackdropToneKey, BackdropBuilder<'vec3'>> = {
  // Cool white with a colour temperature per mote: most sit on the anchor, about a fifth lean warm
  // and a tenth lean bluer, all near-white and as bright as the anchor, so the emotion sky stays the
  // only strong hue in frame.
  starlight: () => starlightTint(),

  // Warm amber: a dust-lit sky. Reads as air between the viewer and the light rather than vacuum.
  ember: () => toneColor(TONE_COLORS.ember),

  // Near-white with a cold cast, brighter than starlight — the crispest, coldest field in the set.
  ice: () => toneColor(TONE_COLORS.ice),

  // Grey, and dim with it: the field is present but spends almost nothing, so anything coloured in
  // frame belongs to the universe.
  ash: () => toneColor(TONE_COLORS.ash),

  // Warm pink. The one tone that is unmistakably a CHOICE rather than a reading of a real sky, which
  // is what makes it worth having: a field can be decorative without borrowing an astronomy photo.
  rose: () => toneColor(TONE_COLORS.rose),

  // Cool violet — the far end of the same choice, and the tone that sits closest to the night without
  // disappearing into it.
  violet: () => toneColor(TONE_COLORS.violet),

  // Warm at the core, cool at the rim — the depth cue a galaxy is read by. Distance is the mix
  // factor, so the gradient is a property of the SPACE rather than of any mote.
  duotone: ({ place }) =>
    mix(
      toneColor(TONE_COLORS.core),
      toneColor(TONE_COLORS.rim),
      asVec3Node(place).length().clamp(0, 1),
    ),

  // A hue per mote, drawn from the same hash the life axis uses. Saturation stays low so the field
  // still reads as light with colour in it rather than as confetti.
  spectrum: () =>
    iridescent(moteHash(7.7).mul(TAU), { baseHue: 0.58, range: 0.42, sat: 0.38, val: 1 }),
}

/**
 * The brightness graph for one life mode — a float node, roughly 0..1.
 *
 * `rate` scales the mode's clock rather than each mode's own rate draw, so one number speeds up every
 * mode identically — including `wave`, whose phase comes from place rather than from a per-mote hash.
 * `depth` fades the result back toward `still`, which is the same graph holding each mote at its own
 * steady brightness: a shallow twinkle is therefore the SAME field barely moving, not a dimmer one.
 */
export function backdropBrightness(
  key: BackdropLifeKey,
  inputs: BackdropGraphInputs,
  { rate = 1, depth = 1 }: BackdropTwinkle = {},
) {
  const clocked =
    rate === 1 ? inputs : { ...inputs, time: asFloatNode(inputs.time).mul(float(rate)) }
  const pulse = asFloatNode((LIFE_BUILDERS[key] ?? LIFE_BUILDERS.shimmer)(clocked))
  if (depth >= 1) return pulse
  return asFloatNode(mix(asFloatNode(LIFE_BUILDERS.still(clocked)), pulse, float(depth)))
}

/** The tint graph for one tone mode — a linear rgb node. */
export function backdropTint(key: BackdropToneKey, inputs: BackdropGraphInputs) {
  return asVec3Node((TONE_BUILDERS[key] ?? TONE_BUILDERS.starlight)(inputs))
}
