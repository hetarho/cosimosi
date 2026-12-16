import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'
import { arousalToInitialStrength, createEmotion, MOODS } from '@cosimosi/emotion'
import { decayStageText, reshape } from '@cosimosi/memory-logic'
import { currentDecaySpans, currentDecayText, memoryReadings } from '@cosimosi/universe'
import { universeEmotionSlices } from '@cosimosi/universe/scene'

import type { Locale } from '../../../shared/i18n/index.ts'

import { EXPERIENCE_SCENE_COUNTS, experienceContent } from '../config/experience-content.ts'
import {
  EXPERIENCE_ACTS,
  INITIAL_EXPERIENCE_STATE,
  WALKTHROUGH_EPOCH,
  WALKTHROUGH_FADE_SPAN_DAYS,
  WALKTHROUGH_MIRROR_RECALLS,
  backExperience,
  experienceFacts,
  experienceToday,
  experienceUniverseTime,
  pickDay,
  recallLinked,
  restartExperience,
  seedFromText,
  sharedNeurons,
  touchScene,
  type ExperienceContent,
  type ExperienceState,
} from './experience.ts'

const LOCALES: readonly Locale[] = ['ko', 'en']
const content = experienceContent('ko')

// Every state a forward walk can reach, paired with the transition that reached it.
function forwardStates(): { from: ExperienceState; to: ExperienceState }[] {
  const steps: { from: ExperienceState; to: ExperienceState }[] = []
  EXPERIENCE_SCENE_COUNTS.forEach((count, day) => {
    const born = pickDay(INITIAL_EXPERIENCE_STATE, day)
    steps.push({ from: INITIAL_EXPERIENCE_STATE, to: born })
    for (let sceneIndex = 0; sceneIndex < count; sceneIndex++) {
      const linked = touchScene(born, sceneIndex)
      steps.push({ from: born, to: linked })
      steps.push({ from: linked, to: recallLinked(linked) })
    }
  })
  return steps
}

const RETIRED_IDS = [
  'hero',
  'walkthrough',
  'theory',
  'blog',
  'closing-cta',
  'playground',
  'feature-tour',
  'mirror',
  'demo-cta-top',
  'split',
  'launch',
  'color',
  'fade',
  'recall',
]

describe('the experience acts', () => {
  it('are the four acts in order, and no retired section or step id returns as one', () => {
    expect(EXPERIENCE_ACTS).toEqual(['choose', 'born', 'linked', 'recalled'])
    for (const retired of RETIRED_IDS) {
      expect(EXPERIENCE_ACTS as readonly string[]).not.toContain(retired)
    }
  })
})

describe('the experience transitions', () => {
  it('open at choose with nothing picked', () => {
    expect(INITIAL_EXPERIENCE_STATE).toEqual({ act: 'choose', day: null, scene: null })
    expect(restartExperience()).toEqual(INITIAL_EXPERIENCE_STATE)
  })

  it('move only on their own act and their own arguments; every other call keeps the state object', () => {
    const born = pickDay(INITIAL_EXPERIENCE_STATE, 0)
    const linked = touchScene(born, 0)
    const recalled = recallLinked(linked)
    expect(born).toEqual({ act: 'born', day: 0, scene: null })
    expect(linked).toEqual({ act: 'linked', day: 0, scene: 0 })
    expect(recalled).toEqual({ act: 'recalled', day: 0, scene: 0 })

    for (const state of [born, linked, recalled]) expect(pickDay(state, 1)).toBe(state)
    for (const state of [INITIAL_EXPERIENCE_STATE, linked, recalled]) {
      expect(touchScene(state, 0)).toBe(state)
    }
    for (const state of [INITIAL_EXPERIENCE_STATE, born, recalled]) {
      expect(recallLinked(state)).toBe(state)
    }

    // Only an authored day, and only a scene of the picked day.
    for (const day of [-1, 0.5, EXPERIENCE_SCENE_COUNTS.length, Number.NaN]) {
      expect(pickDay(INITIAL_EXPERIENCE_STATE, day)).toBe(INITIAL_EXPERIENCE_STATE)
    }
    EXPERIENCE_SCENE_COUNTS.forEach((count, day) => {
      const picked = pickDay(INITIAL_EXPERIENCE_STATE, day)
      for (const index of [-1, 0.5, count, count + 1])
        expect(touchScene(picked, index)).toBe(picked)
    })
  })

  it('step back as the exact inverse of every forward transition, for every day and scene', () => {
    for (const { from, to } of forwardStates()) {
      expect(to).not.toEqual(from)
      expect(backExperience(to)).toEqual(from)
    }
    expect(backExperience(INITIAL_EXPERIENCE_STATE)).toBe(INITIAL_EXPERIENCE_STATE)
  })

  it('are pure: the same call gives the same state, whatever the clock says', () => {
    const born = pickDay(INITIAL_EXPERIENCE_STATE, 2)
    expect(touchScene(born, 1)).toEqual(touchScene(born, 1))
    expect(pickDay.length).toBe(2)
    expect(touchScene.length).toBe(2)
    expect(recallLinked.length).toBe(1)
    expect(backExperience.length).toBe(1)
    expect(restartExperience.length).toBe(0)
  })
})

