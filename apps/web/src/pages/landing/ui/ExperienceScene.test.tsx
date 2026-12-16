// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

import { starChannels } from '@cosimosi/universe/scene'

// The renderer cannot run in jsdom. The stubs record what the sky's own canvas is handed: the sky
// stops, the scene layers mounted inside it, and the frame callback that drives the motion.
const stub = vi.hoisted(() => ({
  canvas: [] as Record<string, unknown>[],
  sky: [] as Record<string, unknown>[],
  layers: [] as Record<string, unknown>[],
  frames: [] as ((dt: number) => void)[],
}))
vi.mock('@cosimosi/3d-renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@cosimosi/3d-renderer')>()
  return {
    DEFAULT_STAR_SHAPE: 'star',
    UNIVERSE_SKINS: actual.UNIVERSE_SKINS,
    resolveActiveSkin: actual.resolveActiveSkin,
    starInstanceChannels: (arrays: object) => arrays,
    createStarShapeBodySource: () => ({}),
    createCellStarBodySource: () => ({}),
    InstancedNodeLayer: (props: Record<string, unknown>) => {
      stub.layers.push(props)
      return null
    },
    FrameTick: ({ onFrame }: { onFrame: (dt: number) => void }) => {
      stub.frames.push(onFrame)
      return null
    },
    DustChromeLayer: () => null,
    PostFX: () => null,
    useDustViewportHost: () => undefined,
    SkySphere: (props: Record<string, unknown>) => {
      stub.sky.push(props)
      return null
    },
    SkinProvider: ({ children }: { children: ReactNode }) => children,
    UniverseCanvas: ({
      children,
      ...props
    }: { children?: ReactNode } & Record<string, unknown>) => {
      stub.canvas.push(props)
      return <div data-testid="sky-canvas">{children}</div>
    },
    useSkin: () => ({ skin: { camera: { fov: 50 }, sky: { night: 0 } } }),
  }
})
vi.mock('@cosimosi/universe-render', () => ({ LatentStarField: () => null }))
vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))

const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('@cosimosi/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/ui')>()),
  useReducedMotion: () => motion.reduced,
}))

const { ExperienceScene } = await import('./ExperienceScene.tsx')
const { experienceContent } = await import('../config/experience-content.ts')
const { INITIAL_EXPERIENCE_STATE, experienceFacts, pickDay, recallLinked, touchScene } =
  await import('../model/experience.ts')
const { moodLabel } = await import('../../../shared/i18n/index.ts')

type State = Parameters<typeof experienceFacts>[1]

const content = experienceContent('en')
const born = pickDay(INITIAL_EXPERIENCE_STATE, 0)
const linked = touchScene(born, 0)
const recalled = recallLinked(linked)
const ACTS: readonly State[] = [INITIAL_EXPERIENCE_STATE, born, linked, recalled]

beforeEach(() => {
  stub.canvas = []
  stub.sky = []
  stub.layers = []
  stub.frames = []
  motion.reduced = false
})

afterEach(() => cleanup())

function renderAct(
  state: State,
  handlers = {
    selectedScene: 0,
    onSelectScene: vi.fn(),
    onRecallLinked: vi.fn(),
  },
) {
  const facts = experienceFacts(content, state)
  const view = render(<ExperienceScene act={state.act} facts={facts} {...handlers} />)
  return { facts, view, handlers }
}

const lastLayer = (kind: string) => stub.layers.filter((layer) => layer.kind === kind).at(-1)
const lastFrame = () => stub.frames.at(-1)
const dotAt = (id: string) =>
  document.querySelector<HTMLElement>(`[data-experience-dot="${id}"]`)?.style

