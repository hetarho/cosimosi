import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'

import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory, Neuron } from '@cosimosi/memory'

import { defaultLocale, m, moodLabel, setActiveLocale } from '../../../shared/i18n/index.ts'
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

// A2 [D1][I3]: an episodic star shows its emotion; a neuron shows information only, NO emotion —
// the mobile fork asserts the same in its own StarMeta.test.tsx so the invariant holds on both.
describe('StarMeta', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
  })

  it('shows an episodic star with its emotion, written date, and a rendered star', () => {
    const html = renderToString(
      createElement(StarMeta, {
        selection: { kind: 'episodic', memory },
        universeTime: '2026-06-25',
      }),
    )
    expect(html).toContain(moodLabel('JOY'))
    expect(html).toContain('2026-06-20')
    // The star itself is rendered, not illustrated: the block hosts the renderer's own canvas. Its
    // contents are drawn on the GPU and never reach the markup, so the host is what there is to
    // assert here — what the star LOOKS like is the renderer's own test surface.
    expect(html).toContain('<canvas')
  })

  it('shows the current forgetting degree — vivid when fresh, deeper as it fades [F1][D1]', () => {
    const fresh = renderToString(
      createElement(StarMeta, {
        selection: { kind: 'episodic', memory },
        universeTime: '2026-06-20',
      }),
    )
    expect(fresh).toContain(m.star_meta_forgetting_vivid())

    const faded = renderToString(
      createElement(StarMeta, {
        selection: { kind: 'episodic', memory },
        universeTime: '2035-06-20',
      }),
    )
    expect(faded).not.toContain(m.star_meta_forgetting_vivid())
    expect(faded).toContain(m.star_meta_forgetting_distant())
  })

  it('explains every reading it shows, and leaves the date alone', () => {
    const html = renderToString(
      createElement(StarMeta, {
        selection: { kind: 'episodic', memory },
        universeTime: '2026-06-25',
      }),
    )

    for (const label of [
      m.star_meta_emotion(),
      m.star_meta_brightness(),
      m.star_meta_strength(),
      m.star_meta_forgetting_state(),
    ]) {
      expect(html).toContain(m.star_meta_hint_label({ label }))
    }
    // A date is the fact itself; there is nothing behind it to open.
    expect(html).not.toContain(m.star_meta_hint_label({ label: m.star_meta_created() }))
  })

  it('shows a neuron with info only and NO emotion / no star', () => {
    const html = renderToString(
      createElement(StarMeta, { selection: { kind: 'neuron', neuron }, universeTime: null }),
    )
    expect(html).toContain('market')
    expect(html).toContain('3')
    // No emotion label and no rendered star — a neuron carries no mood ([I3]).
    expect(html).not.toContain(moodLabel('JOY'))
    expect(html).not.toContain('<canvas')
  })

  it('shows no gist row while no gist has risen, and one action once it has, after the current state', () => {
    const render = (semanticStage: number) =>
      renderToString(
        createElement(StarMeta, {
          selection: { kind: 'episodic', memory: { ...memory, semanticStage } },
          universeTime: '2026-06-25',
          onOpenGist: () => undefined,
        }),
      )

    const none = render(0)
    expect(none).not.toContain(m.star_meta_gist())
    expect(none).not.toContain(m.star_detail_open_gist())

    const risen = render(2)
    expect(risen).toContain(m.star_meta_gist())
    expect(risen).toContain(m.star_meta_gist_stage({ stage: 2 }))
    expect(risen).toContain(m.star_detail_open_gist())
    expect(risen.indexOf(m.star_meta_gist_stage({ stage: 2 }))).toBeGreaterThan(
      risen.indexOf(m.star_meta_forgetting_state()),
    )
    // No ⓘ on the gist row: RECALL-22 lists four hints and none for the gist.
    expect(risen).not.toContain(m.star_meta_hint_label({ label: m.star_meta_gist() }))
  })

  it('never shows the gist row for a neuron', () => {
    const html = renderToString(
      createElement(StarMeta, {
        selection: { kind: 'neuron', neuron },
        universeTime: null,
        onOpenGist: () => undefined,
      }),
    )
    expect(html).not.toContain(m.star_meta_gist())
    expect(html).not.toContain(m.star_detail_open_gist())
  })
})
