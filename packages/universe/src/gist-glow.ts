import { hexToLinearRgb } from '@cosimosi/color'
import { moodColor } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

export const GIST_GLOW = { maxBloom: 1.65, diameter: 9 } as const
export function published(memory: EpisodicMemory | undefined): memory is EpisodicMemory {
  return !!memory && Number.isFinite(memory.semanticStage) && memory.semanticStage >= 1
}

export function gistGlow(memories: readonly (EpisodicMemory | undefined)[]) {
  let count = 0
  const color: [number, number, number] = [0, 0, 0]
  for (const memory of memories) {
    if (!published(memory)) continue
    const tint = hexToLinearRgb(moodColor(memory.emotion.mood))
    count++
    for (let i = 0; i < 3; i++) color[i] += tint[i]
  }
  if (!count) return null
  for (let i = 0; i < 3; i++) color[i] /= count
  return { count, color, bloom: Math.min(GIST_GLOW.maxBloom, 0.7 + Math.log2(1 + count) * 0.16) }
}
