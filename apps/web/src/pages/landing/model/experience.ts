import { VALUES } from '@cosimosi/config'
import {
  arousalToInitialStrength,
  createEmotion,
  type EmotionSlice,
  type Mood,
} from '@cosimosi/emotion'
import { decayStageText, reshape } from '@cosimosi/memory-logic'
import { currentDecaySpans, currentDecayText, type DecayTextSpan } from '@cosimosi/universe'
import { universeEmotionSlices } from '@cosimosi/universe/scene'

import type { EpisodicMemory } from '@cosimosi/memory'

import { EXPERIENCE_SCENE_COUNTS } from '../config/experience-content.ts'

/**
 * The `/about` experience's four acts, in the visitor's order (MKT-17). The `satisfies` clause
 * restates the tuple, so dropping, reordering, duplicating or adding an act is a `tsc` failure; the
 * exhaustive `Record<ExperienceActId, …>` in `ui/` is the act's only render path (MKT-1).
 */
export const EXPERIENCE_ACTS = [
  'choose',
  'born',
  'linked',
  'recalled',
] as const satisfies readonly ['choose', 'born', 'linked', 'recalled']

export type ExperienceActId = (typeof EXPERIENCE_ACTS)[number]

/**
 * Where the visitor stands: the act, the authored day they picked and the new memory they touched
 * (MKT-18). Every field is set by one deliberate action, never by time, scroll or input repeat.
 */
export interface ExperienceState {
  readonly act: ExperienceActId
  /** Index into the content's days; `null` until a day is picked. */
  readonly day: number | null
  /** Index into the picked day's scenes; `null` until one is touched. */
  readonly scene: number | null
}

export const INITIAL_EXPERIENCE_STATE: ExperienceState = { act: 'choose', day: null, scene: null }

const isIndexBelow = (value: number, count: number) =>
  Number.isInteger(value) && value >= 0 && value < count

/** `choose` → `born`: the visitor picks one of the authored days. Any other call holds the state. */
export function pickDay(state: ExperienceState, day: number): ExperienceState {
  if (state.act !== 'choose' || !isIndexBelow(day, EXPERIENCE_SCENE_COUNTS.length)) return state
  return { act: 'born', day, scene: null }
}

/** `born` → `linked`: the visitor touches one of the picked day's new memories. */
export function touchScene(state: ExperienceState, scene: number): ExperienceState {
  if (state.act !== 'born' || state.day === null) return state
  if (!isIndexBelow(scene, EXPERIENCE_SCENE_COUNTS[state.day] ?? 0)) return state
  return { act: 'linked', day: state.day, scene }
}

/** `linked` → `recalled`: the visitor recalls the earlier memory the touched one links to. */
export function recallLinked(state: ExperienceState): ExperienceState {
  if (state.act !== 'linked') return state
  return { act: 'recalled', day: state.day, scene: state.scene }
}

/**
 * Step back one act, the exact inverse of the forward transition that reached it: going back never
 * shows a state going forward would not. At `choose` it holds.
 */
export function backExperience(state: ExperienceState): ExperienceState {
  switch (state.act) {
    case 'choose':
      return state
    case 'born':
      return INITIAL_EXPERIENCE_STATE
    case 'linked':
      return { act: 'born', day: state.day, scene: null }
    case 'recalled':
      return { act: 'linked', day: state.day, scene: state.scene }
  }
}

export function restartExperience(): ExperienceState {
  return INITIAL_EXPERIENCE_STATE
}

/** A locale-free neuron identity: the link is the intersection of these keys (LINK-2). */
export type NeuronKey = string

/** One scene of an authored day, as the split would have found it. */
export interface ExperienceScene {
  readonly name: string
  readonly mood: Mood
  readonly text: string
  readonly neurons: readonly NeuronKey[]
  /** Universe-days after the experience's today; 0 is the picked day itself. */
  readonly dayOffset: number
}

/** A dim memory already in the sky, written on a past day and eroded by the time the visit opens. */
export interface EarlierMemory {
  readonly name: string
  readonly mood: Mood
  readonly text: string
  readonly neurons: readonly NeuronKey[]
  /** Universe-days after `WALKTHROUGH_EPOCH`. */
  readonly dayOffset: number
  /** The reading it comes back as once recalled: recall reconstructs, it does not replay. */
  readonly reconsolidatedText: string
}

