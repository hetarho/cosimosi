import { useLayoutEffect } from 'react'
import { Pressable, Text } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import type { EpisodicMemory } from '@cosimosi/memory'
import { createEmotion } from '@cosimosi/emotion'
import { useEpisodicMemoryStore, tickFlight } from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit, type SceneAssembly } from '@cosimosi/universe-render'
import { m } from '../../../shared/i18n/index.ts'
import { GistExplorer } from './GistExplorer.tsx'
import { InnerSkyIcon, LeaveInnerSkyIcon } from '@cosimosi/ui'
import { innerSkyGestures } from './inner-sky-gestures.ts'
jest.mock('../../../shared/native/index.ts', () => ({
  useScreenInsets: () => ({ top: 0, bottom: 0 }),
}))
const scene = {
  bridge: { coordinates: { current: new Float32Array([1, 0, 0, 0, 1, 2]) } },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1 } },
} as unknown as SceneAssembly
const data = ['a', 'b'].map(
  (id) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.5,
      recallCount: 0,
    }) as EpisodicMemory,
)
let visit: InnerSkyVisit
const chromePress = jest.fn()
let pickOverride: InnerSkyVisit['pick'] | null = null
function Host() {
  const current = useInnerSky(scene, 55, true)
  useLayoutEffect(() => {
    visit = current
  }, [current])
  // The sibling after the explorer stands for the page chrome, which paints over the sky.
  return (
    <>
      <GistExplorer visit={pickOverride ? { ...current, pick: pickOverride } : current} />
      <Pressable accessibilityLabel="chrome" onPress={chromePress} />
    </>
  )
}
it('moves, picks and returns on touch, and leaves when published stars disappear', async () => {
  const ui = await render(<Host />)
  expect(ui.queryByLabelText(m.inner_sky_enter())).toBeNull()
  await act(() => useEpisodicMemoryStore.getState().setAll(data))
  const press = async (label: string) => fireEvent.press(ui.getByLabelText(label))
  await press(m.inner_sky_enter())
  const f = visit.flight!
  const pick = jest.fn()
  const gestures = innerSkyGestures(f, pick)
  const point = (x: number) => ({ locationX: x, locationY: 30 })
  gestures.start([point(20)])
  gestures.move([point(80)])
  gestures.release()
  expect(f.dragX).toBeGreaterThan(0)
  gestures.start([point(20), point(60)])
  gestures.move([point(20), point(100)])
  gestures.release()
  expect(f.touchPinch).toBeGreaterThan(0)
  tickFlight(f, 0.05)
  expect(f.eye.z).toBeLessThan(42)
  expect(pick).not.toHaveBeenCalled()
  gestures.start([point(60)])
  gestures.release()
  expect(pick).toHaveBeenCalledWith(60, 30)
  await press(m.inner_sky_next())
  await press(m.inner_sky_previous())
  expect(visit.focus).toBe(0)
  await press(m.inner_sky_read())
  await act(() => visit.frame())
  expect(visit.quote).toBe('a')
  const heading = { ...f.eye }
  await act(() => visit.close())
  expect(f.eye).toEqual(heading)
  await press(m.inner_sky_reset())
  expect(f.eye.z).toBe(42)
  await press(m.inner_sky_leave())
  expect(visit.flight).toBeNull()
  await press(m.inner_sky_enter())
  await act(() => useEpisodicMemoryStore.getState().setAll([]))
  expect(visit.flight).toBeNull()
})

const glyphs = /[✧↩‹›◎←→↑↓↖↗↘↙]/
const inside = async () => {
  const ui = await render(<Host />)
  await act(() => useEpisodicMemoryStore.getState().setAll(data))
  fireEvent.press(ui.getByLabelText(m.inner_sky_enter()))
  return ui
}

it('shows one inner-sky control: the entrance outside, the way out inside, both with an icon', async () => {
  const ui = await render(<Host />)
  await act(() => useEpisodicMemoryStore.getState().setAll(data))
  const entrance = ui.getByLabelText(m.inner_sky_enter())
  expect(entrance.findAllByType(InnerSkyIcon)).toHaveLength(1)
  expect(ui.getByText(`${m.inner_sky_name()} · 2`)).toBeTruthy()
  fireEvent.press(entrance)
  const leave = ui.getByLabelText(m.inner_sky_leave())
  expect(ui.getAllByLabelText(m.inner_sky_leave())).toHaveLength(1)
  expect(ui.queryByLabelText(m.inner_sky_enter())).toBeNull()
  expect(leave.findAllByType(LeaveInnerSkyIcon)).toHaveLength(1)
  // No header, count line or scale readout inside.
  expect(ui.queryByText(m.inner_sky_count({ count: 2 }), { exact: false })).toBeNull()
  expect(ui.queryByText(/1 \/ /)).toBeNull()
  fireEvent.press(leave)
  expect(visit.flight).toBeNull()
})

it('draws every inner control as an icon and no text glyph', async () => {
  const ui = await inside()
  const labels = [
    ...['left', 'forward', 'right', 'down', 'backward', 'up'].map((key) =>
      m[`inner_sky_${key}` as 'inner_sky_left'](),
    ),
    m.inner_sky_previous(),
    m.inner_sky_next(),
    m.inner_sky_reset(),
  ]
  for (const label of labels) {
    const control = ui.getByLabelText(label)
    expect(
      control.findAll((node: { props: { d?: string } }) => node.props.d !== undefined).length,
    ).toBeGreaterThan(0)
  }
  for (const text of ui.UNSAFE_getAllByType(Text)) {
    expect(String(text.props.children)).not.toMatch(glyphs)
  }
})

it('leaves on the hardware back button', async () => {
  const { BackHandler } = jest.requireActual('react-native')
  const listeners: (() => boolean)[] = []
  const add = jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((
    _event: string,
    handler: () => boolean,
  ) => {
    listeners.push(handler)
    return { remove: jest.fn() }
  }) as never)
  await inside()
  await act(async () => {
    expect(listeners.at(-1)?.()).toBe(true)
  })
  expect(visit.flight).toBeNull()
  add.mockRestore()
})

it('selects on a tap without a drag, ignores a drag, and leaves chrome presses working', async () => {
  const pick = jest.fn()
  pickOverride = pick
  const ui = await inside()
  pickOverride = null
  const f = visit.flight!
  const surface = ui.getByTestId('inner-sky-surface')
  const touch = (x: number, y: number) => ({
    nativeEvent: { touches: [{ locationX: x, locationY: y }] },
  })
  f.width = 200
  f.height = 100
  fireEvent(surface, 'layout', { nativeEvent: { layout: { width: 200, height: 100 } } })
  fireEvent(surface, 'responderGrant', touch(10, 12))
  fireEvent(surface, 'responderMove', touch(60, 12))
  fireEvent(surface, 'responderRelease', touch(60, 12))
  expect(pick).not.toHaveBeenCalled()
  fireEvent(surface, 'responderGrant', touch(30, 40))
  fireEvent(surface, 'responderRelease', touch(30, 40))
  expect(pick).toHaveBeenCalledTimes(1)
  expect(pick).toHaveBeenCalledWith(30, 40)
  fireEvent.press(ui.getByLabelText('chrome'))
  expect(chromePress).toHaveBeenCalledTimes(1)
})
