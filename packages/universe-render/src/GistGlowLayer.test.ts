import { it, expect } from 'vitest'
import type { EpisodicMemory } from '@cosimosi/memory'
import { risenIds } from './GistGlowLayer.tsx'
it('skips initial hydration, replay and stale stages, then sends each new rise once', () => {
  const seen = new Map<string, number>()
  const read = (stage: number) =>
    risenIds(seen, [{ id: 'a', semanticStage: stage } as EpisodicMemory])
  expect(read(1)).toEqual([])
  expect(read(2)).toEqual(['a'])
  expect(read(1)).toEqual([])
  expect(read(2)).toEqual([])
  expect(read(3)).toEqual(['a'])
  expect(risenIds(seen, [])).toEqual([])
  expect(read(0)).toEqual([])
  expect(read(1)).toEqual(['a'])
})
