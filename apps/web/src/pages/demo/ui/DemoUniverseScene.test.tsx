// @vitest-environment jsdom

import { Fragment, Children, isValidElement, type ComponentType } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'
import {
  ADAPTIVE_DPR_FLOOR,
  AdaptiveDprLayer,
  CameraControls,
  DustChromeLayer,
  FrameTick,
  PostFX,
  SkySphere,
  StarField,
  UniverseCanvas,
  createAdaptiveDprSampler,
  dustViewportHosts,
  sampleAdaptiveDpr,
} from '@cosimosi/3d-renderer'
import {
  AwakenNeuron,
  CellStarLayer,
  FilamentLayer,
  GistGlowLayer,
  LatentWebLayer,
  NebulaField,
  StarLayer,
  UniverseFraming,
} from '@cosimosi/universe-render'

import { framingTopInset } from '../model/framing-insets.ts'
import { DemoUniverseScene } from './DemoUniverseScene.tsx'

// Keep the host, skin and assembly mounted. Only the GPU canvas is unavailable in jsdom.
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

const canvas = () => vi.mocked(UniverseCanvas).mock.lastCall![0]
const layers = () =>
  Children.toArray(canvas().children).flatMap((child) =>
    isValidElement<{ children: React.ReactNode }>(child) && child.type === Fragment
      ? Children.toArray(child.props.children)
      : [child],
  )

function layer<P>(type: ComponentType<P>): P {
  for (const child of layers()) {
    if (isValidElement<P>(child) && child.type === type) return child.props
  }
  throw new Error(`Missing ${type.name}`)
}

const { rendering } = VALUES
const { maxPixelRatio, adaptiveDprStep: step, adaptiveDprWindowSeconds: windowSeconds } = rendering

// Feed the real sampler the ratio the canvas could apply, then deliver only its steps through
// the actual layer callback. 32 and 64 Hz give exact frame fractions on either side of the band.
function frameDriver(deviceRatio: number) {
  const sampler = createAdaptiveDprSampler()
  const thresholds = {
    maxPixelRatio: layer(AdaptiveDprLayer).maxPixelRatio ?? maxPixelRatio,
    windowSeconds,
    downFps: rendering.adaptiveDprDownFps,
    upFps: rendering.adaptiveDprUpFps,
    step,
    maxFlipflops: rendering.adaptiveDprMaxFlipflops,
  }
  const ratio = () => {
    const range = canvas().dpr
    if (!Array.isArray(range)) throw new Error('Expected the host DPR range')
    return Math.max(range[0], Math.min(deviceRatio, range[1]))
  }
  return (hz: number, frames = hz * windowSeconds) => {
    for (let i = 0; i < frames; i++) {
      const next = sampleAdaptiveDpr(sampler, 1 / hz, ratio(), thresholds)
      if (next !== null) act(() => layer(AdaptiveDprLayer).onPixelRatio(next))
    }
    return ratio()
  }
}

it('parks the scene and its dust when the tab is hidden and resumes the same canvas', () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  try {
    const view = render(<DemoUniverseScene {...props} />)
    const node = view.container.querySelector('canvas')
    expect(canvas().active).toBe(true)
    for (const state of ['hidden', 'visible', 'hidden', 'visible'] as const) {
      visibility.mockReturnValue(state)
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
      expect(canvas().active).toBe(state === 'visible')
      expect(dustViewportHosts.present()).toBe(true)
      expect(layer(DustChromeLayer).coversViewport ?? true).toBe(true)
      expect(view.container.querySelector('canvas')).toBe(node)
    }
    view.unmount()
    expect(dustViewportHosts.present()).toBe(false)
    visibility.mockClear()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(visibility).not.toHaveBeenCalled()
  } finally {
    visibility.mockRestore()
  }
})

it('shares live slots and lens knots across the web, bodies and delayed launch flare', () => {
  const scene = {
    ...props.scene,
    neurons: [{ id: 'n1', name: 'sea', neuronType: 'semantic' as const, connectivity: 1 }],
    newNeuronIds: ['n1'],
  }
  const view = render(
    <DemoUniverseScene {...props} scene={scene} displayTime="2026-12-11T00:00:00Z" />,
  )
  const web = layer(LatentWebLayer)
  const bodies = layer(StarLayer)
  expect(web.firstNodeIndex).toBe(1)
  expect(web.positions).toBe(bodies.positions)
  expect(web.paletteVersion).toBe(bodies.paletteVersion)
  expect(layer(AwakenNeuron).field).toBe(web.web.knots)
  expect(layer(AwakenNeuron).newNeuronIds).toEqual([])
  const order = layers().map((child) => isValidElement(child) && child.type)
  const visible = [
    SkySphere,
    StarField,
    NebulaField,
    LatentWebLayer,
    CellStarLayer,
    StarLayer,
    FilamentLayer,
    GistGlowLayer,
    AwakenNeuron,
    PostFX,
  ]
  expect(order.filter((type) => visible.some((layerType) => layerType === type))).toEqual(visible)
  expect(order.at(-1)).toBe(PostFX)
  view.rerender(<DemoUniverseScene {...props} scene={scene} />)
  expect(layer(LatentWebLayer).web).toBe(web.web)
  expect(layer(AwakenNeuron).newNeuronIds).toEqual(['n1'])
})

