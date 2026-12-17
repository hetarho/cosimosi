import { MOODS, createEmotion, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory, Neuron, Synapse, UniverseSnapshot } from '@cosimosi/memory'
import { SEMANTIC_MAX_STAGE } from '@cosimosi/memory-logic'

import { buildContributors, type NebulaContributors } from './contributors.ts'
import { gistStarInstances } from './gist-star-channels.ts'
import { generateLatentWeb, type LatentWeb, type LatentWebDetail } from './latent-web.ts'
import { projectFilaments, type FilamentBatch } from './filament-channels.ts'

// The scenes the design showcase reads a body against, shared by web and mobile so a difference
// between the two surfaces is a real parity finding rather than two authors' idea of the same
// specimen. Every scene is built from the SAME projections production uses (starChannels,
// projectFilaments, gistStarInstances, buildContributors) over fixture domain facts — a body is
// reviewed through its real channel path or the review is of something else. Pure data: nothing
// here is persisted, read from the server, or written back to a store.
//
// A bench magnifies. Production sizes are tuned for a universe seen from its own distance, and a
// specimen is read at arm's length, so the magnifications below are declared per scene rather than
// hidden inside a panel's camera.

/** The present every fixture is dated against — a specimen has to be reproducible. */
export const SHOWCASE_UNIVERSE_TIME = '2026-01-28'

/** Days since the last recall, recent → long closed. The forgetting row's whole variable. */
export const SHOWCASE_ELAPSED_DAYS = [0, 20, 60, 150, 400] as const

const FORGETTING_MOOD = 'CALM' as const
const FORGETTING_STRENGTH = 0.7
/** One seed across the row: the form is identity, and identity does not fade. */
const FORGETTING_SEED = 991_027n
const ROW_SPACING = 9

export interface ForgettingShowcaseScene {
  readonly memories: readonly EpisodicMemory[]
  readonly positions: Float32Array
}

/** Wind a universe date back by `days` from the showcase present. */
function dayBefore(days: number): string {
  const [year, month, day] = SHOWCASE_UNIVERSE_TIME.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) - days * 86_400_000).toISOString().slice(0, 10)
}

function fixtureMemory(overrides: Partial<EpisodicMemory> & { id: string }): EpisodicMemory {
  return {
    diaryId: `${overrides.id}-diary`,
    name: overrides.id,
    emotion: createEmotion('NEUTRAL'),
    baseStrength: 0.6,
    recallCount: 0,
    createdUniverseTime: SHOWCASE_UNIVERSE_TIME,
    lastRecalledUniverseTime: null,
    seed: null,
    activations: [],
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: overrides.id,
    semanticStage: 0,
    ...overrides,
  }
}

/**
 * One memory at five ages, in a row. Mood, strength and seed are held identical so the only
 * variable is how long it has been since the memory was returned to — forgetting can only be read
 * as a difference between neighbours.
 */
export function forgettingShowcaseScene(): ForgettingShowcaseScene {
  const positions = new Float32Array(SHOWCASE_ELAPSED_DAYS.length * 3)
  const memories = SHOWCASE_ELAPSED_DAYS.map((days, i) => {
    positions[i * 3] = (i - (SHOWCASE_ELAPSED_DAYS.length - 1) / 2) * ROW_SPACING
    const recalled = dayBefore(days)
    return fixtureMemory({
      id: `forgetting-${days}`,
      name: String(days),
      emotion: createEmotion(FORGETTING_MOOD),
      baseStrength: FORGETTING_STRENGTH,
      createdUniverseTime: recalled,
      lastRecalledUniverseTime: recalled,
      seed: FORGETTING_SEED,
      currentText: FORGETTING_MOOD,
    })
  })
  return { memories, positions }
}

/**
 * A body bench: several instances at ONE mood and ONE strength, differing only by seed. Form is the
 * variable, so brightness and colour are held still — the forgetting row would vary both.
 */
