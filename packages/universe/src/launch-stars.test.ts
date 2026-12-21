import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { beforeEach, describe, expect, it } from 'vitest'

import { useEpisodicMemoryStore } from './episodic-memory-store.ts'
import { insertLaunchedMemories, isPastDated, skipsUnwrittenDates } from './launch-stars.ts'

function existing(id: string): EpisodicMemory {
  return {
    id,
    diaryId: 'd',
    name: id,
    emotion: createEmotion('CALM'),
    baseStrength: 0.5,
    recallCount: 0,
    createdUniverseTime: '2026-01-01',
    lastRecalledUniverseTime: null,
    seed: null,
    activations: [],
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: 'a memory',
    semanticStage: 0,
  }
}

describe('isPastDated', () => {
  it('is true only when the diary date precedes a set universe time', () => {
    expect(isPastDated('2026-01-01', '2026-02-01')).toBe(true)
    expect(isPastDated('2026-02-01', '2026-02-01')).toBe(false)
    expect(isPastDated('2026-03-01', '2026-02-01')).toBe(false)
  })

  it('is never past in an empty universe (no clock yet)', () => {
    expect(isPastDated('2020-01-01', null)).toBe(false)
  })
})

describe('skipsUnwrittenDates', () => {
  it('is true only when the date is more than one day after the clock', () => {
    expect(skipsUnwrittenDates('2026-07-03', '2026-07-01')).toBe(true)
    expect(skipsUnwrittenDates('2026-09-01', '2026-07-01')).toBe(true)
    expect(skipsUnwrittenDates('2026-03-01', '2026-02-27')).toBe(true)
  })

  it('is false for the next day, the same day and an earlier date', () => {
    expect(skipsUnwrittenDates('2026-07-02', '2026-07-01')).toBe(false)
    expect(skipsUnwrittenDates('2026-03-01', '2026-02-28')).toBe(false)
    expect(skipsUnwrittenDates('2026-07-01', '2026-07-01')).toBe(false)
    expect(skipsUnwrittenDates('2026-06-01', '2026-07-01')).toBe(false)
  })

  it('is false for a null clock and an unparsable date', () => {
    expect(skipsUnwrittenDates('2026-07-10', null)).toBe(false)
    expect(skipsUnwrittenDates('', '2026-07-01')).toBe(false)
    expect(skipsUnwrittenDates('2026-7-10', '2026-07-01')).toBe(false)
    expect(skipsUnwrittenDates('2026-13-40', '2026-07-01')).toBe(false)
  })
})

describe('insertLaunchedMemories', () => {
  beforeEach(() => {
    useEpisodicMemoryStore.getState().setAll([existing('old')])
  })

  it('optimistically inserts one memory per returned id, memory-level only', () => {
    insertLaunchedMemories(
      [
        {
          name: 'New memory',
          mood: 'JOY',
          sourceText: 'A new memory happened.',
          neurons: [{ name: 'n1', type: 'entity' }],
        },
      ],
      ['mem-1'],
      '2026-06-01',
      'diary-1',
    )
    const store = useEpisodicMemoryStore.getState()
    expect(store.ids).toEqual(['old', 'mem-1'])
    const inserted = store.byId['mem-1']
    expect(inserted?.name).toBe('New memory')
    expect(inserted?.emotion.mood).toBe('JOY')
    expect(inserted?.createdUniverseTime).toBe('2026-06-01')
    // Only the memory itself — neurons / synapses are server-decided and fill on the next read.
    expect(inserted?.activations).toEqual([])
  })

  it('inserts nothing for a past-dated launch (server returns no ids), leaving the store untouched', () => {
    insertLaunchedMemories(
      [{ name: 'Kept', mood: 'SAD', sourceText: 'Kept.', neurons: [] }],
      [],
      '2020-01-01',
      'diary-1',
    )
    expect(useEpisodicMemoryStore.getState().ids).toEqual(['old'])
  })

  it('appends only as many memories as the server returned ids', () => {
    insertLaunchedMemories(
      [
        { name: 'First', mood: 'JOY', sourceText: 'First.', neurons: [] },
        { name: 'Second', mood: 'SAD', sourceText: 'Second.', neurons: [] },
      ],
      ['mem-1'],
      '2026-06-01',
      'diary-1',
    )
    expect(useEpisodicMemoryStore.getState().ids).toEqual(['old', 'mem-1'])
  })
})