export interface ExperienceDay {
  /** The day's short title on its choice. */
  readonly label: string
  /** The whole day as written. */
  readonly diaryText: string
  readonly scenes: readonly ExperienceScene[]
}

/** The whole authored experience, locale-resolved. Content only: no coordinate anywhere (INV-5). */
export interface ExperienceContent {
  readonly days: readonly ExperienceDay[]
  readonly earlier: readonly EarlierMemory[]
  readonly neuronLabels: Readonly<Record<NeuronKey, string>>
}

/** The fixture clock's birth date. Any date works; one is honest. */
export const WALKTHROUGH_EPOCH = '2026-01-01'

/**
 * How long the earlier memories have gone unvisited when the visit opens. Tuned against
 * `forgetting.*` in `spec/values.yaml` (the `landing:` group carries the reasoning).
 */
export const WALKTHROUGH_FADE_SPAN_DAYS = VALUES.landing.walkthroughFadeSpanDays

/** How many recalls the returned-to memory carries once recalled: what tilts the sky (MOOD-5). */
export const WALKTHROUGH_MIRROR_RECALLS = VALUES.landing.walkthroughMirrorRecalls

const WALKTHROUGH_EPOCH_MS = Date.parse(`${WALKTHROUGH_EPOCH}T00:00:00Z`)
const DAY_MS = 86_400_000