export function starFormsShowcaseScene(): ForgettingShowcaseScene {
  const seeds = [311n, 90_211n, 5_517n, 771_003n, 42n]
  const positions = new Float32Array(seeds.length * 3)
  const memories = seeds.map((seed, i) => {
    positions[i * 3] = (i - (seeds.length - 1) / 2) * ROW_SPACING
    return fixtureMemory({
      id: `star-form-${i}`,
      emotion: createEmotion(FORGETTING_MOOD),
      baseStrength: FORGETTING_STRENGTH,
      createdUniverseTime: SHOWCASE_UNIVERSE_TIME,
      lastRecalledUniverseTime: SHOWCASE_UNIVERSE_TIME,
      seed,
      currentText: FORGETTING_MOOD,
    })
  })
  return { memories, positions }
}

export interface MoodRingShowcaseScene {
  readonly positions: Float32Array
  readonly contributors: NebulaContributors
}

/**
 * One memory per mood on three rings, strengths spread across the range so bleed radius visibly
 * varies. The field is driven through the real contributor path, so blend, bleed and the emergent
 * tone are verifiable by eye without live domain data.
 */
export function moodRingShowcaseScene(): MoodRingShowcaseScene {
  const positions = new Float32Array(MOODS.length * 3)
  const memories = MOODS.map((mood, i) => {
    const angle = (i / MOODS.length) * Math.PI * 2
    const ring = 8 + (i % 3) * 4
    positions[i * 3] = Math.cos(angle) * ring
    positions[i * 3 + 1] = Math.sin(angle) * ring
    positions[i * 3 + 2] = ((i % 5) - 2) * 2
    return fixtureMemory({
      id: `mood-${mood}`,
      name: mood,
      emotion: createEmotion(mood),
      baseStrength: 0.35 + (i % 5) * 0.1,
      createdUniverseTime: '2026-01-01',
      currentText: mood,
    })
  })
  return { positions, contributors: buildContributors(memories, { firstNodeIndex: 0 }) }
}

/**
 * The three ambient bodies a universe is mostly made of, in one frame: neurons, the synapses
 * between them, and the latent web behind. They are reviewed together because each is defined
 * against the others — a neuron reads as a body only next to the dust that is not one yet.
 */
export interface AmbientShowcaseScene {
  /** Neuron coordinates (interleaved xyz) — also the slots the filament endpoints name. */
  readonly positions: Float32Array
  readonly neuronCount: number
  readonly filaments: FilamentBatch
  readonly latentWeb: LatentWeb
}

/** Three neurons in a triangle, wide enough that a strand's length reads before its width does. */
const AMBIENT_NEURONS: readonly (readonly [number, number, number])[] = [
  [-8, 3.5, 0],
  [0, -4.5, 1.5],
  [8, 3.5, -1.5],
]

/** Strengths chosen far apart: the specimen's question is whether width reads as strength. */
const AMBIENT_SYNAPSES: readonly {
  readonly a: number
  readonly b: number
  readonly strength: number
}[] = [
  { a: 0, b: 1, strength: 0.95 },
  { a: 1, b: 2, strength: 0.45 },
  { a: 0, b: 2, strength: 0.12 },
]

// The benches crop the reach to keep the bodies in view. A native bench
// still uses the mobile grain spacing, knot density and curve tessellation.
export function ambientShowcaseScene(detail?: LatentWebDetail): AmbientShowcaseScene {
  const positions = new Float32Array(AMBIENT_NEURONS.length * 3)
  const neuronIndexById: Record<string, number> = {}
  AMBIENT_NEURONS.forEach(([x, y, z], i) => {
    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z
    neuronIndexById[`neuron-${i}`] = i
  })
  const synapses: Synapse[] = AMBIENT_SYNAPSES.map(({ a, b, strength }) => ({
    id: `synapse-${a}-${b}`,
    neuronAId: `neuron-${a}`,
    neuronBId: `neuron-${b}`,
    strength,
    coActivationCount: 1,
    lastActivatedUniverseTime: SHOWCASE_UNIVERSE_TIME,
  }))
  return {
    positions,
    neuronCount: AMBIENT_NEURONS.length,
    filaments: projectFilaments(synapses, neuronIndexById, SHOWCASE_UNIVERSE_TIME),
    // A shallow slab behind the neurons rather than the universe's full reach: the web has to read
    // as depth behind the bodies, not as a sky of its own.
    latentWeb: generateLatentWeb({
      seed: 4_120_711,
      zMin: -14,
      zMax: -4,
      lensRadius: 26,
      // No gist sheet, and the outer reach sunk so the whole tissue stays under the bodies.
      sheetZMin: -9,
      sheetZMax: -9,
      reachCenterZ: -40,
      detail: { moteSpacing: 0.8, knotMotes: 6, strandSegments: 4, ...detail, reach: 60 },
    }),
  }
}

