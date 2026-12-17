import { createEmotion, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory, Neuron, Synapse, UniverseSnapshot } from '@cosimosi/memory'

import { SHOWCASE_UNIVERSE_TIME } from './showcase-scene.ts'

// The inner-sky bench's universe: the sixteen fictional memories of the one-universe wireframes,
// each with a published gist. Domain facts only — moods, strengths, stages and which neurons each
// memory fired. Positions come from the real force sim over this graph (VIS-16); nothing here holds
// a coordinate. The titles, gist sentences and quote figures are bench copy and live with the panel.
//
// Moods are chosen so that each memory's existing star colour falls in the family the wireframe gave
// it (gold · sky · pink · violet · mint); the test pins that through `hueFamilyOf`.

interface InnerSkyFixtureMemory {
  readonly key: string
  readonly mood: Mood
  /** The gist stage — deeper for the cheaper quotes, as `gistViewCost` prices them. */
  readonly stage: number
  readonly strength: number
  readonly daysAgo: number
  readonly neurons: readonly string[]
}

/** In wireframe order: the four rows of quote ids, 1-1 … 4-4. */
const MEMORIES: readonly InnerSkyFixtureMemory[] = [
  {
    key: 'walk',
    mood: 'GRATITUDE',
    stage: 2,
    strength: 0.72,
    daysAgo: 40,
    neurons: ['river', 'mum', 'together'],
  },
  {
    key: 'train',
    mood: 'TIRED',
    stage: 1,
    strength: 0.6,
    daysAgo: 12,
    neurons: ['station', 'leaving', 'dawn'],
  },
  {
    key: 'bookshop',
    mood: 'EMPTINESS',
    stage: 3,
    strength: 0.5,
    daysAgo: 120,
    neurons: ['bookshop', 'rest', 'alone'],
  },
  {
    key: 'concert',
    mood: 'LOVE',
    stage: 2,
    strength: 0.8,
    daysAgo: 70,
    neurons: ['music', 'together', 'stage'],
  },
  {
    key: 'busstop',
    mood: 'RELIEF',
    stage: 3,
    strength: 0.55,
    daysAgo: 150,
    neurons: ['station', 'rain', 'kindness'],
  },
  {
    key: 'letter',
    mood: 'EMPTINESS',
    stage: 2,
    strength: 0.62,
    daysAgo: 60,
    neurons: ['friend', 'together', 'words'],
  },
  {
    key: 'dinner',
    mood: 'LOVE',
    stage: 1,
    strength: 0.66,
    daysAgo: 9,
    neurons: ['home', 'together', 'kindness'],
  },
  {
    key: 'lastclass',
    mood: 'GRATITUDE',
    stage: 3,
    strength: 0.7,
    daysAgo: 200,
    neurons: ['school', 'students', 'leaving'],
  },
  {
    key: 'sea',
    mood: 'TIRED',
    stage: 2,
    strength: 0.58,
    daysAgo: 95,
    neurons: ['sea', 'rest', 'summer'],
  },
  {
    key: 'saturday',
    mood: 'JOY',
    stage: 3,
    strength: 0.75,
    daysAgo: 180,
    neurons: ['dad', 'dawn', 'home'],
  },
  {
    key: 'hike',
    mood: 'CALM',
    stage: 1,
    strength: 0.6,
    daysAgo: 20,
    neurons: ['mountain', 'rest', 'alone'],
  },
  {
    key: 'firstnight',
    mood: 'FEAR',
    stage: 2,
    strength: 0.64,
    daysAgo: 85,
    neurons: ['home', 'alone', 'leaving'],
  },
  {
    key: 'alley',
    mood: 'LOVE',
    stage: 3,
    strength: 0.52,
    daysAgo: 240,
    neurons: ['alley', 'home', 'winter'],
  },
  {
    key: 'window',
    mood: 'JOY',
    stage: 1,
    strength: 0.68,
    daysAgo: 6,
    neurons: ['window', 'kindness', 'dawn'],
  },
  {
    key: 'pool',
    mood: 'SAD',
    stage: 2,
    strength: 0.57,
    daysAgo: 110,
    neurons: ['pool', 'rest', 'summer'],
  },
  {
    key: 'moving',
    mood: 'EMPTINESS',
    stage: 3,
    strength: 0.6,
    daysAgo: 160,
    neurons: ['home', 'leaving', 'words'],
  },
]

/** The memory ids of the bench, in wireframe order. */
export const INNER_SKY_SHOWCASE_MEMORY_IDS: readonly string[] = MEMORIES.map(
  (memory) => `inner-${memory.key}`,
)

function dayBefore(days: number): string {
  const [year, month, day] = SHOWCASE_UNIVERSE_TIME.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, day!) - days * 86_400_000).toISOString().slice(0, 10)
}

/**
 * The bench universe. `published: false` keeps every memory and its place but takes every gist
 * away (stage 0) — the state with no glow and no entrance.
 */
export function innerSkyShowcaseUniverse(published = true): UniverseSnapshot {
  const neuronKeys = [...new Set(MEMORIES.flatMap((memory) => memory.neurons))].sort()
  const degree = new Map<string, number>()
  for (const memory of MEMORIES) {
    for (const key of memory.neurons) degree.set(key, (degree.get(key) ?? 0) + 1)
  }
  const neurons: Neuron[] = neuronKeys.map((key) => ({
    id: `inner-n-${key}`,
    name: key,
    neuronType: 'semantic',
    connectivity: degree.get(key) ?? 0,
  }))

  // A synapse for every pair of neurons that fired together, canonical a < b; repeated co-firing
  // strengthens it, so the shared themes (home, rest, leaving) pull their memories together.
  const pairs = new Map<string, { a: string; b: string; count: number; daysAgo: number }>()
  for (const memory of MEMORIES) {
    const ids = memory.neurons.map((key) => `inner-n-${key}`).sort()
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const id = `${ids[i]}|${ids[j]}`
        const pair = pairs.get(id)
        if (pair) {
          pair.count += 1
          pair.daysAgo = Math.min(pair.daysAgo, memory.daysAgo)
        } else {
          pairs.set(id, { a: ids[i]!, b: ids[j]!, count: 1, daysAgo: memory.daysAgo })
        }
      }
    }
  }
  const synapses: Synapse[] = [...pairs.values()].map((pair) => ({
    id: `inner-s-${pair.a}-${pair.b}`,
    neuronAId: pair.a,
    neuronBId: pair.b,
    strength: Math.min(0.9, 0.35 + pair.count * 0.2),
    coActivationCount: pair.count,
    lastActivatedUniverseTime: dayBefore(pair.daysAgo),
  }))

  const memories: EpisodicMemory[] = MEMORIES.map((memory, i) => ({
    id: INNER_SKY_SHOWCASE_MEMORY_IDS[i]!,
    diaryId: `inner-diary-${memory.key}`,
    name: memory.key,
    emotion: createEmotion(memory.mood),
    baseStrength: memory.strength,
    recallCount: 0,
    createdUniverseTime: dayBefore(memory.daysAgo + 30),
    lastRecalledUniverseTime: dayBefore(memory.daysAgo),
    seed: BigInt(41_000_003 + i * 7_919),
    activations: memory.neurons.map((key, k) => ({
      neuronId: `inner-n-${key}`,
      weight: k === 0 ? 1 : 0.6,
    })),
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: memory.key,
    semanticStage: published ? memory.stage : 0,
  }))

  return { memories, neurons, synapses, universeTime: SHOWCASE_UNIVERSE_TIME }
}
