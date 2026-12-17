import { createForceSimulation } from '@cosimosi/force-sim'
import { createEmotion, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory, Neuron, Synapse, UniverseSnapshot } from '@cosimosi/memory'

import { buildUniverseGraph } from './build-graph.ts'
import { projectFilaments, type FilamentBatch } from './filament-channels.ts'
import {
  LATENT_WEB_DETAIL,
  generateLatentWeb,
  universeLatentWebParams,
  type LatentWeb,
  type LatentWebDetail,
} from './latent-web.ts'
import { SHOWCASE_UNIVERSE_TIME } from './showcase-scene.ts'

// The inner-sky bench's universe: the sixteen fictional memories of the one-universe wireframes,
// each with a published gist. Everything a reviewer sees is derived the way production derives it —
// the layout is the seeded force-sim settled over a fixture graph (VIS-16), never an authored
// coordinate, and the stars, filaments and web come from the production projections. Pure data:
// nothing is persisted, read from the server or written to a store.
//
// The scenes are illustrative. The neurons name ordinary things a scene shares with another (a
// person, a place, a time of day) so the layout has real clusters to settle into; they imply no
// collection, inference or disclosure of personal data.

export interface InnerSkyShowcaseRow {
  readonly id: string
  /** The memory's name, shown on its inside star and at the top of the quote. */
  readonly title: string
  /** A source mood whose shipped colour falls in the wireframes' colour group for this memory. */
  readonly mood: Mood
  /** The fixed quote the bench shows. A real price is the server's ([TWINK-4]); this is a stand-in. */
  readonly twinkleCost: number
  /** The illustrative gist sentence the faked read shows. */
  readonly gistText: string
  /** Ids of the fixture neurons the scene activates. */
  readonly neurons: readonly string[]
  readonly baseStrength: number
  /** Days since it was last returned to, so the outside stars differ in light as a universe does. */
  readonly daysSinceRecall: number
}

