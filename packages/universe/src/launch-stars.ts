import {
  createMemoryClient,
  type ApiTransport,
  type LaunchStarsResponse,
} from '@cosimosi/api-client'
import { MOODS, arousalToInitialStrength, createEmotion, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

import { useEpisodicMemoryStore } from './episodic-memory-store.ts'

// The confirmed split as plain values (the editable surface: name / mood / source text / neuron
// membership).
export interface ConfirmedMemoryInput {
  readonly name: string
  readonly mood: string
  readonly sourceText: string
  readonly neurons: readonly { readonly name: string; readonly type: string }[]
}

export interface LaunchStarsInput {
  readonly body: string
  readonly diaryDate: string
  /** The user-confirmed split ([W2][W4]). */
  readonly memories: readonly ConfirmedMemoryInput[]
}

// features/launch-stars api: LaunchStars persists the diary + memories atomically and returns ids
// only (§2.7 unary). Embeddings / neurons / synapses / the emergent position fill on the next
// GetUniverse read (§2.8) — this call never carries them. Fresh request objects are shaped here so
// the proto DTO boundary owns the wire shape.
export async function requestLaunchStars(
  transport: ApiTransport,
  input: LaunchStarsInput,
): Promise<LaunchStarsResponse> {
  return createMemoryClient(transport).launchStars({
    body: input.body,
    diaryDate: input.diaryDate,
    memories: input.memories.map((memory) => ({
      name: memory.name,
      mood: memory.mood,
      sourceText: memory.sourceText,
      neurons: memory.neurons.map((neuron) => ({ name: neuron.name, type: neuron.type })),
    })),
  })
}

// A past-dated diary (before the universe's present) saves the diary but adds no memory ([T1][I10]).
// A null universe time is an empty universe — the first launch sets the clock, so nothing is past yet.
export function isPastDated(diaryDate: string, universeTime: string | null): boolean {
  return universeTime !== null && diaryDate < universeTime
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000

function isoDayNumber(value: string): number | null {
  if (!ISO_DATE.test(value)) return null
  const ms = Date.parse(`${value}T00:00:00Z`)
  return Number.isNaN(ms) ? null : Math.round(ms / DAY_MS)
}

// A diary dated more than one day after the universe clock moves the clock past unwritten dates
// ([W13]); those days can no longer become stars. Only a prediction for the inline notice: the
// server stays authoritative ([T1]). A null clock (empty universe) or an unparsable date is false.
export function skipsUnwrittenDates(diaryDate: string, universeTime: string | null): boolean {
  if (universeTime === null) return false
  const diary = isoDayNumber(diaryDate)
  const clock = isoDayNumber(universeTime)
  return diary !== null && clock !== null && diary - clock > 1
}

// Optimistic insert (§2.8): append the confirmed memories with the server's returned ids so the
// body renders immediately — at the universe origin until the emergent position, deduped neurons,
// synapses, and embeddings fill on the next GetUniverse read. Only the memory itself is inserted;
// no neuron ids or synapses (server-decided). A failed launch never reaches here (the flow machine
// returns to reviewing before any insert), so nothing lingers to roll back. One memory per returned
// id — a past-dated diary returns no ids, so no body appears ([T1][I10]).
export function insertLaunchedMemories(
  memories: readonly ConfirmedMemoryInput[],
  memoryIds: readonly string[],
  diaryDate: string,
  diaryId: string,
): void {
  const inserted: EpisodicMemory[] = []
  memoryIds.forEach((id, index) => {
    const memory = memories[index]
    if (memory) inserted.push(optimisticMemory(memory, id, diaryDate, diaryId))
  })
  if (inserted.length === 0) return
  const store = useEpisodicMemoryStore.getState()
  const existing = store.ids
    .map((id) => store.byId[id])
    .filter((memory): memory is EpisodicMemory => Boolean(memory))
  store.setAll([...existing, ...inserted])
  store.markPending(inserted.map((memory) => memory.id))
}

function optimisticMemory(
  memory: ConfirmedMemoryInput,
  id: string,
  diaryDate: string,
  diaryId: string,
): EpisodicMemory {
  const emotion = createEmotion(asMood(memory.mood))
  return {
    id,
    diaryId,
    name: memory.name,
    emotion,
    // A plausible size until the server's real base strength arrives on the next read.
    baseStrength: arousalToInitialStrength(emotion.arousal),
    recallCount: 0,
    createdUniverseTime: diaryDate,
    lastRecalledUniverseTime: null,
    seed: null,
    activations: [],
    // A freshly launched star is vivid: no decay-stage text yet, no neighbor offset. The current
    // text starts as the confirmed passage — the same value the server writes — so the star opens
    // with its own scene instead of blank until the next GetUniverse read.
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: memory.sourceText,
    // A just-launched memory has risen no gist stage yet ([C6a] — the timer starts now).
    semanticStage: 0,
  }
}

function asMood(mood: string): Mood {
  return (MOODS as readonly string[]).includes(mood) ? (mood as Mood) : 'NEUTRAL'
}
