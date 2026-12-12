import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react-native'

import type { CoordinateBufferRef, InstancedNodeLayerProps } from '@cosimosi/3d-renderer'
import { useReducedMotion } from '@cosimosi/ui'
import {
  resetUniverseUserState,
  useAwakenRegistryStore,
  useLatentConsumedStore,
} from '@cosimosi/universe'

import { T } from '../lib/showcase-copy.ts'
import { UniversePanel } from './universe-panel.tsx'

let mockFlare: CoordinateBufferRef
jest.mock('@cosimosi/3d-renderer', () => ({
  ...jest.requireActual('@cosimosi/3d-renderer'),
  STAR_SHAPES: [{ key: 'facet' }],
  InstancedNodeLayer: ({ bodyId, positions }: InstancedNodeLayerProps) => {
    if (bodyId === 'awaken-pulse') mockFlare = positions
    return null
  },
}))

jest.mock('@cosimosi/ui', () => ({
  ...jest.requireActual('@cosimosi/ui'),
  useReducedMotion: jest.fn(),
}))

const mount = () =>
  render(
    <StrictMode>
      <UniversePanel />
    </StrictMode>,
  )
const claims = () => [...useAwakenRegistryStore.getState().claimed]
const consumed = () => [...useLatentConsumedStore.getState().consumed]

function mark(id: string, index: number) {
  act(() => {
    useLatentConsumedStore.getState().consume([index])
    useAwakenRegistryStore.getState().claim([id])
  })
}

beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0)
  jest.mocked(useReducedMotion).mockReturnValue(false)
})

afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
  resetUniverseUserState()
})

it('replays after leaving the screen, preserving earlier and concurrent awakenings', () => {
  mark('showcase-awaken-0', 0)
  const first = mount()
  fireEvent.press(first.getByText(T.awakenReplay))
  expect(mockFlare.current).not.toBeNull()
  mark('concurrent', 2)
  fireEvent.press(first.getByText(T.awakenReplay))
  expect(consumed()).toEqual([0, 1, 2, 3])
  first.unmount()
  expect(claims()).toEqual(['showcase-awaken-0', 'concurrent'])
  expect(consumed()).toEqual([0, 2])

  jest.mocked(useReducedMotion).mockReturnValue(true)
  const next = mount()
  fireEvent.press(next.getByText(T.awakenReplay))
  expect(mockFlare.current).toBeNull()
  expect(consumed()).toEqual([0, 2, 1])
  expect(claims()).toHaveLength(3)
  next.unmount()
  expect(claims()).toEqual(['showcase-awaken-0', 'concurrent'])
  expect(consumed()).toEqual([0, 2])
})

it('drops old launches on reset and leaves new account marks intact', () => {
  mark('old-account', 5)
  const view = mount()
  fireEvent.press(view.getByText(T.awakenReplay))
  act(resetUniverseUserState)
  mark('new-account', 0)
  fireEvent.press(view.getByText(T.awakenReplay))
  expect(consumed()).toEqual([0, 1])
  expect(claims()).toHaveLength(2)
  view.unmount()
  expect(claims()).toEqual(['new-account'])
  expect(consumed()).toEqual([0])
})