describe('skip overview', () => {
  const viewport = { width: 390, height: 844 }
  const hudBands = { hudTop: 152, hudBottom: 710 }
  const hasControls = () =>
    layers().some((child) => isValidElement(child) && child.type === CameraControls)

  it('frames clear of the HUD before handing the same target to free controls', () => {
    const view = render(
      <DemoUniverseScene {...props} viewport={viewport} hudBands={hudBands} overviewHold />,
    )
    const framing = layer(UniverseFraming)
    expect(framing).toMatchObject({
      enabled: true,
      focusMemoryId: null,
      insets: { top: 176, bottom: 158, left: 24, right: 24 },
    })
    expect(hasControls()).toBe(false)
    framing.targetRef.current = [1, 2, 3]
    view.rerender(<DemoUniverseScene {...props} viewport={viewport} hudBands={hudBands} />)
    expect(layer(UniverseFraming).enabled).toBe(false)
    expect(layer(CameraControls).getInitialTarget?.()).toEqual([1, 2, 3])
  })

  it('keeps recall focus ahead of the overview and navigation', () => {
    render(
      <DemoUniverseScene
        {...props}
        viewport={viewport}
        hudBands={hudBands}
        overviewHold
        recallFocusId="memory"
      />,
    )
    expect(layer(UniverseFraming)).toMatchObject({
      enabled: true,
      focusMemoryId: 'memory',
      insets: { top: 96, bottom: 96 },
    })
    expect(hasControls()).toBe(false)
  })

  it('keeps the tutorial caption frame in the guided run', () => {
    const caption = { captionRoom: 'eyeline' as const, captionBandHeight: 108, viewport }
    render(<DemoUniverseScene {...props} {...caption} hudBands={hudBands} cameraFree={false} />)
    expect(layer(UniverseFraming)).toMatchObject({
      enabled: true,
      insets: { top: framingTopInset({ top: 96, ...caption }), bottom: 128 },
    })
    expect(hasControls()).toBe(false)
  })
})

describe('demo adaptive resolution', () => {
  it('renders only on a sustained step and retains the cap, camera and taste across clock updates', () => {
    const view = render(<DemoUniverseScene {...props} />)
    const element = view.container.querySelector('canvas')
    const sample = frameDriver(maxPixelRatio)
    const renders = vi.mocked(UniverseCanvas).mock.calls.length
    const apply = layer(AdaptiveDprLayer).onPixelRatio
    const target = layer(CameraControls).getInitialTarget
    const pump = layer(FrameTick).onFrame

    expect(canvas().dpr).toEqual([ADAPTIVE_DPR_FLOOR, maxPixelRatio])
    // A quarter-second stutter followed by recovery within the same window.
    expect(sample(32, 8)).toBe(maxPixelRatio)
    expect(sample(64, 64 * (windowSeconds - 0.25))).toBe(maxPixelRatio)
    expect(sample(32, 32 * windowSeconds - 1)).toBe(maxPixelRatio)
    expect(UniverseCanvas).toHaveBeenCalledTimes(renders)
    expect(sample(32, 1)).toBe(maxPixelRatio - step)
    expect(UniverseCanvas).toHaveBeenCalledTimes(renders + 1)

    const stepped = canvas().dpr
    view.rerender(<DemoUniverseScene {...props} displayTime="2026-12-11T00:00:00Z" />)
    expect(canvas().dpr).toBe(stepped)
    expect(layer(AdaptiveDprLayer).onPixelRatio).toBe(apply)
    expect(view.container.querySelector('canvas')).toBe(element)
    expect(layer(CameraControls).getInitialTarget).toBe(target)
    expect(layer(FrameTick).onFrame).toBe(pump)
    expect(layer(SkySphere).effect).toBe(props.taste.background)
    expect(layer(StarField).mote).toBe(props.taste.mote)
    expect(layers().at(-1)).toMatchObject({ type: PostFX })
    expect(sample(64)).toBe(maxPixelRatio)
  })

  it.each([1, 1.5, 2])('stays within the floor and the device cap at DPR %s', (device) => {
    render(<DemoUniverseScene {...props} cameraFree={false} />)
    const sample = frameDriver(device)
    const steps = (device - ADAPTIVE_DPR_FLOOR) / step
    for (let i = 1; i <= steps; i++) expect(sample(32)).toBe(device - step * i)
    expect(sample(32)).toBe(ADAPTIVE_DPR_FLOOR)
    for (let i = 1; i <= steps; i++) expect(sample(64)).toBe(ADAPTIVE_DPR_FLOOR + step * i)
    expect(sample(64)).toBe(device)
  })

  it('settles on the lower ratio after repeated direction changes', () => {
    render(<DemoUniverseScene {...props} />)
    const sample = frameDriver(maxPixelRatio)
    expect(sample(32)).toBe(maxPixelRatio - step)
    expect(sample(64)).toBe(maxPixelRatio)
    expect(sample(32)).toBe(maxPixelRatio - step)
    expect(sample(64)).toBe(maxPixelRatio - step)
    expect(sample(32)).toBe(maxPixelRatio - step)
  })
})
