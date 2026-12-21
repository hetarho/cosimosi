import { hexToLinearRgb } from '@cosimosi/color'
import { VALUES } from '@cosimosi/config'
import { moodColor } from '@cosimosi/emotion'
import { effectiveStrength } from '@cosimosi/memory-logic'

import type { EpisodicMemory } from '@cosimosi/memory'

import { gistGlow } from './gist-glow.ts'
import { lerpClamp } from './star-channels.ts'

// Keep memory slots and a single central source for published gists (VIS-54).
// The renderer reads positions each frame. Palette and strength only affect tint and reach.

export interface LatentWebLights {
  readonly originIndex?: number
  readonly count: number
  /** Coordinate-buffer node index each light sits at. */
  readonly nodeIndices: Int32Array
  /** All outside sources sit on the live lens, with no stage lift. */
  readonly lifts: Float32Array
  /** Light colour, linear RGB (stride 3). */
  readonly tints: Float32Array
  /** Reach in world units. */
  readonly radii: Float32Array
}

export interface LatentWebLightParams {
  /** Buffer node index of the first memory — memories occupy [firstNodeIndex, firstNodeIndex+len). */
  readonly firstNodeIndex: number
}

/** Reach of a memory of zero strength, world units. */
export const LATENT_WEB_LIGHT_RADIUS_MIN = 10
/** Added reach at full strength. */
export const LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH = 14
/** The published gists' glow at the world origin reaches this share of a full-strength memory's reach. */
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
  { firstNodeIndex }: LatentWebLightParams,
): LatentWebLights {
  const scored: {
    nodeIndex: number
    color: readonly [number, number, number]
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
    scored.push({ nodeIndex, color: hexToLinearRgb(moodColor(memory.emotion.mood)), radius })
  })
  const glow = gistGlow(memories)
  if (glow)
    scored.push({
      nodeIndex: -1,
      color: glow.color,
      radius:
        (LATENT_WEB_LIGHT_RADIUS_MIN + LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH) *
        LATENT_WEB_GIST_LIGHT_SCALE,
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
    radii[i] = light.radius
    const [r, g, b] = light.color
    tints[i * 3] = r
    tints[i * 3 + 1] = g
    tints[i * 3 + 2] = b
  }
  return { count, nodeIndices, lifts, tints, radii, originIndex: nodeIndices.indexOf(-1) }
}
