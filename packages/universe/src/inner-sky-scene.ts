import { createForceSimulation, type ForceSimNodeIndex } from '@cosimosi/force-sim'
import { createEmotion, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory, Neuron, Synapse } from '@cosimosi/memory'

import { buildUniverseGraph } from './build-graph.ts'
import { SHOWCASE_UNIVERSE_TIME } from './showcase-scene.ts'

// The inner-sky bench's universe: the sixteen fictional memories of the one-universe wireframes,
// each with a published gist, laid out by the real seeded force-sim over a fixture graph (VIS-16).
// Nothing here is persisted or read from a server: the coordinates are computed on every call and
// handed back as one Float32Array (VIS-17), exactly as the other showcase scenes hand theirs.
//
// The titles, gist sentences and view prices are the wireframes' illustrative copy. The bench never
// calls ViewSemantic, so the gist sentence and the price are fixture text the bench shows in place of
// a server read — say so wherever they are shown.

/** The five colour groups the one-universe wireframes use, so every variant's stars match. */
export type InnerSkyToneGroup = 'gold' | 'sky' | 'pink' | 'violet' | 'mint'

/** Which cluster of shared neurons a fixture memory belongs to — the source of its constellation. */
type FixtureCluster = 'family' | 'journey' | 'growth' | 'home'

/** Neurons several memories share across clusters, so the constellations touch instead of floating apart. */
type FixtureBridge = 'water' | 'morning' | 'evening' | 'books' | 'moving' | 'walk' | 'friend'

interface InnerSkyFixtureRow {
  readonly key: string
  readonly title: string
  readonly gist: string
  readonly twinkleCost: number
  readonly tone: InnerSkyToneGroup
  /** A mood whose existing star colour falls in `tone` — no new colour channel. */
  readonly mood: Mood
  readonly cluster: FixtureCluster
  readonly bridges: readonly FixtureBridge[]
}

