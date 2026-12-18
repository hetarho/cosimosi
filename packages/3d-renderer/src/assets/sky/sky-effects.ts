import { RENDERING } from '../../tuning.ts'

import type { SkyFrameSpin } from './sky-domain.ts'
import { sampleRamp, type SkyNodeArgs, type SkyNodeBuilder } from './sky-node.ts'
import type { SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

import { galaxySkyNode, galaxySkyProfile } from './galaxy-sky.ts'
import { evilEyeSkyNode, evilEyeSkyProfile } from './evil-eye-sky.ts'
import { ferrofluidSkyNode, ferrofluidSkyProfile } from './ferrofluid-sky.ts'
import { floatingLinesSkyNode, floatingLinesSkyProfile } from './floating-lines-sky.ts'
import { GRAINIENT_SPIN, grainientSkyNode, grainientSkyProfile } from './grainient-sky.ts'
import { GRAINSTORM_SPIN, grainstormSkyNode, grainstormSkyProfile } from './grainstorm-sky.ts'
import { iridescenceSkyNode, iridescenceSkyProfile } from './iridescence-sky.ts'
import { lightfallSkyNode, lightfallSkyProfile } from './lightfall-sky.ts'
import { LIQUID_ETHER_SPIN, liquidEtherSkyNode, liquidEtherSkyProfile } from './liquid-ether-sky.ts'
import { pixelBlastSkyNode, pixelBlastSkyProfile } from './pixel-blast-sky.ts'
import { plasmaWaveSkyNode, plasmaWaveSkyProfile } from './plasma-wave-sky.ts'
import { prismaticBurstSkyNode, prismaticBurstSkyProfile } from './prismatic-burst-sky.ts'
import { softAuroraSkyNode, softAuroraSkyProfile } from './soft-aurora-sky.ts'

// The catalogue of backdrops a universe can wear. Each is a RECIPE — an arrangement of the four sky
// axes (domain · field · emotion · finish) — and the catalogue grows by arranging them differently, not
// by hand-writing another shader. A primitive added to an axis multiplies across every row here; a
// trick inlined into one recipe helps exactly one row, which is why the axes are where the work goes.
//
// There is no fidelity field and no notion of a source to be faithful to. These looks were arrived at
// by looking, and a row's only obligations are the ones below.
//
// No recipe caps how many feelings it will take. The emotion axis divides the sphere by weight — a
// feeling's territory IS its share — so a recipe handed thirteen feelings shows thirteen smaller places
// rather than muddying five. A cap would only be re-deciding, per recipe, something the partition
// already answers correctly for all of them.
//
// `headroom` is the ceiling a recipe holds itself under, leaving the rest of the range for the light
// ADDED on top of it — the stars, the nebula field, the bloom pass. Addition over an already-bright
// surface passes 1 in every channel at once, which is white, so the wider and brighter a recipe fills
// the frame the lower its ceiling has to be.

export interface SkyEffect {
  /** Stable id (kebab-case). */
  readonly key: string
  /** Display name. */
  readonly label: string
  /** One line on how the universe's emotions reshape it. */
  readonly blurb: string
  /** The TSL colour-node builder. */
  readonly build: SkyNodeBuilder
  /** The builder's terms on plain numbers, so the recipe can be measured without a GPU (VIS-53). */
  readonly profile: (args: SkyProfileArgs) => SkyProfile
  /** Effect-specific alpha: dense fills are clearer; sparse marks retain more presence. */
  readonly opacity: number
  /** The ceiling this recipe holds itself under, so light added on top of it stays coloured. */
  readonly headroom: number
  /** The turn the recipe gives the frame its territories are read in, the very constant its shader
   *  spins by; absent when the territories hold still on the sphere. */
  readonly spin?: SkyFrameSpin
}

/** Keep the empty ramp independent of the chosen recipe, including for direct builder calls. */
function registerSkyEffects<const Rows extends readonly SkyEffect[]>(
  ...rows: Rows
): { readonly [I in keyof Rows]: Omit<Rows[I], 'build'> & Pick<SkyEffect, 'build'> }
function registerSkyEffects(...rows: SkyEffect[]) {
  return rows.map(({ build, ...row }) => ({
    ...row,
    build: (args: SkyNodeArgs) =>
      args.count === 0 && (row.key !== 'galaxy' || !args.painting)
        ? sampleRamp(args.gradient, 0.5)
        : build(args),
  }))
}

export const SKY_EFFECTS = registerSkyEffects(
  {
    key: 'galaxy',
    label: 'Galaxy',
    blurb: 'Golden dust and blue light drift across a deep field of stars.',
    build: galaxySkyNode,
    profile: galaxySkyProfile,
    opacity: RENDERING.emotionSkyOpacity.galaxy,
    headroom: RENDERING.emotionSkyHeadroom.galaxy,
  },
  {
    key: 'grainient',
    label: 'Grainient',
    blurb: 'A warped, grain-lit gradient — one feeling, marbled across the whole sky.',
    build: grainientSkyNode,
    profile: grainientSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.grainient,
    headroom: RENDERING.emotionSkyHeadroom.grainient,
    spin: GRAINIENT_SPIN,
  },
  {
    key: 'grainstorm',
    label: 'Grainstorm',
    blurb: 'The same marble, printed — grain you can feel, and colour pushed until it survives it.',
    build: grainstormSkyNode,
    profile: grainstormSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.grainstorm,
    headroom: RENDERING.emotionSkyHeadroom.grainstorm,
    spin: GRAINSTORM_SPIN,
  },
  {
    key: 'iridescence',
    label: 'Iridescence',
    blurb: 'An oil-slick shimmer rolling through every emotion in turn.',
    build: iridescenceSkyNode,
    profile: iridescenceSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.iridescence,
    headroom: RENDERING.emotionSkyHeadroom.iridescence,
  },
  {
    key: 'soft-aurora',
    label: 'Soft Aurora',
    blurb: 'Two hanging curtains of light, each its own feeling.',
    build: softAuroraSkyNode,
    profile: softAuroraSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.soft_aurora,
    headroom: RENDERING.emotionSkyHeadroom.soft_aurora,
  },
  {
    key: 'liquid-ether',
    label: 'Liquid Ether',
    blurb: 'Emotions smeared like dye in slow water, marbling together.',
    build: liquidEtherSkyNode,
    profile: liquidEtherSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.liquid_ether,
    headroom: RENDERING.emotionSkyHeadroom.liquid_ether,
    spin: LIQUID_ETHER_SPIN,
  },
  {
    key: 'prismatic-burst',
    label: 'Prismatic Burst',
    blurb: 'Rays streaming outward, sweeping the palette along their length.',
    build: prismaticBurstSkyNode,
    profile: prismaticBurstSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.prismatic_burst,
    headroom: RENDERING.emotionSkyHeadroom.prismatic_burst,
  },
  {
    key: 'plasma-wave',
    label: 'Plasma Wave',
    blurb: 'Neon tubes weaving and crossing around the sky — each ring rides the whole palette.',
    build: plasmaWaveSkyNode,
    profile: plasmaWaveSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.plasma_wave,
    headroom: RENDERING.emotionSkyHeadroom.plasma_wave,
  },
  {
    key: 'ferrofluid',
    label: 'Ferrofluid',
    blurb: 'Magnetic ridges rising and merging, lit at the crests in bands of feeling.',
    build: ferrofluidSkyNode,
    profile: ferrofluidSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.ferrofluid,
    headroom: RENDERING.emotionSkyHeadroom.ferrofluid,
  },
  {
    key: 'floating-lines',
    label: 'Floating Lines',
    blurb:
      'Glowing filaments threading the sky — a bundle per emotion, thicker the more it weighs.',
    build: floatingLinesSkyNode,
    profile: floatingLinesSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.floating_lines,
    headroom: RENDERING.emotionSkyHeadroom.floating_lines,
  },
  {
    key: 'evil-eye',
    label: 'Evil Eye',
    blurb: 'Ocular flames — one eye per emotion, each in its own place, sized by its own weight.',
    build: evilEyeSkyNode,
    profile: evilEyeSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.evil_eye,
    headroom: RENDERING.emotionSkyHeadroom.evil_eye,
  },
  {
    key: 'lightfall',
    label: 'Lightfall',
    blurb: 'Rays of light falling, each carrying its own feeling downward.',
    build: lightfallSkyNode,
    profile: lightfallSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.lightfall,
    headroom: RENDERING.emotionSkyHeadroom.lightfall,
  },
  {
    key: 'pixel-blast',
    label: 'Pixel Blast',
    blurb: 'Pixel dots pulsing in blast rings that roll through the palette.',
    build: pixelBlastSkyNode,
    profile: pixelBlastSkyProfile,
    opacity: RENDERING.emotionSkyOpacity.pixel_blast,
    headroom: RENDERING.emotionSkyHeadroom.pixel_blast,
  },
)

export type SkyEffectKey = (typeof SKY_EFFECTS)[number]['key']

export const DEFAULT_SKY_EFFECT: SkyEffectKey = 'galaxy'

/** Resolve an effect key to its definition. An unknown or retired key falls back to the DEFAULT by
 *  name, not to whatever sits first in the catalogue, so reordering the rows cannot change what a
 *  stale key renders as. Keeps the narrow key literal so callers get a `SkyEffectKey`, not a widened
 *  `string`. */
export function resolveSkyEffect(key: string): (typeof SKY_EFFECTS)[number] {
  return (
    SKY_EFFECTS.find((effect) => effect.key === key) ??
    SKY_EFFECTS.find((effect) => effect.key === DEFAULT_SKY_EFFECT) ??
    SKY_EFFECTS[0]
  )
}
