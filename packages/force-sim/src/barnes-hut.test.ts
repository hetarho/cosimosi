import { describe, expect, it, vi } from 'vitest'

import { applyBarnesHutRepulsion } from './barnes-hut.ts'
import { createForceSimulation, type ForceSimGraph } from './index.ts'
import { createSeededRng } from './rng.ts'

type Repulsion = typeof applyBarnesHutRepulsion

const COEFFICIENT = 80

// A module instance that has never built a tree: its arrays hold nothing from an earlier call.
async function freshRepulsion(): Promise<Repulsion> {
  vi.resetModules()
  return (await import('./barnes-hut.ts')).applyBarnesHutRepulsion
}

function scatter(count: number, seed: number, extent: number): Float64Array {
  const rng = createSeededRng(seed)
  return Float64Array.from({ length: count * 3 }, () => rng.between(-extent, extent))
}

function coincident(count: number): Float64Array {
  return new Float64Array(count * 3).fill(1.5)
}

// Every bit of the buffer, so -0, NaN payloads and last-place differences all count.
function forceBits(repulsion: Repulsion, positions: Float64Array): string {
  const forces = new Float64Array(positions.length).fill(0.25)
  const indices = Array.from({ length: positions.length / 3 }, (_, index) => index)
  repulsion(positions, indices, forces, COEFFICIENT)
  return Buffer.from(forces.buffer).toString('hex')
}

describe('applyBarnesHutRepulsion', () => {
  it('pushes two bodies apart with the softened inverse-square force', () => {
    const positions = Float64Array.from([0, 0, 0, 3, 0, 0])
    const forces = new Float64Array(6)

    applyBarnesHutRepulsion(positions, [0, 1], forces, COEFFICIENT)

    const distanceSquared = 3 * 3 + 0.5
    const distance = Math.sqrt(distanceSquared)
    const pull = (3 / distance) * (COEFFICIENT / distanceSquared)
    expect(Array.from(forces)).toEqual([-pull, 0, 0, pull, 0, 0])
  })

  it('leaves the forces untouched for fewer than two bodies or a zero coefficient', () => {
    const positions = scatter(5, 1, 10)
    const forces = new Float64Array(15).fill(0.25)

    applyBarnesHutRepulsion(positions, [], forces, COEFFICIENT)
    applyBarnesHutRepulsion(positions, [3], forces, COEFFICIENT)
    applyBarnesHutRepulsion(positions, [0, 1, 2, 3, 4], forces, 0)

    expect(Array.from(forces)).toEqual(new Array(15).fill(0.25))
  })

  it('gives a tree built over reused cells the same bits as a first build, across sizes', async () => {
    // Large → small → larger → coincident (the depth limit) → small again: each call inherits
    // rows that an earlier, differently shaped tree wrote.
    const inputs = [
      scatter(600, 11, 300),
      scatter(7, 12, 5),
      scatter(1500, 13, 900),
      coincident(9),
      scatter(2, 14, 1),
      scatter(600, 11, 300),
      coincident(3),
      scatter(7, 12, 5),
    ]
    const firstBuilds: string[] = []
    for (const positions of inputs) firstBuilds.push(forceBits(await freshRepulsion(), positions))

    const reused = await freshRepulsion()
    expect(inputs.map((positions) => forceBits(reused, positions))).toEqual(firstBuilds)
  })

  it('keeps coincident bodies finite at the depth limit', () => {
    const forces = new Float64Array(64 * 3)
    const indices = Array.from({ length: 64 }, (_, index) => index)

    applyBarnesHutRepulsion(coincident(64), indices, forces, COEFFICIENT)

    expect(Array.from(forces).every(Number.isFinite)).toBe(true)
  })

  it('keeps two interleaved simulations of different sizes identical to their solo runs', () => {
    const ticks = 40
    const solo = (graph: ForceSimGraph) => {
      const simulation = createForceSimulation(graph)
      for (let tick = 0; tick < ticks; tick += 1) simulation.tick(1 / 60)
      return Array.from(simulation.coordinates)
    }
    const small = ringGraph(12)
    const large = ringGraph(150)

    const first = createForceSimulation(small)
    const second = createForceSimulation(large)
    for (let tick = 0; tick < ticks; tick += 1) {
      first.tick(1 / 60)
      second.tick(1 / 60)
    }

    expect(Array.from(first.coordinates)).toEqual(solo(small))
    expect(Array.from(second.coordinates)).toEqual(solo(large))
  })
})

function ringGraph(count: number): ForceSimGraph {
  const id = (index: number) => `n${index % count}`
  return {
    neurons: Array.from({ length: count }, (_, index) => ({ id: id(index), connectivity: 2 })),
    synapses: Array.from({ length: count }, (_, index) => ({
      sourceNeuronId: id(index),
      targetNeuronId: id(index + 1),
      strength: 0.5,
    })),
    episodicMemories: [],
    activations: [],
  }
}
