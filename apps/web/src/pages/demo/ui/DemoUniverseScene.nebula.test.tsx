// @vitest-environment jsdom

import { Children, Fragment, isValidElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { UniverseCanvas } from '@cosimosi/3d-renderer'
import { useReducedMotion } from '@cosimosi/ui'
import { NebulaField, type NebulaFieldProps } from '@cosimosi/universe-render'

import { DemoUniverseScene } from './DemoUniverseScene.tsx'

// Keep the host and assembly mounted. Only the GPU canvas and the media query are doubles.
vi.mock('@cosimosi/3d-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/3d-renderer')>()),
  UniverseCanvas: vi.fn(() => <canvas />),
}))
vi.mock('@cosimosi/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/ui')>()),
  useReducedMotion: vi.fn(() => false),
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
    bodyShape: 'orb',
    summaryShape: null,
    mote: 'diffraction',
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

function nebula(): NebulaFieldProps {
  const children = Children.toArray(vi.mocked(UniverseCanvas).mock.lastCall![0].children)
  for (const child of children.flatMap((child) =>
    isValidElement<{ children: React.ReactNode }>(child) && child.type === Fragment
      ? Children.toArray(child.props.children)
      : [child],
  )) {
    if (isValidElement<NebulaFieldProps>(child) && child.type === NebulaField) return child.props
  }
  throw new Error('Missing NebulaField')
}

it.each([false, true])('hands the reduced-motion preference %s to the nebula field', (reduced) => {
  vi.mocked(useReducedMotion).mockReturnValue(reduced)
  render(<DemoUniverseScene {...props} />)
  expect(nebula().reducedMotion).toBe(reduced)
})
