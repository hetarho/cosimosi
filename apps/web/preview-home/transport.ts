import { createRouterTransport } from '@connectrpc/connect'
import {
  AccountService,
  MemoryService,
  StoreService,
  TwinkleService,
  AchievementService,
} from '@cosimosi/api-client'
import { createEmotion, type Mood } from '@cosimosi/emotion'
import { flightMemories } from './examples.ts'

// Use the same 384 fictional memories in both products. Only facts cross the RPC boundary.
// Position, appearance, clock, camera, quote confirmation and all UI are owned by the app.
const today = '2026-12-19'
const moods: Mood[] = ['JOY', 'SAD', 'LOVE', 'FEAR', 'CALM']
const neurons = new Map<
  string,
  { id: string; name: string; neuronType: string; connectivity: number }
>()
const links = new Map<
  string,
  {
    id: string
    neuronAId: string
    neuronBId: string
    strength: number
    coActivationCount: number
    lastActivatedUniverseTime: string
  }
>()
const memories = flightMemories.map(({ title, cues, hue }, index) => {
  const names = [...new Set(cues)]
  const activations = names.map((name, i) => {
    const n = neurons.get(name) ?? {
      id: 'n-' + neurons.size,
      name,
      neuronType: i === 2 ? 'spatial' : 'semantic',
      connectivity: 0,
    }
    n.connectivity++
    neurons.set(name, n)
    return { neuronId: n.id, weight: i === 2 ? 0.65 : 0.85 }
  })
  const ids = activations.map((a) => a.neuronId).sort()
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const id = ids[i] + '_' + ids[j]
      const edge = links.get(id) ?? {
        id,
        neuronAId: ids[i],
        neuronBId: ids[j],
        strength: 0.5,
        coActivationCount: 0,
        lastActivatedUniverseTime: today,
      }
      edge.coActivationCount++
      edge.strength = Math.min(0.95, 0.45 + edge.coActivationCount * 0.08)
      links.set(id, edge)
    }
  const date = new Date(Date.UTC(2026, 11, 18 - (index % 26))).toISOString().slice(0, 10)
  return {
    id: 'm-' + index,
    diaryId: 'd-' + index,
    name: title,
    emotion: createEmotion(moods[hue]),
    seed: BigInt(4321 + 7919 * index),
    baseStrength: 0.72 + 0.04 * (index % 6),
    recallCount: 2,
    createdUniverseTime: date,
    lastRecalledUniverseTime: today,
    activations,
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: title + ' · ' + names.join(' / '),
    semanticStage: 1 + (index % 3),
  }
})
const universe = {
  memories,
  neurons: [...neurons.values()],
  synapses: [...links.values()],
  universeTime: today,
  universeRevision: 1n,
}
const examples = new Map(memories.map((m, i) => [m.id, flightMemories[i]]))
const diaries = memories.map((m) => ({
  id: m.diaryId,
  body: m.currentText,
  diaryDate: m.createdUniverseTime,
  createdUniverseTime: m.createdUniverseTime,
  memories: [{ episodicMemoryId: m.id, name: m.name, mood: m.emotion.mood }],
}))
export const transport = createRouterTransport(({ service }) => {
  service(AccountService, {
    getProfile: () => ({
      profile: {
        nickname: '우주 여행자',
        timezone: 'Asia/Seoul',
        locale: 'ko',
        email: 'preview@example.test',
        createdAt: '2026-08-01T00:00:00Z',
      },
    }),
    getMoodColors: () => ({ colors: [] }),
  })
  service(StoreService, { getSelection: () => ({ selections: [] }), getCatalog: () => ({}) })
  service(AchievementService, { listAchievements: () => ({}) })
  service(MemoryService, {
    getUniverse: () => universe,
    getUniverseRevision: () => ({ universeRevision: 1n }),
    getProvenance: () => ({}),
    getDiaries: () => ({ diaries }),
    getDiaryCalendar: () => ({}),
    syncStatus: () => ({ today, needsSync: false }),
    viewSemantic: ({ episodicMemoryId }) => {
      const sample = examples.get(episodicMemoryId)
      const memory = memories.find((m) => m.id === episodicMemoryId)
      if (!sample || !memory) throw new Error('Unknown sample')
      return { text: sample.gist, reachedStage: memory.semanticStage }
    },
  })
  service(TwinkleService, {
    getBalance: () => ({ small: 25n, general: 100n, total: 125n }),
    quoteSpend: ({ episodicMemoryId }) => ({
      covered: true,
      cost: BigInt(examples.get(episodicMemoryId)?.price ?? 0),
      shortfall: 0n,
    }),
  })
})
