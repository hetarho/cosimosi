// @vitest-environment jsdom

import { Children, Fragment, isValidElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { SKY_FOLLOW_RADIUS, SkySphere, UniverseCanvas } from '@cosimosi/3d-renderer'

import { DemoUniverseScene } from './DemoUniverseScene.tsx'

// Only the GPU canvas is unavailable in jsdom; the sky element it was handed is read off its props.
vi.mock('@cosimosi/3d-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/3d-renderer')>()),
  UniverseCanvas: vi.fn(() => <canvas />),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const universeTime = '2026-12-12T00:00:00Z'
const props = {
  scene: { universeTime, memories: [], neurons: [], synapses: [], newNeuronIds: [] },
  taste: {
    background: 'grainstorm',
    bodyShape: null,
    summaryShape: null,
    mote: null,
    moteField: null,
    palette: false,
  },
  displayTime: universeTime,
  cameraFree: true,
  onSelectMemory: vi.fn(),
  recallFocusId: null,
  recallPulsing: false,
  onRecallFocusReady: vi.fn(),
  onRecallComplete: vi.fn(),
  decorationFocusId: null,
}

function sky() {
  const children = vi.mocked(UniverseCanvas).mock.lastCall![0].children
  const layers = Children.toArray(children).flatMap((child) =>
    isValidElement<{ children: React.ReactNode }>(child) && child.type === Fragment
      ? Children.toArray(child.props.children)
      : [child],
  )
  for (const child of layers) {
    if (isValidElement<Parameters<typeof SkySphere>[0]>(child) && child.type === SkySphere) {
      return child.props
    }
  }
  throw new Error('Missing SkySphere')
}

it('centres the outer sky on the camera past every backdrop mote (VIS-42)', () => {
  render(<DemoUniverseScene {...props} />)
  expect(sky()).toMatchObject({
    effect: props.taste.background,
    followCamera: true,
    radius: SKY_FOLLOW_RADIUS,
  })
})
