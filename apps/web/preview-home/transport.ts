import { createRouterTransport } from '@connectrpc/connect'
import {
  AccountService,
  MemoryService,
  StoreService,
  TwinkleService,
  AchievementService,
} from '@cosimosi/api-client'
import { createEmotion } from '@cosimosi/emotion'
import { examples } from './examples.ts'

const today = '2026-12-20'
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
const memories = examples.map(({ title, cues, mood, text }, index) => {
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
    return { neuronId: n.id, weight: i === 2 ? 1 : 0.35 }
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
    emotion: createEmotion(mood),
    seed: BigInt(4321 + 7919 * index),
    baseStrength: 0.33 + 0.11 * (index % 6),
    recallCount: 2,
    createdUniverseTime: date,
    lastRecalledUniverseTime: today,
    activations,
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: text,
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
  })
  service(TwinkleService, {
    getBalance: () => ({ small: 25n, general: 100n, total: 125n }),
  })
})