/**
 * The gist pair: the same memory as it is remembered and as it has been abstracted. The left column
 * is episodic only; the right has risen, so its gist bodies sit above their own original. Height is
 * the whole statement — the original is not dimmed to make room for it.
 */
export interface GistShowcaseScene {
  readonly memories: readonly EpisodicMemory[]
  /** Episodic coordinates for both columns (interleaved xyz). */
  readonly positions: Float32Array
  /** Gist body coordinates: its memory's x, y with its current stage's neocortical z. */
  readonly gistPositions: Float32Array
  readonly gistTints: Float32Array
  readonly gistSoftness: Float32Array
  readonly gistScales: Float32Array
  readonly gistCount: number
}

const GIST_COLUMN_X = 7
const GIST_MOOD = 'GRATITUDE' as const
/** How far the risen half has climbed. Mid-ladder rather than stage 1, so the specimen shows a
 *  body that has clearly travelled — the pair reads as remembered vs abstracted, not as a stack. */
const GIST_RISEN_STAGE = 2

export function gistShowcaseScene(): GistShowcaseScene {
  const memories = [
    fixtureMemory({
      id: 'gist-episodic',
      emotion: createEmotion(GIST_MOOD),
      baseStrength: 0.8,
      semanticStage: 0,
    }),
    fixtureMemory({
      id: 'gist-risen',
      emotion: createEmotion(GIST_MOOD),
      baseStrength: 0.8,
      semanticStage: GIST_RISEN_STAGE,
    }),
  ]
  const positions = new Float32Array(memories.length * 3)
  positions[0] = -GIST_COLUMN_X
  positions[3] = GIST_COLUMN_X
  const instances = gistStarInstances(memories)
  const gistPositions = new Float32Array(instances.length * 3)
  const gistTints = new Float32Array(instances.length * 3)
  const gistSoftness = new Float32Array(instances.length)
  const gistScales = new Float32Array(instances.length)
  instances.forEach((instance, i) => {
    const slot = memories.findIndex((memory) => memory.id === instance.memoryId)
    gistPositions[i * 3] = positions[slot * 3] ?? 0
    gistPositions[i * 3 + 1] = positions[slot * 3 + 1] ?? 0
    gistPositions[i * 3 + 2] = (positions[slot * 3 + 2] ?? 0) + instance.zOffset
    gistTints[i * 3] = instance.color[0]
    gistTints[i * 3 + 1] = instance.color[1]
    gistTints[i * 3 + 2] = instance.color[2]
    gistSoftness[i] = instance.softness
    gistScales[i] = instance.size
  })
  return {
    memories,
    positions,
    gistPositions,
    gistTints,
    gistSoftness,
    gistScales,
    gistCount: instances.length,
  }
}

/** How far the gist bench magnifies. A gist body is authored in the quieter half of the size range,
 *  which is right at the universe's own distance and too small to judge a LOOK by at arm's length. */
const GIST_SHAPE_MAGNIFICATION = 3.4
/** The same magnification for the episodic stars under the row, so the pair keeps its real ratio: a
 *  gist reads smaller than the memory it came from, and the bench must not flatter it. */
export const GIST_SHAPE_STAR_MAGNIFICATION = GIST_SHAPE_MAGNIFICATION
/** One memory per rung, each in its own feeling — the two things a gist body is allowed to differ by. */
const GIST_LADDER_MOODS = ['GRATITUDE', 'CALM', 'JOY', 'SAD', 'ANGER'] as const
const GIST_LADDER_SPACING = 11

/**
 * The gist bench: one risen memory per rung of the ladder, with its episodic original below it.
 *
 * Both of a gist look's questions are in this one frame. Left to right the stage deepens, so the row
 * shows whether a look still reads as the SAME body getting less defined rather than as five
 * different ones. Top to bottom is the pair, so it shows whether the gist reads as simpler than the
 * memory it summarises — which is the only reason the two body families are distinct at all.
 */