// Gold: JOY and GRATITUDE. Sky: TIRED and SAD. Pink: LOVE. Violet: EMPTINESS and FEAR.
// Mint: RELIEF and CALM. Each mood's colour is the default palette's (`moodColor`).
const ROWS: readonly InnerSkyFixtureRow[] = [
  {
    key: 'riverside-walk',
    title: '강변 산책',
    gist: '엄마와 나란히 걸으면 말이 없어도 마음이 편해진다.',
    twinkleCost: 7,
    tone: 'gold',
    mood: 'GRATITUDE',
    cluster: 'family',
    bridges: ['water', 'walk'],
  },
  {
    key: 'dawn-train',
    title: '새벽 기차',
    gist: '낯선 곳으로 떠날 때 나는 두려움보다 설렘을 먼저 느낀다.',
    twinkleCost: 10,
    tone: 'sky',
    mood: 'TIRED',
    cluster: 'journey',
    bridges: ['morning', 'moving'],
  },
  {
    key: 'old-bookshop',
    title: '오래된 책방',
    gist: '잠깐 길을 돌아간 덕분에 나만의 자리를 찾았다.',
    twinkleCost: 4,
    tone: 'violet',
    mood: 'EMPTINESS',
    cluster: 'growth',
    bridges: ['books'],
  },
  {
    key: 'first-recital',
    title: '첫 연주',
    gist: '틀린 음보다 끝까지 들어 준 사람들의 얼굴이 남았다.',
    twinkleCost: 7,
    tone: 'pink',
    mood: 'LOVE',
    cluster: 'growth',
    bridges: ['evening', 'friend'],
  },
  {
    key: 'rainy-stop',
    title: '빗속의 정류장',
    gist: '우산을 기울여 준 작은 배려가 하루를 바꿨다.',
    twinkleCost: 4,
    tone: 'mint',
    mood: 'RELIEF',
    cluster: 'home',
    bridges: ['water', 'friend'],
  },
  {
    key: 'friends-letter',
    title: '친구의 편지',
    gist: '오랜만에 만난 사이에도 어제 하던 말을 이어 갈 수 있다.',
    twinkleCost: 7,
    tone: 'violet',
    mood: 'EMPTINESS',
    cluster: 'growth',
    bridges: ['books', 'friend'],
  },
  {
    key: 'late-supper',
    title: '늦은 저녁',
    gist: '지친 날에는 함께 차려 먹는 밥 한 끼가 큰 힘이 된다.',
    twinkleCost: 10,
    tone: 'pink',
    mood: 'LOVE',
    cluster: 'family',
    bridges: ['evening'],
  },
  {
    key: 'last-class',
    title: '마지막 수업',
    gist: '내가 가르치며 더 많이 배운 시간이었다.',
    twinkleCost: 4,
    tone: 'gold',
    mood: 'GRATITUDE',
    cluster: 'growth',
    bridges: ['books'],
  },
  {
    key: 'summer-sea',
    title: '여름 바다',
    gist: '아무 일정도 없는 오후가 내게는 필요했다.',
    twinkleCost: 7,
    tone: 'sky',
    mood: 'TIRED',
    cluster: 'journey',
    bridges: ['water'],
  },
  {
    key: 'saturday-morning',
    title: '토요일 아침',
    gist: '아빠와 빵을 고르는 일이 일주일 중 가장 기다려졌다.',
    twinkleCost: 4,
    tone: 'gold',
    mood: 'JOY',
    cluster: 'family',
    bridges: ['morning'],
  },
  {
    key: 'mountain-trail',
    title: '등산길',
    gist: '쉬어 가기로 한 순간부터 풍경이 눈에 들어왔다.',
    twinkleCost: 10,
    tone: 'mint',
    mood: 'CALM',
    cluster: 'journey',
    bridges: ['walk'],
  },
  {
    key: 'first-night-alone',
    title: '자취 첫날',
    gist: '혼자만의 공간에 불을 켜니 비로소 실감이 났다.',
    twinkleCost: 7,
    tone: 'violet',
    mood: 'FEAR',
    cluster: 'home',
    bridges: ['moving', 'evening'],
  },
  {
    key: 'winter-alley',
    title: '겨울 골목',
    gist: '돌아갈 집이 있다는 게 유난히 고마웠다.',
    twinkleCost: 4,
    tone: 'pink',
    mood: 'LOVE',
    cluster: 'family',
    bridges: ['evening', 'walk'],
  },
  {
    key: 'sunny-window',
    title: '햇빛 드는 창가',
    gist: '무언가를 돌보는 일이 나를 다시 일으켜 주었다.',
    twinkleCost: 10,
    tone: 'gold',
    mood: 'JOY',
    cluster: 'home',
    bridges: ['morning'],
  },
  {
    key: 'swimming-pool',
    title: '수영장',
    gist: '몸에 힘을 뺀 뒤에야 물 위에 뜰 수 있었다.',
    twinkleCost: 7,
    tone: 'sky',
    mood: 'SAD',
    cluster: 'journey',
    bridges: ['water'],
  },
  {
    key: 'night-before-moving',
    title: '이사 전날',
    gist: '오래 머문 곳을 떠나며 내게 소중한 것이 선명해졌다.',
    twinkleCost: 4,
    tone: 'violet',
    mood: 'FEAR',
    cluster: 'home',
    bridges: ['moving'],
  },
]

/** One fixture memory's bench-only copy: what the quote and the faked read show. */
export interface InnerSkyGistFixture {
  readonly memoryId: string
  readonly title: string
  /** The wireframe's illustrative gist sentence — shown in place of a ViewSemantic read. */
  readonly gist: string
  /** The wireframe's illustrative view price in Twinkle. Nothing is ever spent. */
  readonly twinkleCost: number
  readonly tone: InnerSkyToneGroup
}

export interface InnerSkyShowcaseScene {
  /** Every memory, each with a published gist (semantic stage 1 to 4). */
  readonly memories: readonly EpisodicMemory[]
  readonly neurons: readonly Neuron[]
  readonly synapses: readonly Synapse[]
  /** The settled layout: neurons first, then memories (VIS-17). Computed, never stored. */
  readonly positions: Float32Array
  readonly nodeIndex: ForceSimNodeIndex
  readonly neuronCount: number
  /** Bench copy keyed by memory id. */
  readonly gists: Readonly<Record<string, InnerSkyGistFixture>>
}

/** Weight of a memory's own neuron, its cluster hub and a shared bridge neuron. */
const OWN_WEIGHT = 1
const HUB_WEIGHT = 0.85
const BRIDGE_WEIGHT = 0.6
/** Base strength of a synapse, and what each further memory firing the same pair adds. */
const SYNAPSE_BASE_STRENGTH = 0.32
const SYNAPSE_SHARED_GAIN = 0.16
/** How many solver ticks the bench grants the layout before it shows it; it settles well before. */
const LAYOUT_MAX_TICKS = 1500
const LAYOUT_TICK_SECONDS = 1 / 60

