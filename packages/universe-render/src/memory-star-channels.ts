import { starInstanceChannels, type InstanceChannels } from '@cosimosi/3d-renderer'
import { starChannels } from '@cosimosi/universe/scene'

import type { EpisodicMemory } from '@cosimosi/memory'

/**
 * Packs a list of episodic memories into the star body's instance channels: each memory's
 * `starChannels` projection at `universeTime`, its size scaled by `sizeScale`, laid out one slot
 * per memory in list order.
 */
export function memoryStarChannels(
  memories: readonly EpisodicMemory[],
  universeTime: string | null,
  sizeScale: number,
): InstanceChannels {
  const count = memories.length
  const scales = new Float32Array(count)
  const tint = new Float32Array(count * 3)
  const brightness = new Float32Array(count)
  const seed = new Float32Array(count)
  memories.forEach((memory, i) => {
    const channel = starChannels(memory, universeTime)
    scales[i] = channel.size * sizeScale
    tint[i * 3] = channel.color[0]
    tint[i * 3 + 1] = channel.color[1]
    tint[i * 3 + 2] = channel.color[2]
    brightness[i] = channel.brightness
    seed[i] = channel.seed
  })
  return starInstanceChannels({ scales, tint, brightness, seed })
}
