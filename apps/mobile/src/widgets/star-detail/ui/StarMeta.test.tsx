import { fireEvent, render } from '@testing-library/react-native'

import { createEmotion } from '@cosimosi/emotion'
import { defaultLocale, setActiveLocale } from '@cosimosi/i18n'
import type { EpisodicMemory, Neuron } from '@cosimosi/memory'

import { m, moodLabel } from '../../../shared/i18n/index.ts'
import { StarMeta } from './StarMeta.tsx'

const memory = {
  id: 'm1',
  diaryId: 'd',
  name: 'Market run',
  emotion: createEmotion('JOY'),
  baseStrength: 0.5,
  recallCount: 0,
  createdUniverseTime: '2026-06-20',
  lastRecalledUniverseTime: null,
  seed: 123n,
  activations: [],
  decayStages: [],
  forgettingOffsetDays: 0,
  currentText: 'a memory',
  semanticStage: 0,
} as EpisodicMemory

const neuron: Neuron = { id: 'n1', name: 'market', neuronType: 'spatial', connectivity: 3 }

// A2 [D1][I3], RN fork: an episodic star shows its emotion; a neuron shows info only, NO emotion —
// the same invariant the web StarMeta test pins, asserted here against the rendered RN tree.
describe('StarMeta (mobile)', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
  })

  it('shows an episodic star with its emotion and written date', () => {
    const view = render(
      <StarMeta selection={{ kind: 'episodic', memory }} universeTime="2026-06-25" />,
    )
    expect(view.getByText(moodLabel('JOY'))).toBeTruthy()
    expect(view.getByText('2026-06-20')).toBeTruthy()
  })

  it('keeps the four interpreted readings beside their inline explanations', () => {
    const view = render(
      <StarMeta selection={{ kind: 'episodic', memory }} universeTime="2026-06-25" />,
    )

    for (const [label, hint] of [
      [m.star_meta_emotion(), m.star_meta_hint_emotion()],
      [m.star_meta_brightness(), m.star_meta_hint_brightness()],
      [m.star_meta_strength(), m.star_meta_hint_strength()],
      [m.star_meta_forgetting_state(), m.star_meta_hint_forgetting_state()],
    ]) {
      expect(view.getByText(label)).toBeTruthy()
      expect(view.getByText(hint)).toBeTruthy()
    }
    expect(view.getByText(m.star_meta_created())).toBeTruthy()
  })

  it('shows the current forgetting degree — vivid when fresh, deeper as it fades [F1][D1]', () => {
    const fresh = render(
      <StarMeta selection={{ kind: 'episodic', memory }} universeTime="2026-06-20" />,
    )
    expect(fresh.getByText(m.star_meta_forgetting_vivid())).toBeTruthy()

    const faded = render(
      <StarMeta selection={{ kind: 'episodic', memory }} universeTime="2035-06-20" />,
    )
    expect(faded.queryByText(m.star_meta_forgetting_vivid())).toBeNull()
    expect(faded.getByText(m.star_meta_forgetting_distant())).toBeTruthy()
  })

  it('shows a neuron with info only and no emotion', () => {
    const view = render(<StarMeta selection={{ kind: 'neuron', neuron }} universeTime={null} />)
    expect(view.getByText('market')).toBeTruthy()
    expect(view.queryByText(moodLabel('JOY'))).toBeNull()
  })

  it('shows no gist row while no gist has risen, and one action once it has, after the current state', () => {
    const none = render(
      <StarMeta
        selection={{ kind: 'episodic', memory }}
        universeTime="2026-06-25"
        onOpenGist={() => undefined}
      />,
    )
    expect(none.queryByText(m.star_meta_gist())).toBeNull()
    expect(none.queryByText(m.star_detail_open_gist())).toBeNull()

    const onOpenGist = jest.fn()
    const risen = render(
      <StarMeta
        selection={{ kind: 'episodic', memory: { ...memory, semanticStage: 2 } }}
        universeTime="2026-06-25"
        onOpenGist={onOpenGist}
      />,
    )
    expect(risen.getByText(m.star_meta_gist())).toBeTruthy()
    expect(risen.getByText(m.star_meta_gist_stage({ stage: 2 }))).toBeTruthy()
    fireEvent.press(risen.getByText(m.star_detail_open_gist()))
    expect(onOpenGist).toHaveBeenCalledTimes(1)

    // After 지금 상태 in reading order, and no hint of its own (RECALL-22 lists four).
    const texts = JSON.stringify(risen.toJSON())
    expect(texts.indexOf(m.star_meta_gist_stage({ stage: 2 }))).toBeGreaterThan(
      texts.indexOf(m.star_meta_hint_forgetting_state()),
    )
  })

  it('never shows the gist row for a neuron', () => {
    const view = render(
      <StarMeta
        selection={{ kind: 'neuron', neuron }}
        universeTime={null}
        onOpenGist={() => undefined}
      />,
    )
    expect(view.queryByText(m.star_meta_gist())).toBeNull()
    expect(view.queryByText(m.star_detail_open_gist())).toBeNull()
  })
})
