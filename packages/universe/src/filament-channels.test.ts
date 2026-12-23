import { VALUES } from '@cosimosi/config'
import type { Synapse } from '@cosimosi/memory'
import { describe, expect, it } from 'vitest'

import { filamentChannels, projectFilaments } from './filament-channels.ts'

function synapse(overrides: Partial<Synapse> = {}): Synapse {
  return {
    id: 'synapse-1',
    neuronAId: 'neuron-a',
    neuronBId: 'neuron-b',
    strength: 0.5,
    coActivationCount: 1,
    lastActivatedUniverseTime: '2026-01-01',
    ...overrides,
  }
}

const { rendering } = VALUES

describe('filamentChannels', () => {
  it('maps width and brightness within range and both grow with strength [V6]', () => {
    const weak = filamentChannels(synapse({ strength: 0.1 }), '2026-01-01')
    const strong = filamentChannels(synapse({ strength: 0.9 }), '2026-01-01')
    expect(weak.width).toBeGreaterThanOrEqual(rendering.filamentWidthMin)
    expect(strong.width).toBeLessThanOrEqual(rendering.filamentWidthMax)
    expect(strong.width).toBeGreaterThan(weak.width)
    expect(strong.brightness).toBeGreaterThan(weak.brightness)
    expect(strong.brightness).toBeLessThanOrEqual(rendering.filamentBrightnessMax)
  })

  it('is deterministic and colors by strength-scaled brightness, not emotion', () => {
    expect(filamentChannels(synapse(), '2026-02-01')).toEqual(
      filamentChannels(synapse(), '2026-02-01'),
    )
    const strong = filamentChannels(synapse({ strength: 0.9 }), '2026-01-01')
    const weak = filamentChannels(synapse({ strength: 0.1 }), '2026-01-01')
    expect(strong.color[2]).toBeGreaterThan(weak.color[2])
  })
})

describe('projectFilaments', () => {
  const neuronIndex = { 'neuron-a': 0, 'neuron-b': 1, 'neuron-c': 2 }

  it('resolves endpoints to neuron slots only, preserving edge order', () => {
    const batch = projectFilaments(
      [synapse({ neuronAId: 'neuron-a', neuronBId: 'neuron-c' })],
      neuronIndex,
      null,
    )
    expect(batch.count).toBe(1)
    expect(Array.from(batch.endpointPairs)).toEqual([0, 2])
    expect(batch.widths.length).toBe(1)
    expect(batch.colors.length).toBe(3)
  })

  it('drops a synapse whose neuron has no slot — never a star↔star line [I4][I6]', () => {
    const batch = projectFilaments([synapse({ neuronBId: 'missing' })], neuronIndex, null)
    expect(batch.count).toBe(0)
    expect(batch.endpointPairs.length).toBe(0)
  })

  // The batched loop repeats the arithmetic of `filamentChannels` without calling it, so this
  // fold pins the two together bit for bit — including the float32 store and the dropped edges.
  it('equals a per-synapse filamentChannels fold, element for element', () => {
    const dates = ['2026-01-01', '2026-11-30', '2026-10-15', '2027-03-01', '', 'not-a-date']
    const strengths = [0, 0.1, 0.5, 0.9, 1, 1.7, -0.3, Number.NaN, Number.POSITIVE_INFINITY]
    const ends = ['neuron-a', 'neuron-b', 'neuron-c', 'missing']
    const repeated = dates.flatMap((date, d) =>
      strengths.map((strength, s) =>
        synapse({
          neuronAId: ends[(d + s) % ends.length],
          neuronBId: ends[(d * 3 + s + 1) % ends.length],
          strength,
          lastActivatedUniverseTime: date,
        }),
      ),
    )
    // Enough distinct days to drop the per-call date memo part-way through the batch.
    const distinct = Array.from({ length: 600 }, (_, i) =>
      synapse({
        neuronBId: i % 7 === 0 ? 'missing' : 'neuron-b',
        strength: (i % 11) / 10,
        lastActivatedUniverseTime: new Date(Date.UTC(2026, 10, 30) - i * 86_400_000)
          .toISOString()
          .slice(0, 10),
      }),
    )
    const mixed = [...distinct.slice(0, 200), ...repeated, ...repeated, ...distinct.slice(200)]

    for (const synapses of [[], repeated, distinct, mixed]) {
      for (const universeTime of ['2026-12-01', '2026-10-15', 'not-a-date', '', null]) {
        const kept = synapses.filter(
          (s) => s.neuronAId in neuronIndex && s.neuronBId in neuronIndex,
        )
        const channels = kept.map((s) => filamentChannels(s, universeTime))
        const index: Record<string, number> = neuronIndex
        const expected = {
          endpointPairs: Uint32Array.from(
            kept.flatMap((s) => [index[s.neuronAId] ?? -1, index[s.neuronBId] ?? -1]),
          ),
          widths: Float32Array.from(channels.map((c) => c.width)),
          colors: Float32Array.from(channels.flatMap((c) => [...c.color])),
        }

        const batch = projectFilaments(synapses, neuronIndex, universeTime)

        expect(batch.count).toBe(kept.length)
        for (const key of ['endpointPairs', 'widths', 'colors'] as const) {
          expect(batch[key].constructor).toBe(expected[key].constructor)
          expect(batch[key].length).toBe(expected[key].length)
          expect(batch[key].buffer.byteLength).toBe(expected[key].byteLength)
          expect(batch[key].every((value, i) => Object.is(value, expected[key][i]))).toBe(true)
        }
      }
    }
  })
})