export function gistShapesShowcaseScene(): GistShowcaseScene {
  const stages = Array.from({ length: SEMANTIC_MAX_STAGE }, (_, i) => i + 1)
  const memories = stages.map((stage, i) =>
    fixtureMemory({
      id: `gist-shape-${stage}`,
      name: String(stage),
      emotion: createEmotion(GIST_LADDER_MOODS[i % GIST_LADDER_MOODS.length]),
      // Held equal across the row: size is strength's, and a row that varied it would read as a
      // ladder of importance instead of one of abstraction.
      baseStrength: 0.75,
      createdUniverseTime: SHOWCASE_UNIVERSE_TIME,
      lastRecalledUniverseTime: SHOWCASE_UNIVERSE_TIME,
      seed: BigInt(700_001 + i * 9_311),
      semanticStage: stage,
    }),
  )
  const positions = new Float32Array(memories.length * 3)
  memories.forEach((_, i) => {
    positions[i * 3] = (i - (memories.length - 1) / 2) * GIST_LADDER_SPACING
  })
  const instances = gistStarInstances(memories)
  const gistPositions = new Float32Array(instances.length * 3)
  const gistTints = new Float32Array(instances.length * 3)
  const gistSoftness = new Float32Array(instances.length)
  const gistScales = new Float32Array(instances.length)
  instances.forEach((instance, i) => {
    const slot = memories.findIndex((memory) => memory.id === instance.memoryId)
    gistPositions[i * 3] = positions[slot * 3] ?? 0
    gistPositions[i * 3 + 1] = positions[slot * 3 + 1] ?? 0
    gistPositions[i * 3 + 2] = (positions[slot * 3 + 2] ?? 0) + instance.zOffset
    gistTints[i * 3] = instance.color[0]
    gistTints[i * 3 + 1] = instance.color[1]
    gistTints[i * 3 + 2] = instance.color[2]
    gistSoftness[i] = instance.softness
    gistScales[i] = instance.size * GIST_SHAPE_MAGNIFICATION
  })
  return {
    memories,
    positions,
    gistPositions,
    gistTints,
    gistSoftness,
    gistScales,
    gistCount: instances.length,
  }
}

/**
 * The latent web the awaken specimen flares into. Small and close: the flare is a single knot handing
 * off to a neuron, and a wide web would leave the reviewer hunting for it.
 */
export function awakenShowcaseWeb(detail?: LatentWebDetail): LatentWeb {
  return generateLatentWeb({
    seed: 7_260_119,
    zMin: -3,
    zMax: 3,
    lensRadius: 14,
    sheetZMin: 12,
    sheetZMax: 16,
    detail: { moteSpacing: 0.6, knotMotes: 6, strandSegments: 4, ...detail, reach: 40 },
  })
}

/**
 * One published gist of the inner-sky bench: which memory it belongs to, the sentence the bench shows
 * on a confirmed read and the quote it shows first. Fixture copy only — there is no transport behind
 * the bench, so the text is never fetched and the price is never charged.
 */
export interface InnerSkyShowcaseGist {
  readonly episodicMemoryId: string
  readonly gistText: string
  /** The quote the wireframe shows, in Twinkle. */
  readonly twinkleCost: number
}

export interface InnerSkyShowcaseScene {
  /** A whole small universe, laid out by the real sim like any other (VIS-16): no coordinate here. */
  readonly snapshot: UniverseSnapshot
  /** Every memory's published gist, in memory order. */
  readonly gists: readonly InnerSkyShowcaseGist[]
}

const INNER_SKY_NEURONS: readonly { id: string; name: string; type: Neuron['neuronType'] }[] = [
  { id: 'inner-mum', name: '엄마', type: 'entity' },
  { id: 'inner-dad', name: '아빠', type: 'entity' },
  { id: 'inner-friend', name: '친구', type: 'entity' },
  { id: 'inner-river', name: '강변', type: 'spatial' },
  { id: 'inner-sea', name: '바다', type: 'spatial' },
  { id: 'inner-home', name: '집', type: 'spatial' },
  { id: 'inner-school', name: '학교', type: 'spatial' },
  { id: 'inner-road', name: '길', type: 'spatial' },
  { id: 'inner-morning', name: '아침', type: 'semantic' },
  { id: 'inner-music', name: '음악', type: 'semantic' },
  { id: 'inner-book', name: '책', type: 'semantic' },
  { id: 'inner-rain', name: '비', type: 'semantic' },
]