describe('ExperienceScene', () => {
  it('draws every act through the production projection, in fixed slots, into the one sky', () => {
    for (const state of ACTS) {
      cleanup()
      stub.layers = []
      const { facts } = renderAct(state)
      // One canvas: the sky's own. The stars ride inside it, never in a second host.
      expect(screen.getAllByTestId('sky-canvas')).toHaveLength(1)
      expect(stub.sky.at(-1)?.stops).toBe(facts.skyStops)

      const stars = lastLayer('shader') as {
        count: number
        channels: { tint: Float32Array; brightness: Float32Array; seed: Float32Array }
        positions: { current: Float32Array }
      }
      expect(stars.count).toBe(facts.memories.length)
      const projected = facts.memories.map((memory) => starChannels(memory, facts.universeTime))
      expect([...stars.channels.brightness]).toEqual(
        projected.map((channel) => Math.fround(channel.brightness)),
      )
      expect([...stars.channels.tint]).toEqual(
        projected.flatMap((channel) => channel.color.map((value) => Math.fround(value))),
      )
      expect([...stars.channels.seed]).toEqual(
        projected.map((channel) => Math.fround(channel.seed)),
      )
      expect(stars.positions.current).toHaveLength(facts.memories.length * 3)

      // The shared neuron is one cell-star, only once the link is found.
      const wakes = state.act === 'linked' || state.act === 'recalled'
      const cells = stub.layers.filter((layer) => layer.kind === 'primitive')
      if (wakes) expect(cells.at(-1)).toMatchObject({ bodyId: 'cell-star', count: 1 })
      else expect(cells).toHaveLength(0)
      // Stars and the cell-star are the only bodies: nothing draws a line between two stars.
      expect(new Set(stub.layers.map((layer) => layer.bodyId))).toEqual(
        new Set(wakes ? ['star', 'cell-star'] : ['star']),
      )
    }
  })

  it('brings only the linked memory forward out of the earlier memories', () => {
    const slots = ACTS.map((state) => {
      cleanup()
      renderAct(state)
      return experienceFacts(content, state)
        .memories.slice(0, content.earlier.length)
        .map((memory) => [dotAt(memory.id)?.left, dotAt(memory.id)?.top])
    })
    expect(slots[1]).toEqual(slots[0])
    expect(slots[2].slice(1)).toEqual(slots[0].slice(1))
    expect(slots[2][0]).not.toEqual(slots[0][0])
    expect(slots[3]).toEqual(slots[2])
    expect(new Set(slots[0].map((slot) => slot.join())).size).toBe(content.earlier.length)
  })

  it('puts one button per touchable star over its poster dot, and keeps the canvas inert', () => {
    const { facts, handlers } = renderAct(born)
    const scenes = facts.memories.slice(content.earlier.length)
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(scenes.length)
    scenes.forEach((memory, index) => {
      const button = screen.getByRole('button', {
        name: `${memory.name}, ${moodLabel(memory.emotion.mood)}`,
      })
      expect(button.style.left).toBe(dotAt(memory.id)?.left)
      expect(button.style.top).toBe(dotAt(memory.id)?.top)
      act(() => button.click())
      expect(handlers.onSelectScene).toHaveBeenLastCalledWith(index)
    })

    const canvas = screen.getByTestId('sky-canvas')
    expect(canvas.closest('[aria-hidden]')).not.toBeNull()
    for (const props of [...stub.canvas, ...stub.layers]) {
      expect(Object.keys(props).filter((key) => /^on(Pointer|Click|Node)/.test(key))).toEqual([])
    }
  })

  it('offers the found earlier memory as a button reading its eroded text at linked only', () => {
    const { facts, handlers } = renderAct(linked)
    const link = facts.linked
    expect(link).not.toBeNull()
    if (link === null) return
    const button = screen.getByRole('button', { name: facts.memories[link.earlierIndex].name })
    expect(button.getAttribute('aria-description')).toBe(facts.earlierTexts[link.earlierIndex])
    expect(screen.getAllByRole('button')).toHaveLength(1)
    const earlier = facts.memories[link.earlierIndex]
    expect(button.style.left).toBe(dotAt(earlier.id)?.left)
    act(() => button.click())
    expect(handlers.onRecallLinked).toHaveBeenCalledTimes(1)
    // The cell-star's dot stands between the two stars it joins.
    expect(dotAt('cell-star')).toBeDefined()

    cleanup()
    renderAct(recalled)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('softly blends every feeling in the opening without a GPU', () => {
    motion.reduced = true
    const { facts } = renderAct(INITIAL_EXPERIENCE_STATE)
    const wash = document.querySelector<HTMLElement>('[data-sky-wash]')?.style.backgroundImage
    expect(wash?.match(/radial-gradient/g)).toHaveLength(facts.skyStops.length)
    expect(wash?.match(/transparent/g)).toHaveLength(facts.skyStops.length)
    expect(wash).not.toContain('linear-gradient')
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('draws the dot stand-in under reduced motion with no canvas and no transition', () => {
    motion.reduced = true
    const { facts } = renderAct(linked)
    expect(screen.queryByTestId('sky-canvas')).toBeNull()
    expect(stub.layers).toHaveLength(0)
    for (const memory of facts.memories) {
      const dot = dotAt(memory.id)
      expect(dot?.backgroundColor).not.toBe('')
      expect(dot?.transitionDuration).toBe('')
    }
    expect(dotAt('cell-star')).toBeDefined()
    // The buttons still line up with what is visible.
    const link = facts.linked
    if (link === null) throw new Error('the fixture day links')
    const earlier = facts.memories[link.earlierIndex]
    expect(screen.getByRole('button').style.top).toBe(dotAt(earlier.id)?.top)
  })

  it('plays the rise, the wake and the growth once per act the visitor caused, then rests', () => {
    const handlers = {
      selectedScene: 0,
      onSelectScene: vi.fn(),
      onRecallLinked: vi.fn(),
    }
    const first = experienceFacts(content, INITIAL_EXPERIENCE_STATE)
    const view = render(<ExperienceScene act="choose" facts={first} {...handlers} />)
    const settledAt = (layer: Record<string, unknown> | undefined) => [
      ...((layer?.channels as { scales?: Float32Array } | undefined)?.scales ?? []),
    ]
    const revisionOf = (layer: Record<string, unknown> | undefined) =>
      (layer?.animationRevision as { current: number } | undefined)?.current ?? -1
    const target = (facts: typeof first) =>
      facts.memories.map((memory) =>
        Math.fround(starChannels(memory, facts.universeTime).size * 1.6),
      )

    // The first act appears as it is: nothing moves that the visitor did not cause.
    expect(settledAt(lastLayer('shader'))).toEqual(target(first))
    const restingRevision = revisionOf(lastLayer('shader'))
    act(() => lastFrame()?.(1))
    expect(revisionOf(lastLayer('shader'))).toBe(restingRevision)

    // Picking a day: the new stars rise from nothing to their size, then rest.
    const second = experienceFacts(content, born)
    view.rerender(<ExperienceScene act="born" facts={second} {...handlers} />)
    const rising = lastLayer('shader')
    if (!rising) throw new Error('the picked day has no star layer')
    const positions = (rising.positions as { current: Float32Array }).current
    const split = () => [...positions.slice(content.earlier.length * 3)]
    const start = split()
    expect(start.slice(0, 3)).toEqual(start.slice(3))
    const scales = settledAt(rising)
    expect(scales.slice(content.earlier.length).every((scale) => scale === 0)).toBe(true)
    expect(scales.slice(0, content.earlier.length)).toEqual(
      target(second).slice(0, content.earlier.length),
    )
    act(() => lastFrame()?.(0.08))
    const midway = split()
    expect(midway).not.toEqual(start)
    act(() => lastFrame()?.(10))
    const end = split()
    expect(end).not.toEqual(midway)
    expect(end.slice(0, 3)).not.toEqual(end.slice(3))
    expect(settledAt(rising)).toEqual(target(second))
    const afterRise = revisionOf(rising)
    expect(afterRise).toBeGreaterThan(0)
    act(() => lastFrame()?.(1))
    expect(revisionOf(rising)).toBe(afterRise)
    expect(split()).toEqual(end)

    // A host recomputing equal facts does not replay it.
    view.rerender(
      <ExperienceScene act="born" facts={experienceFacts(content, born)} {...handlers} />,
    )
    expect(settledAt(lastLayer('shader'))).toEqual(target(second))

    // Touching a star wakes the shared neuron from nothing.
    view.rerender(
      <ExperienceScene act="linked" facts={experienceFacts(content, linked)} {...handlers} />,
    )
    const cell = lastLayer('primitive')
    expect(settledAt(cell)).toEqual([0])
    act(() => lastFrame()?.(10))
    expect(settledAt(cell)[0]).toBeGreaterThan(0)

    // Recalling grows the earlier memory from its faded size to its recalled one.
    const fourth = experienceFacts(content, recalled)
    view.rerender(<ExperienceScene act="recalled" facts={fourth} {...handlers} />)
    const index = fourth.linked?.earlierIndex ?? -1
    const before = target(experienceFacts(content, linked))[index]
    expect(settledAt(lastLayer('shader'))[index]).toBe(before)
    act(() => lastFrame()?.(10))
    expect(settledAt(lastLayer('shader'))[index]).toBe(target(fourth)[index])
    expect(target(fourth)[index]).toBeGreaterThan(before)
  })
})