// Colour groups, as the spectrum wireframe sorts them: gold = JOY/GRATITUDE, sky = SAD/TIRED,
// pink = LOVE, violet = FEAR/EMPTINESS, mint = CALM/RELIEF.
export const INNER_SKY_SHOWCASE_ROWS: readonly InnerSkyShowcaseRow[] = [
  {
    id: 'inner-sky-river-walk',
    title: '강변 산책',
    mood: 'GRATITUDE',
    twinkleCost: 7,
    gistText: '엄마와 나란히 걸으면 말이 없어도 마음이 편해진다.',
    neurons: ['mother', 'river', 'walk'],
    baseStrength: 0.72,
    daysSinceRecall: 6,
  },
  {
    id: 'inner-sky-dawn-train',
    title: '새벽 기차',
    mood: 'SAD',
    twinkleCost: 10,
    gistText: '낯선 곳으로 떠날 때 나는 두려움보다 설렘을 먼저 느낀다.',
    neurons: ['train', 'journey', 'morning'],
    baseStrength: 0.55,
    daysSinceRecall: 40,
  },
  {
    id: 'inner-sky-old-bookshop',
    title: '오래된 책방',
    mood: 'EMPTINESS',
    twinkleCost: 4,
    gistText: '잠깐 길을 돌아간 덕분에 나만의 자리를 찾았다.',
    neurons: ['books', 'alley', 'alone'],
    baseStrength: 0.5,
    daysSinceRecall: 90,
  },
  {
    id: 'inner-sky-first-recital',
    title: '첫 연주',
    mood: 'LOVE',
    twinkleCost: 7,
    gistText: '틀린 음보다 끝까지 들어 준 사람들의 얼굴이 남았다.',
    neurons: ['music', 'audience', 'school'],
    baseStrength: 0.66,
    daysSinceRecall: 14,
  },
  {
    id: 'inner-sky-rainy-stop',
    title: '빗속의 정류장',
    mood: 'RELIEF',
    twinkleCost: 4,
    gistText: '우산을 기울여 준 작은 배려가 하루를 바꿨다.',
    neurons: ['rain', 'alley', 'stranger'],
    baseStrength: 0.48,
    daysSinceRecall: 120,
  },
  {
    id: 'inner-sky-friends-letter',
    title: '친구의 편지',
    mood: 'EMPTINESS',
    twinkleCost: 7,
    gistText: '오랜만에 만난 사이에도 어제 하던 말을 이어 갈 수 있다.',
    neurons: ['friend', 'letter', 'audience'],
    baseStrength: 0.6,
    daysSinceRecall: 30,
  },
  {
    id: 'inner-sky-late-dinner',
    title: '늦은 저녁',
    mood: 'LOVE',
    twinkleCost: 10,
    gistText: '지친 날에는 함께 차려 먹는 밥 한 끼가 큰 힘이 된다.',
    neurons: ['table', 'home', 'evening'],
    baseStrength: 0.7,
    daysSinceRecall: 3,
  },
  {
    id: 'inner-sky-last-class',
    title: '마지막 수업',
    mood: 'JOY',
    twinkleCost: 4,
    gistText: '내가 가르치며 더 많이 배운 시간이었다.',
    neurons: ['school', 'letter', 'audience'],
    baseStrength: 0.58,
    daysSinceRecall: 60,
  },
  {
    id: 'inner-sky-summer-sea',
    title: '여름 바다',
    mood: 'TIRED',
    twinkleCost: 7,
    gistText: '아무 일정도 없는 오후가 내게는 필요했다.',
    neurons: ['sea', 'journey', 'rest'],
    baseStrength: 0.62,
    daysSinceRecall: 21,
  },
  {
    id: 'inner-sky-saturday-morning',
    title: '토요일 아침',
    mood: 'JOY',
    twinkleCost: 4,
    gistText: '아빠와 빵을 고르는 일이 일주일 중 가장 기다려졌다.',
    neurons: ['father', 'table', 'morning'],
    baseStrength: 0.52,
    daysSinceRecall: 75,
  },
  {
    id: 'inner-sky-mountain-trail',
    title: '등산길',
    mood: 'CALM',
    twinkleCost: 10,
    gistText: '쉬어 가기로 한 순간부터 풍경이 눈에 들어왔다.',
    neurons: ['mountain', 'walk', 'rest'],
    baseStrength: 0.64,
    daysSinceRecall: 10,
  },
  {
    id: 'inner-sky-first-night-alone',
    title: '자취 첫날',
    mood: 'FEAR',
    twinkleCost: 7,
    gistText: '혼자만의 공간에 불을 켜니 비로소 실감이 났다.',
    neurons: ['home', 'alone', 'lamp'],
    baseStrength: 0.56,
    daysSinceRecall: 45,
  },
  {
    id: 'inner-sky-winter-alley',
    title: '겨울 골목',
    mood: 'LOVE',
    twinkleCost: 4,
    gistText: '돌아갈 집이 있다는 게 유난히 고마웠다.',
    neurons: ['winter', 'alley', 'home'],
    baseStrength: 0.5,
    daysSinceRecall: 150,
  },
  {
    id: 'inner-sky-sunny-window',
    title: '햇빛 드는 창가',
    mood: 'GRATITUDE',
    twinkleCost: 10,
    gistText: '무언가를 돌보는 일이 나를 다시 일으켜 주었다.',
    neurons: ['plants', 'lamp', 'morning'],
    baseStrength: 0.68,
    daysSinceRecall: 8,
  },
  {
    id: 'inner-sky-swimming-pool',
    title: '수영장',
    mood: 'TIRED',
    twinkleCost: 7,
    gistText: '몸에 힘을 뺀 뒤에야 물 위에 뜰 수 있었다.',
    neurons: ['pool', 'river', 'rest'],
    baseStrength: 0.54,
    daysSinceRecall: 33,
  },
  {
    id: 'inner-sky-moving-eve',
    title: '이사 전날',
    mood: 'EMPTINESS',
    twinkleCost: 4,
    gistText: '오래 머문 곳을 떠나며 내게 소중한 것이 선명해졌다.',
    neurons: ['home', 'boxes', 'evening'],
    baseStrength: 0.6,
    daysSinceRecall: 55,
  },
]

/** The stage every fixture gist is published at: one published gist per memory, nothing deeper. */
const INNER_SKY_SHOWCASE_STAGE = 1
/** Most ticks the bench will spend settling its layout before it draws what it has. */
const INNER_SKY_SETTLE_TICKS = 600
/** The step each settle tick advances, in seconds (the sim's own 60 Hz reference). */
const INNER_SKY_SETTLE_STEP = 1 / 60

export interface InnerSkyShowcaseScene {
  readonly rows: readonly InnerSkyShowcaseRow[]
  /** Every fixture memory, each with a published gist. */
  readonly memories: readonly EpisodicMemory[]
  /** Neurons come first in the coordinate buffer (VIS-17), so memories start at this slot. */
  readonly neuronCount: number
  /** The settled seeded layout: interleaved xyz, neurons then memories (VIS-17). */
  readonly positions: Float32Array
  readonly neuronIndexById: Readonly<Record<string, number>>
  readonly memoryIndexById: Readonly<Record<string, number>>
  readonly filaments: FilamentBatch
  readonly latentWeb: LatentWeb
}

