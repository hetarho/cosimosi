import { describe, expect, it } from 'vitest'

import { pickAwakenSeeds, recentlyActiveNeuronIds, type AwakenAnchor } from './pick-awaken-seed.ts'

// A tiny 4-point field on the x-axis: indices 0..3 at x = 0,10,20,30.
const FIELD = new Float32Array([0, 0, 0, 10, 0, 0, 20, 0, 0, 30, 0, 0])
const COUNT = 4

function seededRandom(sequence: readonly number[]): () => number {
  let i = 0
  return () => sequence[i++ % sequence.length] ?? 0
}

describe('recentlyActiveNeuronIds', () => {
  const memories = [
    {
      createdUniverseTime: '2026-01-10',
      lastRecalledUniverseTime: null,
      activations: [{ neuronId: 'recent' }],
    },
    {
      createdUniverseTime: '2025-06-01',
      lastRecalledUniverseTime: null,
      activations: [{ neuronId: 'old' }],
    },
    {
      createdUniverseTime: '2025-01-01',
      lastRecalledUniverseTime: '2026-01-09',
      activations: [{ neuronId: 'recalled' }],
    },
  ]

  it('returns neurons of memories created/recalled inside the window, dropping stale ones', () => {
    const ids = recentlyActiveNeuronIds({ memories, universeTime: '2026-01-11', windowDays: 3 })
    expect([...ids].sort()).toEqual(['recalled', 'recent'])
  })

  it('honors excludeIds (the just-born neurons are not their own anchor)', () => {
    const ids = recentlyActiveNeuronIds({
      memories,
      universeTime: '2026-01-11',
      windowDays: 3,
      excludeIds: new Set(['recent']),
    })
    expect([...ids]).toEqual(['recalled'])
  })

  it('returns nothing when there is no universe time', () => {
    expect(recentlyActiveNeuronIds({ memories, universeTime: null, windowDays: 3 })).toEqual([])
  })
})

describe('pickAwakenSeeds', () => {
  const noRandom = () => 0

  it('picks the latent point nearest an anchor', () => {
    const anchors: AwakenAnchor[] = [[19, 0, 0]] // closest to index 2 (x=20)
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set(),
      anchors,
      births: 1,
      random: noRandom,
    })
    expect(picks).toEqual([2])
  })

  it('falls back to a random point when there is no recent cue', () => {
    // random 0.5 * 4 available → floor 2 → the 3rd available index (2).
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set(),
      anchors: [],
      births: 1,
      random: seededRandom([0.5]),
    })
    expect(picks).toEqual([2])
  })

  it('gives N simultaneous births N distinct latent points', () => {
    const anchors: AwakenAnchor[] = [[0, 0, 0]]
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set(),
      anchors,
      births: 3,
      random: noRandom,
    })
    expect(new Set(picks).size).toBe(3)
    expect(picks).toEqual([0, 1, 2]) // nearest-first from anchor at origin
  })

  it('prefers fresh knots even when spent ones are closer', () => {
    const anchors: AwakenAnchor[] = [[0, 0, 0]]
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set([0, 1]),
      anchors,
      births: 2,
      random: noRandom,
    })
    expect(picks).toEqual([2, 3])
  })

  it('reuses spent points once the field is exhausted, so no birth goes without its knot', () => {
    // One fresh point left for three births: it goes first, then the spent ones are drawn again,
    // distinct within the batch, by the same random rule.
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set([0, 1, 2]),
      anchors: [],
      births: 3,
      random: seededRandom([0, 0, 0]),
    })
    expect(picks).toEqual([3, 0, 1])
  })

  it('reuses the nearest spent knots once the last fresh knot is taken', () => {
    const anchored = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed: new Set([0, 1, 2]),
      anchors: [[0, 0, 0]],
      births: 3,
      random: noRandom,
    })
    expect(anchored).toEqual([3, 0, 1])
  })

  it('keeps a large burst distinct until every knot has been picked', () => {
    const consumed = new Set([0, 1, 2, 3])
    const births = COUNT * 40
    const picks = pickAwakenSeeds({
      positions: FIELD,
      count: COUNT,
      consumed,
      anchors: [],
      births,
      random: seededRandom([0.5]),
    })
    expect(picks).toHaveLength(births)
    expect(picks.slice(0, COUNT)).toEqual([2, 1, 3, 0])
    expect(picks.every((index) => consumed.has(index))).toBe(true)
  })

  it('returns no picks only for an empty field', () => {
    const picks = pickAwakenSeeds({
      positions: new Float32Array(0),
      count: 0,
      consumed: new Set(),
      anchors: [[0, 0, 0]],
      births: 2,
      random: noRandom,
    })
    expect(picks).toEqual([])
  })
})
