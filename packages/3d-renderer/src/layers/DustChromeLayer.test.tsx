// @vitest-environment jsdom
import { StrictMode } from 'react'
import { cleanup, render } from '@testing-library/react'
import * as THREE from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DustChromeLayer, dustChromeStats } from './DustChromeLayer.tsx'
import { DUST_BODY_STRIDE, DUST_POINT_STRIDE, type DustChromeSurface } from './dust-chrome.ts'
import { PostFX } from './PostFX.tsx'
import { dustViewportHosts } from './dust-viewport-hosts.ts'

// Real simulation, scene, TSL graph and buffers. The host port and device submission are stubbed
// so the lifecycle can be exercised without a graphics context.
const canvas = vi.hoisted(() => ({
  scene: null as THREE.Scene | null,
  camera: null as THREE.Camera | null,
  passes: [] as { priority: number; frame: () => void }[],
  frameloop: 'always',
  frame: () => {},
  size: { width: 640, height: 480 },
  gl: {
    domElement: { getBoundingClientRect: vi.fn() },
    render: vi.fn<(scene: THREE.Scene, camera: THREE.Camera) => void>(),
    clear: vi.fn(),
    toneMapping: 4,
    outputColorSpace: 'srgb',
    autoClear: true,
  },
}))
vi.mock('@react-three/fiber', () => ({
  useThree: (select: (state: typeof canvas) => unknown) => select(canvas),
  useFrame: (frame: () => void, priority: number) => {
    canvas.passes.push({ priority, frame })
    canvas.frame = frame
  },
}))