function dayBefore(days: number): string {
  const [year, month, day] = SHOWCASE_UNIVERSE_TIME.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) - days * 86_400_000).toISOString().slice(0, 10)
}

/** The bench's stored facts: memories, the neurons their scenes share and the synapses between them. */
export function innerSkyShowcaseUniverse(
  rows: readonly InnerSkyShowcaseRow[] = INNER_SKY_SHOWCASE_ROWS,
): UniverseSnapshot {
  const neuronIds = [...new Set(rows.flatMap((row) => row.neurons))]
  const degree = new Map<string, number>()
  for (const row of rows) for (const id of row.neurons) degree.set(id, (degree.get(id) ?? 0) + 1)
  const neurons: Neuron[] = neuronIds.map((id) => ({
    id: `inner-sky-neuron-${id}`,
    name: id,
    neuronType: 'semantic',
    connectivity: degree.get(id) ?? 0,
  }))
  // A synapse wherever two neurons fired together in one scene, stronger the more scenes share them.
  const pairs = new Map<string, { a: string; b: string; count: number }>()
  for (const row of rows) {
    for (let i = 0; i < row.neurons.length; i++)
      for (let j = i + 1; j < row.neurons.length; j++) {
        const [a, b] = [row.neurons[i], row.neurons[j]].sort() as [string, string]
        const key = `${a}|${b}`
        const pair = pairs.get(key)
        if (pair) pair.count++
        else pairs.set(key, { a, b, count: 1 })
      }
  }
  const synapses: Synapse[] = [...pairs.values()].map(({ a, b, count }) => ({
    id: `inner-sky-synapse-${a}-${b}`,
    neuronAId: `inner-sky-neuron-${a}`,
    neuronBId: `inner-sky-neuron-${b}`,
    strength: Math.min(1, 0.45 + 0.2 * count),
    coActivationCount: count,
    lastActivatedUniverseTime: SHOWCASE_UNIVERSE_TIME,
  }))
  const memories: EpisodicMemory[] = rows.map((row, i) => {
    const recalled = dayBefore(row.daysSinceRecall)
    return {
      id: row.id,
      diaryId: `${row.id}-diary`,
      name: row.title,
      emotion: createEmotion(row.mood),
      baseStrength: row.baseStrength,
      recallCount: 1,
      createdUniverseTime: dayBefore(row.daysSinceRecall + 30),
      lastRecalledUniverseTime: recalled,
      seed: BigInt(410_003 + i * 7_919),
      activations: row.neurons.map((id) => ({ neuronId: `inner-sky-neuron-${id}`, weight: 1 })),
      decayStages: [],
      forgettingOffsetDays: 0,
      currentText: row.title,
      semanticStage: INNER_SKY_SHOWCASE_STAGE,
    }
  })
  return { memories, neurons, synapses, universeTime: SHOWCASE_UNIVERSE_TIME }
}

/**
 * The bench universe, laid out by the seeded force-sim (VIS-16): the same graph always settles to
 * the same coordinates, so every reviewer sees the same inner sky. Run once per mount; the buffer is
 * handed to the layers as a ref and never becomes state (VIS-17).
 */
export function innerSkyShowcaseScene(detail: LatentWebDetail = LATENT_WEB_DETAIL.web) {
  const rows = INNER_SKY_SHOWCASE_ROWS
  const universe = innerSkyShowcaseUniverse(rows)
  const simulation = createForceSimulation(buildUniverseGraph(universe))
  for (let tick = 0; tick < INNER_SKY_SETTLE_TICKS && !simulation.settled; tick++)
    simulation.tick(INNER_SKY_SETTLE_STEP)
  const { nodeIndex } = simulation
  const params = universeLatentWebParams(detail)
  return {
    rows,
    memories: universe.memories,
    neuronCount: universe.neurons.length,
    positions: Float32Array.from(simulation.coordinates),
    neuronIndexById: nodeIndex.neurons,
    memoryIndexById: nodeIndex.episodicMemories,
    filaments: projectFilaments(universe.synapses, nodeIndex.neurons, SHOWCASE_UNIVERSE_TIME),
    // One volume: the web's upper sheet is folded into the lens band, because this bench replaces
    // the lifted gist copy with the light at the centre (the one-universe ideation).
    latentWeb: generateLatentWeb({ ...params, sheetZMin: params.zMin, sheetZMax: params.zMax }),
  } satisfies InnerSkyShowcaseScene
}