// The sixteen memories of the one-universe wireframes, with their gist sentences and quotes. Each mood
// is chosen so its existing star colour falls in the wireframe's colour group (spectrum.html):
// gold JOY/GRATITUDE, sky SAD/TIRED, pink LOVE, violet FEAR/EMPTINESS, mint CALM/RELIEF.
const INNER_SKY_MEMORIES: readonly {
  readonly name: string
  readonly mood: Mood
  readonly gist: string
  readonly cost: number
  readonly neurons: readonly string[]
}[] = [
  {
    name: '강변 산책',
    mood: 'GRATITUDE',
    gist: '엄마와 나란히 걸으면 말이 없어도 마음이 편해진다.',
    cost: 7,
    neurons: ['inner-mum', 'inner-river'],
  },
  {
    name: '새벽 기차',
    mood: 'TIRED',
    gist: '낯선 곳으로 떠날 때 나는 두려움보다 설렘을 먼저 느낀다.',
    cost: 10,
    neurons: ['inner-road', 'inner-morning'],
  },
  {
    name: '오래된 책방',
    mood: 'EMPTINESS',
    gist: '잠깐 길을 돌아간 덕분에 나만의 자리를 찾았다.',
    cost: 4,
    neurons: ['inner-book', 'inner-road'],
  },
  {
    name: '첫 연주',
    mood: 'LOVE',
    gist: '틀린 음보다 끝까지 들어 준 사람들의 얼굴이 남았다.',
    cost: 7,
    neurons: ['inner-music', 'inner-school', 'inner-friend'],
  },
  {
    name: '빗속의 정류장',
    mood: 'RELIEF',
    gist: '우산을 기울여 준 작은 배려가 하루를 바꿨다.',
    cost: 4,
    neurons: ['inner-rain', 'inner-road'],
  },
  {
    name: '친구의 편지',
    mood: 'EMPTINESS',
    gist: '오랜만에 만난 사이에도 어제 하던 말을 이어 갈 수 있다.',
    cost: 7,
    neurons: ['inner-friend', 'inner-book'],
  },
  {
    name: '늦은 저녁',
    mood: 'LOVE',
    gist: '지친 날에는 함께 차려 먹는 밥 한 끼가 큰 힘이 된다.',
    cost: 10,
    neurons: ['inner-home', 'inner-mum'],
  },
  {
    name: '마지막 수업',
    mood: 'GRATITUDE',
    gist: '내가 가르치며 더 많이 배운 시간이었다.',
    cost: 4,
    neurons: ['inner-school', 'inner-friend'],
  },
  {
    name: '여름 바다',
    mood: 'SAD',
    gist: '아무 일정도 없는 오후가 내게는 필요했다.',
    cost: 7,
    neurons: ['inner-sea', 'inner-friend'],
  },
  {
    name: '토요일 아침',
    mood: 'JOY',
    gist: '아빠와 빵을 고르는 일이 일주일 중 가장 기다려졌다.',
    cost: 4,
    neurons: ['inner-dad', 'inner-morning'],
  },
  {
    name: '등산길',
    mood: 'CALM',
    gist: '쉬어 가기로 한 순간부터 풍경이 눈에 들어왔다.',
    cost: 10,
    neurons: ['inner-road', 'inner-dad'],
  },
  {
    name: '자취 첫날',
    mood: 'FEAR',
    gist: '혼자만의 공간에 불을 켜니 비로소 실감이 났다.',
    cost: 7,
    neurons: ['inner-home'],
  },
  {
    name: '겨울 골목',
    mood: 'LOVE',
    gist: '돌아갈 집이 있다는 게 유난히 고마웠다.',
    cost: 4,
    neurons: ['inner-home', 'inner-road'],
  },
  {
    name: '햇빛 드는 창가',
    mood: 'JOY',
    gist: '무언가를 돌보는 일이 나를 다시 일으켜 주었다.',
    cost: 10,
    neurons: ['inner-home', 'inner-morning'],
  },
  {
    name: '수영장',
    mood: 'SAD',
    gist: '몸에 힘을 뺀 뒤에야 물 위에 뜰 수 있었다.',
    cost: 7,
    neurons: ['inner-sea', 'inner-school'],
  },
  {
    name: '이사 전날',
    mood: 'FEAR',
    gist: '오래 머문 곳을 떠나며 내게 소중한 것이 선명해졌다.',
    cost: 4,
    neurons: ['inner-home', 'inner-book'],
  },
]