/** Day n of the fixture clock as the ISO universe time the domain functions read (TIME-5). */
export function experienceUniverseTime(day: number): string {
  return new Date(WALKTHROUGH_EPOCH_MS + Math.max(0, Math.round(day)) * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

// Same modulus as the channel projection's seed normalization, so the whole [0,1) form range is
// reachable from ordinary sentences, and the same words always yield the same form.
export function seedFromText(text: string): bigint {
  let hash = 0n
  for (const character of text) {
    hash = (hash * 31n + BigInt(character.codePointAt(0) ?? 0)) % 1_000_003n
  }
  return hash
}

/**
 * Every word-loss slot of a text, precomputed with the production `decayStageText`, one per
 * `forgetting.stage_word_removal_ratios` entry: the same texts the advance hook persists (FORGET-9).
 */
export function precomputeDecayStages(text: string, seed: bigint): readonly string[] {
  return VALUES.forgetting.stageWordRemovalRatios.map((_, index) =>
    decayStageText(text, index + 1, seed),
  )
}

/** What an authored memory needs to become a domain value: its words, its feeling, its name. */
export interface AuthoredMemory {
  readonly name: string
  readonly mood: Mood
  readonly text: string
}

/**
 * An authored memory as the domain sees one, built by the shipped rules: base strength from the
 * mood's arousal, the form seed from the words, and the decay slots precomputed (MKT-19).
 */
export function experienceMemory(
  source: AuthoredMemory,
  id: string,
  createdDay: number,
): EpisodicMemory {
  const emotion = createEmotion(source.mood)
  const seed = seedFromText(source.text)
  return {
    id,
    diaryId: `${id}-diary`,
    name: source.name,
    emotion,
    baseStrength: arousalToInitialStrength(emotion.arousal),
    recallCount: 0,
    createdUniverseTime: experienceUniverseTime(createdDay),
    lastRecalledUniverseTime: null,
    seed,
    activations: [],
    decayStages: precomputeDecayStages(source.text, seed),
    forgettingOffsetDays: 0,
    currentText: source.text,
    semanticStage: 0,
  }
}

/**
 * A recall with reconsolidation: the anchors reset at `universeTime`, the reading is swapped for
 * the authored reconsolidated text, the seed is `reshape`d towards the form the new words grow, and
 * the decay slots are recomputed over the new text and seed.
 */
export function recallMemory(
  memory: EpisodicMemory,
  reconsolidatedText: string,
  recallCount: number,
  universeTime: string,
): EpisodicMemory {
  const seed = BigInt(reshape(Number(memory.seed ?? 0n), Number(seedFromText(reconsolidatedText))))
  return {
    ...memory,
    recallCount,
    lastRecalledUniverseTime: universeTime,
    currentText: reconsolidatedText,
    seed,
    decayStages: precomputeDecayStages(reconsolidatedText, seed),
  }
}

/** The earlier memories' ids, then the picked day's: one id scheme for every consumer. */
export const earlierMemoryId = (index: number) => `landing-experience-earlier-${index}`
export const sceneMemoryId = (day: number, scene: number) =>
  `landing-experience-day-${day}-scene-${scene}`

/** The neurons two authored memories share: the link itself, never authored as a pair (LINK-2). */
export function sharedNeurons(
  a: readonly NeuronKey[],
  b: readonly NeuronKey[],
): readonly NeuronKey[] {
  const other = new Set(b)
  return a.filter((key) => other.has(key))
}

/** The universe-day the visit stands on: the newest earlier memory plus the fade span. */
export function experienceToday(content: ExperienceContent): number {
  return (
    Math.max(0, ...content.earlier.map((memory) => memory.dayOffset)) + WALKTHROUGH_FADE_SPAN_DAYS
  )
}

/**
 * Everything an act shows, derived from (content, state) through production functions only, so
 * the same act of the same day always shows the same sky.
 */
export interface ExperienceFacts {
  /** The earlier memories first (index = earlier index), then the picked day's scenes in order. */
  readonly memories: readonly EpisodicMemory[]
  /** Index into `memories` of the touched memory; `null` before `linked`. */
  readonly touched: number | null
  /** The earlier memory the touched one shares a neuron with, and that neuron. */
  readonly linked: {
    readonly earlierIndex: number
    readonly neuron: { readonly key: NeuronKey; readonly label: string }
  } | null
  /** Each earlier memory's reading as it stands now, through `currentDecayText`. */
  readonly earlierTexts: readonly string[]
  /** The same readings cut into legible and lost runs. */
  readonly earlierSpans: readonly (readonly DecayTextSpan[])[]
  /** The fixture clock the memories are read at. */
  readonly universeTime: string
  /** The strength-weighted sky slices (`universeEmotionSlices`), the mirror's own mechanism. */
  readonly skyStops: readonly EmotionSlice[]
  /** Which of `skyStops` the camera faces: the heaviest, then the recalled memory's feeling. */
  readonly skyFacing: number | undefined
}

function findLink(content: ExperienceContent, scene: ExperienceScene): ExperienceFacts['linked'] {
  for (const [earlierIndex, earlier] of content.earlier.entries()) {
    const [key] = sharedNeurons(scene.neurons, earlier.neurons)
    if (key !== undefined) {
      return { earlierIndex, neuron: { key, label: content.neuronLabels[key] ?? key } }
    }
  }
  return null
}

export function experienceFacts(
  content: ExperienceContent,
  state: ExperienceState,
): ExperienceFacts {
  const today = experienceToday(content)
  const universeTime = experienceUniverseTime(today)

  const memories: EpisodicMemory[] = content.earlier.map((earlier, index) =>
    experienceMemory(earlier, earlierMemoryId(index), earlier.dayOffset),
  )

  const day = state.day === null ? undefined : content.days[state.day]
  if (state.act !== 'choose' && day !== undefined && state.day !== null) {
    const dayIndex = state.day
    day.scenes.forEach((scene, index) => {
      memories.push(
        experienceMemory(scene, sceneMemoryId(dayIndex, index), today + scene.dayOffset),
      )
    })
  }

  const touchedScene = state.scene === null ? undefined : day?.scenes[state.scene]
  const showsLink = state.act === 'linked' || state.act === 'recalled'
  const linked = showsLink && touchedScene !== undefined ? findLink(content, touchedScene) : null
  const touched =
    showsLink && touchedScene !== undefined && state.scene !== null
      ? content.earlier.length + state.scene
      : null

  if (state.act === 'recalled' && linked !== null) {
    const earlier = content.earlier[linked.earlierIndex]
    memories[linked.earlierIndex] = recallMemory(
      memories[linked.earlierIndex],
      earlier.reconsolidatedText,
      WALKTHROUGH_MIRROR_RECALLS,
      universeTime,
    )
  }

  const earlierMemories = memories.slice(0, content.earlier.length)
  const skyStops = universeEmotionSlices(memories)

  let skyFacing: number | undefined = skyStops.length > 0 ? 0 : undefined
  if (state.act === 'recalled' && linked !== null) {
    const mood = content.earlier[linked.earlierIndex].mood
    const index = skyStops.findIndex((slice) => slice.mood === mood)
    skyFacing = index >= 0 ? index : skyFacing
  }

  return {
    memories,
    touched,
    linked,
    earlierTexts: earlierMemories.map((memory) => currentDecayText(memory, universeTime)),
    earlierSpans: earlierMemories.map((memory) => currentDecaySpans(memory, universeTime)),
    universeTime,
    skyStops,
    skyFacing,
  }
}