beforeEach(() => {
  canvas.frameloop = 'always'
  canvas.scene = new THREE.Scene()
  canvas.camera = new THREE.PerspectiveCamera()
  canvas.passes = []
  canvas.gl.render.mockReset()
  canvas.gl.domElement.getBoundingClientRect.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function registry() {
  const button = {
    id: 1,
    kind: 'button-contained',
    primary: false,
    scrim: false,
    parentId: null,
    leaving: false,
    arrived: true,
    originId: null,
    tone: 'primary' as DustChromeSurface['tone'],
    measure: () => ({
      rect: { x: 100, y: 120, width: 120, height: 32, radii: [8, 8, 8, 8] },
      hovered: false,
      pressed: false,
      focused: false,
      disabled: false,
    }),
    report: vi.fn(),
  } satisfies DustChromeSurface
  const live: DustChromeSurface[] = [button]
  return {
    button,
    live,
    surfaces: () => live,
    attachHost: vi.fn(() => ({ claim: vi.fn(), release: vi.fn() })),
    palette: vi.fn(() => ({
      depth: '#010203',
      dust: ['#4466ee'],
      glint: '#ffffff',
      warning: '#ffaa33',
    })),
  }
}

function meshes() {
  const [scene, camera] = canvas.gl.render.mock.lastCall!
  expect(scene.children).toHaveLength(2)
  const [bodies, points] = scene.children as THREE.Mesh<
    THREE.InstancedBufferGeometry,
    THREE.NodeMaterial
  >[]
  return { scene, camera, bodies, points }
}

describe('DustChromeLayer', () => {
  it('submits the scene on every frame before overlaying dust when Fiber yields rendering', () => {
    const calls: string[] = []
    vi.spyOn(THREE.RenderPipeline.prototype, 'render').mockImplementation(() => {
      calls.push('sky')
    })
    canvas.gl.render.mockImplementation(() => {
      calls.push('dust')
    })
    render(
      <>
        <DustChromeLayer source={registry()} />
        <PostFX bloom={{ strength: 1, radius: 0.5, threshold: 1 }} />
      </>,
    )
    // Positive priorities disable Fiber's default render. Run only the registered passes.
    const passes = canvas.passes.sort((a, b) => a.priority - b.priority)
    expect(passes.map(({ priority }) => priority)).toEqual([1, 2])
    for (let i = 0; i < 3; i++) for (const pass of passes) pass.frame()
    expect(calls).toEqual(['sky', 'dust', 'sky', 'dust', 'sky', 'dust'])
  })

  it.each([true, false])(
    'builds the body and point shaders offline (forceWebGL %s)',
    (forceWebGL) => {
      render(<DustChromeLayer source={registry()} />)
      canvas.frame()
      const { scene, camera } = meshes()
      // The builders only need configuration. Never initialise a renderer, acquire a device or start
      // an animation loop (even renderer.dispose() would call setAnimationLoop on this Three release).
      const renderer = new THREE.WebGPURenderer({
        forceWebGL,
        canvas: document.createElement('canvas'),
      })
      const Builder = forceWebGL ? THREE.GLSLNodeBuilder : THREE.WGSLNodeBuilder
      for (const mesh of scene.children) {
        // Three's public typings omit the build step and generated sources.
        const builder = new Builder(mesh, renderer) as THREE.NodeBuilder & {
          scene: THREE.Scene
          camera: THREE.Camera
          build(): void
          vertexShader: string
          fragmentShader: string
        }
        builder.scene = scene
        builder.camera = camera
        builder.build()
        expect(builder.vertexShader).toContain(
          mesh.renderOrder === 0 ? 'dustBodyFalloff' : 'dustTint',
        )
        // The lift rides on the body's own quad.
        if (mesh.renderOrder === 0) expect(builder.vertexShader).toContain('dustBodyLift')
        expect(builder.fragmentShader).toContain('smoothstep')
      }
    },
  )

  it('uploads one live prefix per buffer and changes the point tint in place only when needed', () => {
    const source = registry()
    render(<DustChromeLayer source={source} />)
    canvas.frame()
    const { points, bodies } = meshes()
    expect(points.material.forceSinglePass).toBe(true)
    expect(bodies.material.forceSinglePass).toBe(true)
    const body = bodies.geometry
    const rect = body.getAttribute('dustBodyRect') as THREE.InterleavedBufferAttribute
    expect(rect.data).toBeInstanceOf(THREE.InstancedInterleavedBuffer)
    expect(rect.data.stride).toBe(DUST_BODY_STRIDE)
    expect(rect.data.updateRanges).toEqual([
      { start: 0, count: body.instanceCount * DUST_BODY_STRIDE },
    ])
    expect(body.getAttribute('dustBodyRim')).toBeUndefined()
    const falloff = body.getAttribute('dustBodyFalloff') as THREE.InterleavedBufferAttribute
    expect(falloff.data).toBe(rect.data)
    const lift = body.getAttribute('dustBodyLift') as THREE.InterleavedBufferAttribute
    expect(lift.data).toBe(rect.data)
    expect(lift.offset).toBe(falloff.offset + falloff.itemSize)
    expect(lift.offset + lift.itemSize).toBe(DUST_BODY_STRIDE)
    expect(rect.getX(0)).toBe(100)
    const coords = points.geometry.getAttribute('dustPoint') as THREE.InstancedBufferAttribute
    const tint = points.geometry.getAttribute('dustTint') as THREE.InstancedBufferAttribute
    const count = points.geometry.instanceCount
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(coords.count)
    const initialVersion = tint.version
    const initialTint = tint.array.slice(0, count * 3)
    for (let i = 0; i < 16; i++) canvas.frame()
    expect(coords.updateRanges).toEqual([{ start: 0, count: count * DUST_POINT_STRIDE }])
    expect(tint.version).toBe(initialVersion)
    expect(tint.usage).not.toBe(THREE.DynamicDrawUsage)
    source.button.tone = 'warning'
    canvas.frame()
    expect(tint.version).toBe(initialVersion + 1)
    expect(tint.updateRanges).toEqual([{ start: 0, count: count * 3 }])
    expect(tint.array.slice(0, count * 3)).not.toEqual(initialTint)
    const glow = points.geometry.getAttribute('dustGlow')
    const mote = glow.array.indexOf(0)
    expect(mote).toBeGreaterThanOrEqual(0)
    expect(mote).toBeLessThan(count)
    expect(tint.getX(mote)).toBeGreaterThan(tint.getZ(mote))
    expect(source.palette).toHaveBeenCalledTimes(1)
  })

  it('keeps the seat and the lift inside the two draws, and shows both from the first reduced-motion frame', () => {
    let clock = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const source = registry()
    source.button.arrived = false as true
    render(<DustChromeLayer source={source} reducedMotion />)
    canvas.frame()
    const { scene, points, bodies } = meshes()
    expect(scene.children.filter((child) => child instanceof THREE.Mesh)).toHaveLength(2)
    // One point attribute set: the seat needs no buffer of its own.
    expect(Object.keys(points.geometry.attributes).sort()).toEqual(
      ['dustGlow', 'dustPoint', 'dustSoft', 'dustTint', 'position'].sort(),
    )
    // The lift stands at full strength on the first frame, with the body.
    const lift = bodies.geometry.getAttribute('dustBodyLift') as THREE.InterleavedBufferAttribute
    expect(bodies.geometry.instanceCount).toBe(1)
    expect(lift.getX(0)).toBeGreaterThan(0)
    expect(lift.getZ(0)).toBeGreaterThan(0)
    // The points are at their seats from that frame and only fade in, the seat with each core;
    // once whole, every point that is drawn carries its seat.
    const coords = points.geometry.getAttribute('dustPoint') as THREE.InstancedBufferAttribute
    const seats = Array.from({ length: points.geometry.instanceCount }, (_, i) => [
      coords.getX(i),
      coords.getY(i),
    ])
    clock += 600
    canvas.frame()
    let drawn = 0
    for (let i = 0; i < seats.length; i++) {
      if (coords.getW(i) <= 0) continue
      drawn++
      expect([coords.getX(i), coords.getY(i)]).toEqual(seats[i])
    }
    expect(drawn).toBeGreaterThan(0)
    expect(meshes().scene.children).toHaveLength(2)
  })

  it('parks and resumes repeatedly with a single set of buffers and no dangling input listeners or hosts', () => {
    const on = vi.spyOn(window, 'addEventListener')
    const off = vi.spyOn(window, 'removeEventListener')
    const enter = vi.spyOn(document, 'addEventListener')
    const leave = vi.spyOn(document, 'removeEventListener')
    const source = registry()
    const layer = () => (
      <StrictMode>
        <DustChromeLayer source={source} coversViewport={false} />
      </StrictMode>
    )
    canvas.frameloop = 'never'
    const view = render(layer())
    canvas.frame()
    expect(source.attachHost).not.toHaveBeenCalled()
    expect(source.palette).not.toHaveBeenCalled()
    canvas.frameloop = 'always'
    view.rerender(layer())
    canvas.frame()
    const { scene, points, bodies } = meshes()
    const disposals = [points.geometry, points.material, bodies.geometry, bodies.material].map(
      (resource) => vi.spyOn(resource, 'dispose'),
    )
    for (let i = 0; i < 12; i++) {
      const calls = canvas.gl.render.mock.calls.length
      canvas.frameloop = 'never'
      view.rerender(layer())
      canvas.frame()
      expect(canvas.gl.render).toHaveBeenCalledTimes(calls)
      expect(source.attachHost.mock.results.at(-1)!.value.release).toHaveBeenCalledTimes(1)
      canvas.frameloop = 'always'
      view.rerender(layer())
      canvas.frame()
      expect(meshes().scene).toBe(scene)
    }
    expect(source.palette).toHaveBeenCalledTimes(1)
    for (const dispose of disposals) expect(dispose).not.toHaveBeenCalled()
    view.unmount()
    for (const dispose of disposals) expect(dispose).toHaveBeenCalledTimes(1)
    for (const { value } of source.attachHost.mock.results)
      expect(value.release).toHaveBeenCalledTimes(1)
    expect(scene.children).toHaveLength(0)
    for (const type of ['pointermove', 'pointerdown', 'blur']) {
      const bound = on.mock.calls.filter(([name]) => name === type).map(([, listener]) => listener)
      expect(bound.length).toBeGreaterThan(0)
      expect(
        off.mock.calls.filter(([name]) => name === type).map(([, listener]) => listener),
      ).toEqual(bound)
    }
    const bound = enter.mock.calls
      .filter(([name]) => name === 'pointerleave')
      .map(([, listener]) => listener)
    expect(bound.length).toBeGreaterThan(0)
    expect(
      leave.mock.calls.filter(([name]) => name === 'pointerleave').map(([, listener]) => listener),
    ).toEqual(bound)
  })

  it('attaches as a host that draws each face, and as one that leaves the face to the CSS when points only', () => {
    const source = registry()
    const view = render(<DustChromeLayer source={source} />)
    expect(source.attachHost).toHaveBeenCalledTimes(1)
    expect(source.attachHost).toHaveBeenLastCalledWith({ drawsFace: true })
    view.rerender(<DustChromeLayer source={source} pointsOnly />)
    expect(source.attachHost).toHaveBeenCalledTimes(2)
    expect(source.attachHost).toHaveBeenLastCalledWith({ drawsFace: false })
    expect(source.attachHost.mock.results[0]!.value.release).toHaveBeenCalledTimes(1)
    view.unmount()
    for (const { value } of source.attachHost.mock.results)
      expect(value.release).toHaveBeenCalledTimes(1)
  })

  it('drops a previous registry even if the next one recycles the same surface id', () => {
    const previous = registry()
    const next = registry()
    const view = render(<DustChromeLayer source={previous} />)
    canvas.frame()
    const { scene } = meshes()
    view.rerender(<DustChromeLayer source={next} />)
    canvas.frame()
    expect(previous.attachHost.mock.results[0]!.value.release).toHaveBeenCalledTimes(1)
    expect(scene.children).toHaveLength(0)
    expect(meshes().scene).not.toBe(scene)
    expect(previous.button.report).toHaveBeenCalledTimes(1)
    expect(next.button.report).toHaveBeenCalledTimes(1)
  })

  it('drains scatter before going idle, then skips all further measurement and uploads', () => {
    const source = registry()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
    render(<DustChromeLayer source={source} />)
    canvas.frame()
    source.live.length = 0
    clock.mockReturnValue(200)
    canvas.frame()
    expect(dustChromeStats.slots).toBeGreaterThan(0)
    clock.mockReturnValue(3000)
    canvas.frame()
    expect(dustChromeStats.slots).toBe(0)
    canvas.gl.domElement.getBoundingClientRect.mockClear()
    canvas.gl.render.mockClear()
    for (let i = 0; i < 10; i++) canvas.frame()
    expect(canvas.gl.domElement.getBoundingClientRect).not.toHaveBeenCalled()
    expect(canvas.gl.render).not.toHaveBeenCalled()
  })

  it('restores the shared renderer on a failed submission', () => {
    render(<DustChromeLayer source={registry()} />)
    canvas.gl.render.mockImplementationOnce(() => {
      expect(canvas.gl.autoClear).toBe(false)
      expect(canvas.gl.outputColorSpace).toBe(THREE.LinearSRGBColorSpace)
      expect(canvas.gl.toneMapping).toBe(THREE.NoToneMapping)
      throw new Error('submission failed')
    })
    expect(() => canvas.frame()).toThrow('submission failed')
    expect(canvas.gl).toMatchObject({ autoClear: true, outputColorSpace: 'srgb', toneMapping: 4 })
  })

  it('points only: draws no body, holds no viewport place, and a parked canvas steps nothing', () => {
    const source = registry()
    const view = render(<DustChromeLayer source={source} pointsOnly />)
    expect(dustViewportHosts.present()).toBe(false)
    // The canvas is this pass's alone, so each frame clears it before drawing.
    let clearedFirst = false
    canvas.gl.render.mockImplementationOnce(() => {
      clearedFirst = canvas.gl.autoClear
    })
    canvas.frame()
    expect(clearedFirst).toBe(true)
    expect(canvas.gl.autoClear).toBe(true)
    const { bodies, points } = meshes()
    expect(bodies.visible).toBe(false)
    expect(bodies.geometry.instanceCount).toBe(0)
    expect(points.visible).toBe(true)
    expect(dustChromeStats.bodies).toBe(0)

    // A hidden tab parks the canvas: the host lets go of the registry and no frame steps the sim.
    canvas.frameloop = 'never'
    view.rerender(<DustChromeLayer source={source} pointsOnly reducedMotion={false} />)
    const before = { ...dustChromeStats }
    const clock = vi.spyOn(performance, 'now').mockReturnValue(before.stepMs + 5000)
    canvas.gl.render.mockClear()
    canvas.frame()
    expect(dustChromeStats).toEqual(before)
    expect(canvas.gl.render).not.toHaveBeenCalled()
    clock.mockRestore()
  })

  it('a full viewport pass holds its place from mount, parked or not, and lets go on unmount', () => {
    canvas.frameloop = 'never'
    const view = render(<DustChromeLayer source={registry()} />)
    expect(dustViewportHosts.present()).toBe(true)
    view.unmount()
    expect(dustViewportHosts.present()).toBe(false)

    const specimen = render(<DustChromeLayer source={registry()} coversViewport={false} />)
    expect(dustViewportHosts.present()).toBe(false)
    specimen.unmount()
  })
})
