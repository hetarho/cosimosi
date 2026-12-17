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
let mockMask: Float32Array | undefined
jest.mock('@cosimosi/3d-renderer', () => ({
  ...jest.requireActual('@cosimosi/3d-renderer'),
  STAR_SHAPES: [{ key: 'facet' }],
  WebDust: (props: { mask?: Float32Array }) => {
    mockMask = props.mask
    return null
  },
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
  expect(mockMask?.filter((value) => value === 0)).toHaveLength(2)
  expect(consumed()).toEqual([0, 2])
  first.unmount()
  expect(claims()).toEqual(['showcase-awaken-0', 'concurrent'])
  expect(consumed()).toEqual([0, 2])

  jest.mocked(useReducedMotion).mockReturnValue(true)
  const next = mount()
  fireEvent.press(next.getByText(T.awakenReplay))
  expect(mockFlare.current).toBeNull()
  expect(mockMask?.filter((value) => value === 0)).toHaveLength(1)
  expect(consumed()).toEqual([0, 2])
  expect(claims()).toHaveLength(2)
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
  expect(mockMask?.filter((value) => value === 0)).toHaveLength(1)
  expect(consumed()).toEqual([0])
  expect(claims()).toEqual(['new-account'])
  view.unmount()
  expect(claims()).toEqual(['new-account'])
  expect(consumed()).toEqual([0])
})