/** Strengths cycled across the sixteen so the outside sky has its usual range of star sizes. */
const INNER_SKY_STRENGTHS = [
  0.82, 0.55, 0.68, 0.74, 0.5, 0.63, 0.78, 0.58, 0.7, 0.6, 0.52, 0.66, 0.73, 0.57, 0.62, 0.69,
]
/** Days before the showcase present each memory was written, oldest first. */
const INNER_SKY_AGES = [340, 320, 300, 280, 250, 230, 200, 180, 150, 130, 110, 90, 70, 50, 30, 12]

/**
 * The published gist's stage follows its quote — a deeper gist is the cheaper read — so the fixture is
 * consistent with itself. The inner sky reads neither: a ring never comes from the stage or the price.
 */
function innerSkyStage(cost: number): number {
  return cost >= 10 ? 1 : cost >= 7 ? 2 : 3
}

export function innerSkyShowcaseScene(): InnerSkyShowcaseScene {
  const memories: EpisodicMemory[] = INNER_SKY_MEMORIES.map((entry, i) => {
    const written = dayBefore(INNER_SKY_AGES[i] ?? 0)
    return fixtureMemory({
      id: `inner-sky-${String(i + 1).padStart(2, '0')}`,
      name: entry.name,
      emotion: createEmotion(entry.mood),
      baseStrength: INNER_SKY_STRENGTHS[i] ?? 0.6,
      createdUniverseTime: written,
      lastRecalledUniverseTime:
        i % 3 === 0 ? dayBefore(Math.floor((INNER_SKY_AGES[i] ?? 0) / 4)) : null,
      seed: BigInt(410_003 + i * 7_919),
      activations: entry.neurons.map((neuronId, n) => ({ neuronId, weight: n === 0 ? 0.8 : 0.5 })),
      currentText: entry.name,
      semanticStage: innerSkyStage(entry.cost),
    })
  })

  // A synapse joins every pair of neurons that a memory fires together, stronger the more often.
  const pairs = new Map<string, { a: string; b: string; count: number }>()
  for (const entry of INNER_SKY_MEMORIES) {
    for (let x = 0; x < entry.neurons.length; x++) {
      for (let y = x + 1; y < entry.neurons.length; y++) {
        const [a, b] = [entry.neurons[x]!, entry.neurons[y]!].sort()
        const key = `${a}|${b}`
        const pair = pairs.get(key) ?? { a: a!, b: b!, count: 0 }
        pair.count++
        pairs.set(key, pair)
      }
    }
  }
  const synapses: Synapse[] = [...pairs.values()].map(({ a, b, count }) => ({
    id: `inner-synapse-${a}-${b}`,
    neuronAId: a,
    neuronBId: b,
    strength: Math.min(0.35 + count * 0.2, 0.9),
    coActivationCount: count,
    lastActivatedUniverseTime: SHOWCASE_UNIVERSE_TIME,
  }))
  const degree = new Map<string, number>()
  for (const synapse of synapses) {
    degree.set(synapse.neuronAId, (degree.get(synapse.neuronAId) ?? 0) + 1)
    degree.set(synapse.neuronBId, (degree.get(synapse.neuronBId) ?? 0) + 1)
  }
  const neurons: Neuron[] = INNER_SKY_NEURONS.map((neuron) => ({
    id: neuron.id,
    name: neuron.name,
    neuronType: neuron.type,
    connectivity: degree.get(neuron.id) ?? 0,
  }))

  return {
    snapshot: { memories, neurons, synapses, universeTime: SHOWCASE_UNIVERSE_TIME },
    gists: INNER_SKY_MEMORIES.map((entry, i) => ({
      episodicMemoryId: memories[i]!.id,
      gistText: entry.gist,
      twinkleCost: entry.cost,
    })),
  }
}