function earlierWithShared(content: ExperienceContent, neurons: readonly string[]) {
  return content.earlier
    .map((earlier, index) => ({ index, shared: sharedNeurons(neurons, earlier.neurons) }))
    .filter((entry) => entry.shared.length > 0)
}

describe('the authored content', () => {
  it.each(LOCALES)(
    'holds three days of two or three scenes, each linking to one earlier memory (%s)',
    (locale) => {
      const authored = experienceContent(locale)
      expect(authored.days).toHaveLength(3)
      expect(authored.earlier.length).toBeGreaterThanOrEqual(3)
      expect(authored.earlier.length).toBeLessThanOrEqual(5)
      expect(authored.days.map((day) => day.scenes.length)).toEqual([...EXPERIENCE_SCENE_COUNTS])

      for (const day of authored.days) {
        expect(day.label.trim()).not.toBe('')
        expect(day.diaryText.trim()).not.toBe('')
        expect(day.scenes.length).toBeGreaterThanOrEqual(2)
        expect(day.scenes.length).toBeLessThanOrEqual(3)
        for (const scene of day.scenes) {
          expect(scene.name.trim()).not.toBe('')
          expect(scene.text.trim()).not.toBe('')
          // The scene is a passage of the day as written.
          expect(day.diaryText).toContain(scene.text)
          expect(MOODS).toContain(scene.mood)
          const links = earlierWithShared(authored, scene.neurons)
          expect(links).toHaveLength(1)
          expect(links[0].shared).toHaveLength(1)
        }
      }

      for (const earlier of authored.earlier) {
        expect(MOODS).toContain(earlier.mood)
        expect(earlier.reconsolidatedText.trim()).not.toBe('')
        expect(earlier.reconsolidatedText).not.toBe(earlier.text)
      }

      const keys = [
        ...authored.earlier.flatMap((earlier) => earlier.neurons),
        ...authored.days.flatMap((day) => day.scenes.flatMap((scene) => scene.neurons)),
      ]
      for (const key of keys) expect(authored.neuronLabels[key]?.trim()).toBeTruthy()
    },
  )

  it('has the same structure in both locales: keys, moods, day offsets and links', () => {
    const structure = (authored: ExperienceContent) => ({
      days: authored.days.map((day) =>
        day.scenes.map(({ mood, neurons, dayOffset }) => ({ mood, neurons, dayOffset })),
      ),
      earlier: authored.earlier.map(({ mood, neurons, dayOffset }) => ({
        mood,
        neurons,
        dayOffset,
      })),
      labelKeys: Object.keys(authored.neuronLabels).sort(),
    })
    const [first, ...rest] = LOCALES.map((locale) => experienceContent(locale))
    for (const other of rest) expect(structure(other)).toEqual(structure(first))
  })

  it('carries no coordinate', () => {
    const json = JSON.stringify(LOCALES.map((locale) => experienceContent(locale)))
    expect(json).not.toMatch(/"(x|y|z|position|coordinate)s?"/)
  })
})

