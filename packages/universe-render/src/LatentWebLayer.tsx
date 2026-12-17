import { useMemo } from 'react'

import { WebDust, WebHairline, type CoordinateBufferRef } from '@cosimosi/3d-renderer'

import {
  latentWebLights,
  latentWebSpentMask,
  type LatentWeb,
  type LatentWebLights,
} from '@cosimosi/universe/scene'
import { useEpisodicMemoryStore, useLatentConsumedStore } from '@cosimosi/universe'

// The R3F binding for the latent web (UL-25 `latent-web`): the unlit tissue the latent neurons form,
// lit where the memories are. It projects NOTHING from the domain mirror into the web's shape — the
// web is generated once from the seed and passed in — and reads the episodic mirror only to place the
// lights: one per memory at its live buffer slot, one more per risen gist above it. The lighting
// itself runs inside the generic layers, off the live coordinate buffer, at a low rate (§3.3).
//
// Two draws: the dust and the hairline. Both sit behind every body and after the nebula (renderOrder
// -1), and the web runs through the gap between the two stores, so they read as one tissue with a lit
// floor and a lit ceiling rather than a wall between them.
//
// A knot a neuron has woken from is spent (VIS-34 → VIS-31): on the frame the awaken consumes it, its
// glow goes out and its dust ball thins to strand dust, so the flare and the new cell-star are the
// only light at that place and what remains afterwards is a bare junction, never a second body.

// The web's own colours (content, like the filament tint): a cool, dim, colourless grey-blue for the
// unlit tissue, and how much of a memory's colour the lit region takes. Everything stays under the
// bloom threshold (0.4) at the twinkle's peak for any mood: the brightest grain, at a light's centre
// with a saturated tint channel, sums base + gain + lift = 0.385 before its own profile and distance
// attenuation (VIS-35).
/** Unlit dust, linear RGB. */
const LATENT_WEB_DUST_BASE: readonly [number, number, number] = [0.06, 0.07, 0.095]
/**
 * Unlit hairline, linear RGB — at about a third of the dimmest filament's light
 * (`filament_brightness_min` × the filament tint ≈ 0.04 / 0.06 / 0.10) and without its blue, so an
 * unlit strand never reads as a synapse (VIS-31).
 */
const LATENT_WEB_HAIRLINE_BASE: readonly [number, number, number] = [0.018, 0.02, 0.026]
/** Share of a light's emotion colour a point takes at the light's centre. */
const LATENT_WEB_LIT_GAIN = 0.25
/** Neutral brightening at a light's centre, so a lit strand is brighter as well as coloured. */
const LATENT_WEB_LIT_LIFT = 0.04
/** The hairline takes less of the colour than the dust, so it stays a line under the grains. */
const HAIRLINE_LIT_SHARE = 0.6

export interface LatentWebLayerProps {
  readonly web: LatentWeb
  /** The live coordinate buffer the lights sit in. Omit for an unlit web (a bench, the empty sky). */
  readonly positions?: CoordinateBufferRef
  /** Memories occupy buffer slots [firstNodeIndex, firstNodeIndex + count) after the neurons. */
  readonly firstNodeIndex?: number
  readonly paletteVersion?: number
  /**
   * The knots (indices into `web.knots`) neurons have woken from. Omitted, the live consumed marks;
   * a bench that shows its web whole passes an empty set.
   */
  readonly consumed?: ReadonlySet<number>
  /**
   * The lights, when a surface projects its own (a bench over fixture memories, through the same
   * `latentWebLights`). Omitted, the live episodic store places them.
   */
  readonly lights?: LatentWebLights
  /** Multiplies the dust's twinkle clock; the universe wears 1, a public surface its own pace. */
  readonly paceScale?: number
  readonly reducedMotion?: boolean
}

export function LatentWebLayer({
  web,
  positions,
  firstNodeIndex = 0,
  paletteVersion = 0,
  consumed,
  lights: ownLights,
  paceScale = 1,
  reducedMotion = false,
}: LatentWebLayerProps) {
  const fromStore = positions !== undefined && ownLights === undefined
  const byId = useEpisodicMemoryStore((state) => fromStore && state.byId)
  const ids = useEpisodicMemoryStore((state) => fromStore && state.ids)
  const spent = useLatentConsumedStore((state) => consumed ?? state.consumed)
  // One array per change of the consumed set; absent while nothing is spent, so a fresh universe pays
  // nothing for it. The pass re-shades on the frame the array changes.
  const mask = useMemo(
    () => (spent.size === 0 ? undefined : latentWebSpentMask(web, spent)),
    [web, spent],
  )
  const storeLights = useMemo(() => {
    // The version is a genuine input: moodColor reads the module-level palette it stamps.
    void paletteVersion
    if (!ids || !byId) return undefined
    return latentWebLights(
      ids.map((id) => byId[id]),
      { firstNodeIndex },
    )
  }, [byId, ids, firstNodeIndex, paletteVersion])
  const lights = ownLights ?? storeLights

  return (
    <>
      <WebDust
        points={web.motes}
        base={LATENT_WEB_DUST_BASE}
        litGain={LATENT_WEB_LIT_GAIN}
        litLift={LATENT_WEB_LIT_LIFT}
        lights={lights}
        positions={positions}
        mask={mask}
        paceScale={paceScale}
        reducedMotion={reducedMotion}
      />
      <WebHairline
        hairline={web.hairline}
        base={LATENT_WEB_HAIRLINE_BASE}
        litGain={LATENT_WEB_LIT_GAIN * HAIRLINE_LIT_SHARE}
        litLift={LATENT_WEB_LIT_LIFT * HAIRLINE_LIT_SHARE}
        lights={lights}
        positions={positions}
      />
    </>
  )
}