/** Days before the showcase present each memory was last returned to — varied, so brightness varies. */
const RECALLED_DAYS_AGO = [2, 9, 30, 5, 14, 60, 1, 21, 40, 3, 11, 7, 90, 18, 26, 4] as const

function dayBefore(days: number): string {
  const [year, month, day] = SHOWCASE_UNIVERSE_TIME.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) - days * 86_400_000).toISOString().slice(0, 10)
}

function addNeuron(neurons: Map<string, number>, id: string): void {
  neurons.set(id, (neurons.get(id) ?? 0) + 1)
}

/**
 * The inner-sky bench scene. Each memory activates its own neuron, its cluster's hub and one or two
 * bridge neurons; every pair of neurons one memory fires is a synapse whose strength grows with the
 * memories that share it. The force-sim then lays the graph out from `force_sim.seed`, the same path
 * the live universe takes, and runs until it settles.
 */
export function innerSkyShowcaseScene(): InnerSkyShowcaseScene {
  const connectivity = new Map<string, number>()
  const pairCounts = new Map<string, number>()
  const memories: EpisodicMemory[] = ROWS.map((row, i) => {
    const neuronIds = [
      `inner-sky-own-${row.key}`,
      `inner-sky-hub-${row.cluster}`,
      ...row.bridges.map((bridge) => `inner-sky-bridge-${bridge}`),
    ]
    for (const id of neuronIds) addNeuron(connectivity, id)
    for (let a = 0; a < neuronIds.length; a++) {
      for (let b = a + 1; b < neuronIds.length; b++) {
        const pair = [neuronIds[a], neuronIds[b]].sort().join('|')
        pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + 1)
      }
    }
    const recalled = dayBefore(RECALLED_DAYS_AGO[i % RECALLED_DAYS_AGO.length])
    return {
      id: `inner-sky-${row.key}`,
      diaryId: `inner-sky-${row.key}-diary`,
      name: row.title,
      emotion: createEmotion(row.mood),
      // Spread across the range so the episodic stars keep their own size channel; the inside stars
      // never read it.
      baseStrength: 0.45 + ((i * 7) % 9) * 0.05,
      recallCount: i % 3,
      createdUniverseTime: dayBefore(RECALLED_DAYS_AGO[i % RECALLED_DAYS_AGO.length] + 30),
      lastRecalledUniverseTime: recalled,
      seed: BigInt(410_017 + i * 7_919),
      activations: neuronIds.map((neuronId, n) => ({
        neuronId,
        weight: n === 0 ? OWN_WEIGHT : n === 1 ? HUB_WEIGHT : BRIDGE_WEIGHT,
      })),
      decayStages: [],
      forgettingOffsetDays: 0,
      currentText: row.title,
      // Every memory has published a gist; the stage is varied only so the bench proves the inside
      // star ignores it (a gist adds no second weight).
      semanticStage: 1 + (i % 4),
    }
  })

  const neurons: Neuron[] = [...connectivity.entries()].map(([id, degree]) => ({
    id,
    name: null,
    neuronType: id.includes('-own-') ? 'entity' : 'semantic',
    connectivity: degree,
  }))
  const synapses: Synapse[] = [...pairCounts.entries()].map(([pair, shared]) => {
    const [neuronAId, neuronBId] = pair.split('|')
    return {
      id: `inner-sky-synapse-${pair}`,
      neuronAId,
      neuronBId,
      strength: Math.min(1, SYNAPSE_BASE_STRENGTH + (shared - 1) * SYNAPSE_SHARED_GAIN),
      coActivationCount: shared,
      lastActivatedUniverseTime: SHOWCASE_UNIVERSE_TIME,
    }
  })

  const graph = buildUniverseGraph({
    memories,
    neurons,
    synapses,
    universeTime: SHOWCASE_UNIVERSE_TIME,
  })
  const sim = createForceSimulation(graph)
  for (let tick = 0; tick < LAYOUT_MAX_TICKS && !sim.settled; tick++) sim.tick(LAYOUT_TICK_SECONDS)

  const gists: Record<string, InnerSkyGistFixture> = {}
  ROWS.forEach((row, i) => {
    const memoryId = memories[i].id
    gists[memoryId] = {
      memoryId,
      title: row.title,
      gist: row.gist,
      twinkleCost: row.twinkleCost,
      tone: row.tone,
    }
  })

  return {
    memories,
    neurons,
    synapses,
    positions: new Float32Array(sim.coordinates),
    nodeIndex: sim.nodeIndex,
    neuronCount: neurons.length,
    gists,
  }
}
