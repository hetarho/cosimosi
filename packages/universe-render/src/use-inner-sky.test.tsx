// @vitest-environment jsdom
import { useLayoutEffect } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  INNER_SKY_CROSSING,
  beginCrossing,
  projectFlight,
  tickFlight,
  useEpisodicMemoryStore,
} from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit } from './use-inner-sky.ts'
import type { SceneAssembly } from './use-scene-assembly.ts'

const data = ['a', 'b', 'c'].map(
  (id, i) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.3 + i * 0.2,
      recallCount: 0,
    }) as EpisodicMemory,
)
const scene = {
  bridge: { coordinates: { current: new Float32Array([1, 0, 0, 0, 1, 2, -2, -1, 1]) } },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1, c: 2 } },
} as unknown as SceneAssembly
let sky: InnerSkyVisit
const commits: boolean[] = []
function Host({ reduced }: { reduced: boolean }) {
  const current = useInnerSky(scene, 55, reduced)
  useLayoutEffect(() => {
    sky = current
    commits.push(current.near)
  }, [current])
  return null
}
afterEach(() => {
  cleanup()
  commits.length = 0
  act(() => useEpisodicMemoryStore.getState().setAll([]))
})
const distance = () => Math.hypot(sky.flight!.eye.x, sky.flight!.eye.y, sky.flight!.eye.z)
// One canvas frame as CrossingCamera steps it.
function frame(dt = 0.03) {
  act(() => {
    const f = sky.flight!
    tickFlight(f, dt)
    projectFlight(f, 1280, 800)
    sky.frame()
  })
}
function start(reduced: boolean) {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced={reduced} />)
  act(() => sky.enter())
  // The outside camera 30 outside units out, as PoseCamera hands it over.
  beginCrossing(sky.flight!, {
    position: [0, 0, 30],
    right: [1, 0, 0],
    up: [0, 1, 0],
    forward: [0, 0, -1],
  })
}
// Every change of `near` the host saw, with the eye distance it saw it at.
const changes = (seen: boolean[]) => seen.filter((v, i) => i > 0 && v !== seen[i - 1]).length

it('keeps the far part until the handoff and flips once per direction (CONSOL-22)', () => {
  start(false)
  expect(sky.flight).not.toBeNull()
  expect(sky.near).toBe(false)
  const seen: boolean[] = [sky.near]
  let flippedAt = -1
  for (let n = 0; n < 400 && sky.phase !== 'inside'; n++) {
    frame()
    if (sky.near !== seen[seen.length - 1]) flippedAt = distance()
    seen.push(sky.near)
    // far while the eye is beyond the handoff, near from it on
    expect(sky.near).toBe(distance() <= INNER_SKY_CROSSING.handoff)
  }
  expect(sky.phase).toBe('inside')
  expect(sky.near).toBe(true)
  expect(flippedAt).toBeLessThanOrEqual(INNER_SKY_CROSSING.handoff)
  expect(changes(seen)).toBe(1)
  // moving about inside never leaves the near part
  for (let n = 0; n < 20; n++) frame()
  expect(sky.near).toBe(true)
  const out: boolean[] = [sky.near]
  act(() => sky.leave())
  for (let n = 0; n < 400 && sky.flight; n++) {
    frame()
    out.push(sky.near)
    if (sky.flight) expect(sky.near).toBe(distance() <= INNER_SKY_CROSSING.handoff)
  }
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
  expect(changes(out)).toBe(1)
})

it('is near in the commit that starts a reduced-motion flight (CONSOL-22)', () => {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced />)
  commits.length = 0
  act(() => sky.enter())
  expect(sky.flight).not.toBeNull()
  expect(commits).toEqual([true])
  act(() => sky.leave())
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
})

it('is false with no flight', () => {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced={false} />)
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
})