describe('the experience facts', () => {
  const today = experienceToday(content)
  const universeTime = experienceUniverseTime(today)

  it('read the clock as fixture data: the epoch plus day offsets', () => {
    expect(experienceUniverseTime(0)).toBe(WALKTHROUGH_EPOCH)
    expect(today).toBe(
      Math.max(...content.earlier.map((earlier) => earlier.dayOffset)) + WALKTHROUGH_FADE_SPAN_DAYS,
    )
  })

  it('show the earlier memories dim at the fade stage in every act, through the forgetting functions', () => {
    const states = [INITIAL_EXPERIENCE_STATE, ...forwardStates().map(({ to }) => to)]
    for (const state of states) {
      const facts = experienceFacts(content, state)
      expect(facts.universeTime).toBe(universeTime)
      content.earlier.forEach((earlier, index) => {
        const memory = facts.memories[index]
        const isRecalled = state.act === 'recalled' && facts.linked?.earlierIndex === index
        expect(memory.name).toBe(earlier.name)
        expect(memory.createdUniverseTime).toBe(experienceUniverseTime(earlier.dayOffset))
        expect(memory.baseStrength).toBe(
          arousalToInitialStrength(createEmotion(earlier.mood).arousal),
        )
        expect(facts.earlierTexts[index]).toBe(currentDecayText(memory, universeTime))
        expect(facts.earlierSpans[index]).toEqual(currentDecaySpans(memory, universeTime))
        if (isRecalled) return
        expect(memory.seed).toBe(seedFromText(earlier.text))
        expect(memory.decayStages).toEqual(
          VALUES.forgetting.stageWordRemovalRatios.map((_, slot) =>
            decayStageText(earlier.text, slot + 1, seedFromText(earlier.text)),
          ),
        )
        const readings = memoryReadings(memory, universeTime)
        expect(readings.stage).toBeGreaterThanOrEqual(1)
        expect(readings.brightness).toBeLessThan(1)
        expect(facts.earlierTexts[index]).toBe(memory.decayStages[readings.stage - 1])
        expect(facts.earlierTexts[index]).not.toBe(earlier.text)
        expect(facts.earlierSpans[index].some((span) => span.lost)).toBe(true)
      })
    }
  })

  it('show only the earlier memories while choosing', () => {
    const facts = experienceFacts(content, INITIAL_EXPERIENCE_STATE)
    expect(facts.memories).toHaveLength(content.earlier.length)
    expect(facts.touched).toBeNull()
    expect(facts.linked).toBeNull()
    expect(facts.skyStops).toEqual(universeEmotionSlices(facts.memories))
    expect(facts.skyFacing).toBe(0)
  })

  it('raise the picked day as new memories built by the shipped rules from born on', () => {
    content.days.forEach((day, dayIndex) => {
      const facts = experienceFacts(content, pickDay(INITIAL_EXPERIENCE_STATE, dayIndex))
      const born = facts.memories.slice(content.earlier.length)
      expect(born).toHaveLength(day.scenes.length)
      day.scenes.forEach((scene, index) => {
        const memory = born[index]
        expect(memory.name).toBe(scene.name)
        expect(memory.emotion.mood).toBe(scene.mood)
        expect(memory.baseStrength).toBe(
          arousalToInitialStrength(createEmotion(scene.mood).arousal),
        )
        expect(memory.seed).toBe(seedFromText(scene.text))
        expect(memory.createdUniverseTime).toBe(experienceUniverseTime(today + scene.dayOffset))
        expect(memoryReadings(memory, universeTime).stage).toBe(0)
      })
      expect(facts.touched).toBeNull()
      expect(facts.linked).toBeNull()
    })
  })

  it('name the touched memory, the linked earlier memory and the shared neuron at linked', () => {
    content.days.forEach((day, dayIndex) => {
      day.scenes.forEach((scene, sceneIndex) => {
        const state = touchScene(pickDay(INITIAL_EXPERIENCE_STATE, dayIndex), sceneIndex)
        const facts = experienceFacts(content, state)
        expect(facts.touched).toBe(content.earlier.length + sceneIndex)
        expect(facts.memories[facts.touched ?? -1].name).toBe(scene.name)
        const [link] = earlierWithShared(content, scene.neurons)
        expect(facts.linked).toEqual({
          earlierIndex: link.index,
          neuron: { key: link.shared[0], label: content.neuronLabels[link.shared[0]] },
        })
      })
    })
  })

  it('return the linked memory bright and changed at recalled, and widen its feeling in the sky', () => {
    content.days.forEach((day, dayIndex) => {
      day.scenes.forEach((_, sceneIndex) => {
        const linkedState = touchScene(pickDay(INITIAL_EXPERIENCE_STATE, dayIndex), sceneIndex)
        const before = experienceFacts(content, linkedState)
        const after = experienceFacts(content, recallLinked(linkedState))
        const earlierIndex = before.linked?.earlierIndex ?? -1
        const earlier = content.earlier[earlierIndex]
        const memory = after.memories[earlierIndex]

        expect(after.linked).toEqual(before.linked)
        expect(memory.recallCount).toBe(WALKTHROUGH_MIRROR_RECALLS)
        expect(memory.lastRecalledUniverseTime).toBe(universeTime)
        expect(memory.currentText).toBe(earlier.reconsolidatedText)
        expect(memory.seed).toBe(
          BigInt(
            reshape(
              Number(seedFromText(earlier.text)),
              Number(seedFromText(earlier.reconsolidatedText)),
            ),
          ),
        )
        const readings = memoryReadings(memory, universeTime)
        expect(readings.brightness).toBe(1)
        expect(readings.stage).toBe(0)
        expect(after.earlierTexts[earlierIndex]).toBe(earlier.reconsolidatedText)

        expect(after.skyStops).toEqual(universeEmotionSlices(after.memories))
        const share = (stops: typeof after.skyStops) =>
          stops.find((slice) => slice.mood === earlier.mood)?.weight ?? 0
        expect(share(after.skyStops)).toBeGreaterThan(share(before.skyStops))
        expect(after.skyStops[after.skyFacing ?? -1]?.mood).toBe(earlier.mood)
      })
    })
  })
})
