// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  defaultMoodPalette,
  defineMoodPalette,
  resetMoodPalette,
  setMoodPalette,
} from '@cosimosi/emotion'
import { useEpisodicMemoryStore, useLatentConsumedStore } from '@cosimosi/universe'
import { UNIVERSE_SKINS, WebDust, WebHairline } from '@cosimosi/3d-renderer'

import type { EpisodicMemory, UniverseSnapshot } from '@cosimosi/memory'

import { useSceneAssembly } from './use-scene-assembly.ts'
import { LatentWebLayer } from './LatentWebLayer.tsx'

vi.mock('@cosimosi/3d-renderer', async (original) => ({
  ...(await original<typeof import('@cosimosi/3d-renderer')>()),
  WebDust: vi.fn(() => null),
  WebHairline: vi.fn(() => null),
}))

/** A tiny web: the assembly's determinism, not the web's budget, is the subject here. */
const detail = { moteSpacing: 4, knotMotes: 2, strandSegments: 1, reach: 80 }

const memory = (id: string, mood: string, neuronId: string): EpisodicMemory => ({
  id,
  name: id,
  diaryId: `${id}-diary`,
  emotion: { mood, valence: 0.5, arousal: 0.4, intensity: 0.6 } as EpisodicMemory['emotion'],
  baseStrength: 0.5,
  recallCount: 0,
  createdUniverseTime: '2026-07-01',
  lastRecalledUniverseTime: null,
  seed: null,
  activations: [{ neuronId, weight: 0.7 }],
  decayStages: [],
  forgettingOffsetDays: 0,
  currentText: id,
  semanticStage: 0,
})

// A fresh object every call: identical inputs, never the same references.
const universe = (): UniverseSnapshot => ({
  memories: [memory('memory-a', 'JOY', 'neuron-1'), memory('memory-b', 'CALM', 'neuron-2')],
  neurons: [
    { id: 'neuron-1', name: 'sea', neuronType: 'semantic', connectivity: 1 },
    { id: 'neuron-2', name: 'harbor', neuronType: 'spatial', connectivity: 1 },
  ],
  synapses: [
    {
      id: 'synapse-1',
      neuronAId: 'neuron-1',
      neuronBId: 'neuron-2',
      strength: 0.4,
      coActivationCount: 2,
      lastActivatedUniverseTime: '2026-07-01',
    },
  ],
  universeTime: '2026-07-01',
})

function assemble(snapshot: UniverseSnapshot | null) {
  return renderHook(() =>
    useSceneAssembly({ universe: snapshot, simSpawner: null, latentWebDetail: detail }),
  ).result.current
}

describe('useSceneAssembly', () => {
  afterEach(() => {
    cleanup()
    useEpisodicMemoryStore.getState().clear()
    useLatentConsumedStore.getState().reset()
    resetMoodPalette()
    vi.clearAllMocks()
  })

  it('assembles identical inputs into identical node ids, edges and channels', () => {
    const first = assemble(universe())
    const second = assemble(universe())

    const ids = (scene: typeof first) => ({
      neurons: scene.graph?.neurons.map((node) => node.id),
      memories: scene.graph?.episodicMemories.map((node) => node.id),
      synapses: scene.graph?.synapses,
      activations: scene.graph?.activations,
    })
    expect(ids(second)).toEqual(ids(first))
    expect(first.graph?.neurons.map((node) => node.id)).toEqual(['neuron-1', 'neuron-2'])
    expect(second.nodeIndex).toEqual(first.nodeIndex)
    expect(second.neuronCount).toBe(2)
    expect(second.skyStops).toEqual(first.skyStops)
    expect(first.skyStops.length).toBeGreaterThan(0)
    expect(second.latentWeb.hubs).toEqual(first.latentWeb.hubs)
    expect(second.latentWeb.knots).toEqual(first.latentWeb.knots)
    expect(first.latentWeb.knots.count).toBeGreaterThan(0)
  })

  it('keeps the same latent web across an unmount and a new mount', () => {
    const mount = () =>
      renderHook(() =>
        useSceneAssembly({ universe: null, simSpawner: null, latentWebDetail: { ...detail } }),
      )
    const first = mount()
    const web = first.result.current.latentWeb
    first.unmount()
    expect(mount().result.current.latentWeb).toBe(web)
  })

  it('recolours live slots and masks spent knots without rebuilding the web', () => {
    const snapshot = universe()
    useEpisodicMemoryStore.getState().setAll(snapshot.memories)
    const { result } = renderHook(() =>
      useSceneAssembly({ universe: snapshot, simSpawner: null, latentWebDetail: detail }),
    )
    const web = result.current.latentWeb
    const layer = () => (
      <LatentWebLayer
        web={result.current.latentWeb}
        firstNodeIndex={result.current.neuronCount}
        positions={result.current.bridge.coordinates}
        paletteVersion={result.current.paletteVersion}
      />
    )
    const view = render(layer())
    const dust = () => vi.mocked(WebDust).mock.lastCall![0]
    const line = () => vi.mocked(WebHairline).mock.lastCall![0]
    const original = dust().lights
    expect(original?.nodeIndices).toEqual(new Int32Array([2, 3]))
    expect(line().lights).toBe(original)
    const peak = ({ base, litGain, litLift }: ReturnType<typeof dust> | ReturnType<typeof line>) =>
      Math.max(...base) + litGain + litLift
    expect(peak(dust())).toBeCloseTo(0.385, 6)
    expect(peak(dust())).toBeLessThan(UNIVERSE_SKINS.emotion.bloom.threshold)
    expect(peak(line())).toBeLessThan(peak(dust()))
    act(() =>
      setMoodPalette(defineMoodPalette('probe', { ...defaultMoodPalette.colors, JOY: '#ff0000' })),
    )
    view.rerender(layer())
    expect(result.current.latentWeb).toBe(web)
    expect(dust().points).toBe(web.motes)
    expect(dust().lights).not.toBe(original)
    expect(dust().lights?.tints.slice(0, 3)).toEqual(new Float32Array([1, 0, 0]))
    expect(line().lights).toBe(dust().lights)
    expect(dust().mask).toBeUndefined()
    act(() => useLatentConsumedStore.getState().consume([0]))
    const glow = web.knotMoteFirst + web.knotMoteStride - 1
    expect(dust().mask?.[glow]).toBe(0)
    act(() => useLatentConsumedStore.getState().reset())
    expect(dust().mask).toBeUndefined()
  })

  it('lays out nothing and leaves the sky bare until there is a universe', () => {
    const empty = assemble(null)

    expect(empty.graph).toBeNull()
    expect(empty.nodeIndex).toBeNull()
    expect(empty.neuronCount).toBe(0)
    expect(empty.skyStops).toEqual([])
  })
})
