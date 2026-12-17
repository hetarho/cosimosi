import { hexToLinearRgb } from '@cosimosi/color'
import { VALUES } from '@cosimosi/config'
import { moodColor } from '@cosimosi/emotion'
import { SEMANTIC_MAX_STAGE, effectiveStrength } from '@cosimosi/memory-logic'

import type { EpisodicMemory } from '@cosimosi/memory'

import { gistStageOffset } from './gist-star-channels.ts'
import { lerpClamp } from './star-channels.ts'

// Retain the live coordinate slot and the same stage lift as the gist body (VIS-54).
// The renderer reads positions each frame. Palette and strength only affect tint and reach.

export interface LatentWebLights {
  readonly count: number
  /** Coordinate-buffer node index each light sits at. */
  readonly nodeIndices: Int32Array
  /** The z lift above the node: 0 for a memory, its stage offset for a gist. */
  readonly lifts: Float32Array
  /** Light colour, linear RGB (stride 3). */
  readonly tints: Float32Array
  /** Reach in world units. */
  readonly radii: Float32Array
}

export interface LatentWebLightParams {
  /** Buffer node index of the first memory — memories occupy [firstNodeIndex, firstNodeIndex+len). */
  readonly firstNodeIndex: number
  /**
   * Whether a risen gist lights the sheet above its memory (default). A surface that draws no z-lifted
   * gist body — the one-universe bench — turns it off, so no light hangs where no body is.
   */
  readonly gistLights?: boolean
}

/** Reach of a memory of zero strength, world units. */
export const LATENT_WEB_LIGHT_RADIUS_MIN = 10
/** Added reach at full strength. */
export const LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH = 14
/** A gist lights the sheet this much of its memory's reach. */
export const LATENT_WEB_GIST_LIGHT_SCALE = 0.8

export const NO_LATENT_WEB_LIGHTS: LatentWebLights = {
  count: 0,
  nodeIndices: new Int32Array(0),
  lifts: new Float32Array(0),
  tints: new Float32Array(0),
  radii: new Float32Array(0),
}

export function latentWebLights(
  memories: readonly (EpisodicMemory | undefined)[],
  { firstNodeIndex, gistLights = true }: LatentWebLightParams,
): LatentWebLights {
  const scored: {
    nodeIndex: number
    lift: number
    mood: EpisodicMemory['emotion']['mood']
    radius: number
  }[] = []
  memories.forEach((memory, index) => {
    if (!memory) return
    const radius = lerpClamp(
      LATENT_WEB_LIGHT_RADIUS_MIN,
      LATENT_WEB_LIGHT_RADIUS_MIN + LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH,
      effectiveStrength(memory.baseStrength, memory.recallCount),
    )
    const nodeIndex = firstNodeIndex + index
    scored.push({ nodeIndex, lift: 0, mood: memory.emotion.mood, radius })
    const risen = Number.isFinite(memory.semanticStage)
      ? Math.min(Math.max(Math.floor(memory.semanticStage), 0), SEMANTIC_MAX_STAGE)
      : 0
    if (gistLights && risen >= 1)
      scored.push({
        nodeIndex,
        lift: gistStageOffset(risen),
        mood: memory.emotion.mood,
        radius: radius * LATENT_WEB_GIST_LIGHT_SCALE,
      })
  })
  if (scored.length === 0) return NO_LATENT_WEB_LIGHTS
  scored.sort((a, b) => b.radius - a.radius)
  const count = Math.min(scored.length, VALUES.rendering.latentWebMaxLights)
  const nodeIndices = new Int32Array(count)
  const lifts = new Float32Array(count)
  const tints = new Float32Array(count * 3)
  const radii = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const light = scored[i]
    if (!light) continue
    nodeIndices[i] = light.nodeIndex
    lifts[i] = light.lift
    radii[i] = light.radius
    const [r, g, b] = hexToLinearRgb(moodColor(light.mood))
    tints[i * 3] = r
    tints[i * 3 + 1] = g
    tints[i * 3 + 2] = b
  }
  return { count, nodeIndices, lifts, tints, radii }
}
