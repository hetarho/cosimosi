// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { Component, StrictMode, type CSSProperties, type ReactNode } from 'react'
import type { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

// R3F's real <Canvas> measures its container with react-use-measure and configures nothing while
// the box is 0×0 — which is every element in jsdom — so the `gl` factory would never run and the
// host's renderer ref would stay null. The stub stands in for exactly the two things R3F does that
// this host's lifecycle depends on: it asks for a renderer once, and it unmounts.
const glFactoryCalls = vi.hoisted(() => ({ count: 0 }))

vi.mock('@react-three/fiber', async () => {
  const { useRef } = await import('react')
  return {
    extend: () => undefined,
    Canvas: ({
      gl,
      frameloop,
      style,
    }: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      gl: (props: Record<string, unknown>) => any
      frameloop: string
      style?: CSSProperties
    }) => {
      const renderer = useRef<unknown>(null)
      if (!renderer.current) {
        glFactoryCalls.count += 1
        renderer.current = gl({})
      }
      // Scene children are deliberately dropped: R3F renders them through its own reconciler into
      // the three scene graph, never into the DOM.
      // R3F's wrapper sets `pointer-events: auto` inline and spreads the caller's style after it.
      return (
        <div
          data-testid="r3f-canvas"
          data-frameloop={frameloop}
          style={{ pointerEvents: 'auto', ...style }}
        />
      )
    },
  }
})

/** What an init can touch on the renderer: the backend it swaps on fallback, and the canvas. */
interface InitTarget {
  backend: Record<string, unknown>
  readonly domElement: HTMLCanvasElement
}

interface TestDevice extends Pick<WebGPURenderer, 'onDeviceLost' | 'setClearColor'> {
  readonly options: { forceWebGL: boolean; antialias: boolean }
  toneMapping: number
  toneMappingExposure: number
}

const disposeSpy = vi.hoisted(() => vi.fn())
const backend = vi.hoisted(() => ({
  devices: [] as TestDevice[],
  init: vi.fn<(renderer: InitTarget) => Promise<undefined>>(async () => undefined),
  loss: vi.fn<WebGPURenderer['onDeviceLost']>(),
}))

vi.mock('three/webgpu', () => {
  class WebGPURenderer {
    toneMapping = 0
    toneMappingExposure = 1
    setClearColor = vi.fn()
    onDeviceLost = backend.loss
    initialized = false
    // A backend acquires nothing until init: Three publishes these handles as it gets them.
    backend: Record<string, unknown> = { device: null, gl: null, _onContextLost: null }
    domElement = document.createElement('canvas')
    #init: Promise<void> | null = null
    readonly options: TestDevice['options']
    constructor(options: TestDevice['options']) {
      this.options = options
      backend.devices.push(this)
    }
    // Like Three, init settles once and every later call returns that same promise.
    init() {
      return (this.#init ??= backend.init(this).then(() => {
        this.initialized = true
      }))
    }
    async setAnimationLoop() {
      if (!this.initialized) await this.init()
    }
    // Like Three, dispose() also resets the animation loop. On a renderer whose init rejected that
    // awaits the rejection again and drops the promise, so the run fails on an unhandled rejection.
    dispose() {
      disposeSpy.call(this)
      void this.setAnimationLoop()
    }
  }
  return {
    WebGPURenderer,
    NoToneMapping: 0,
    LinearToneMapping: 1,
    ReinhardToneMapping: 2,
    CineonToneMapping: 3,
    ACESFilmicToneMapping: 4,
    AgXToneMapping: 6,
    NeutralToneMapping: 7,
  }
})

const { UniverseCanvas } = await import('./UniverseCanvas.tsx')
const { RenderTarget } = await vi.importActual<typeof import('three/webgpu')>('three/webgpu')

// Three caches the intermediate by destination. Use a real target for its texture ownership,
// resize and disposal events, without a graphics context.
function attachOutput(device: TestDevice) {
  const canvas = {}
  const target = Object.assign(new RenderTarget(), { isPostProcessingRenderTarget: true })
  const release = vi.spyOn(target.texture, 'dispose')
  const targets = new Map([[canvas, target]])
  const current = vi.fn(() => canvas)
  Object.assign(device, { _frameBufferTargets: targets, getCanvasTarget: current })
  return { canvas, target, targets, current, release }
}

// Stands in for a surface's recovery boundary: it records what reached it and offers a retry.
class Boundary extends Component<
  { children: ReactNode; onError: (error: unknown) => void },
  { failed: boolean }
> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error)
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <button type="button" onClick={() => this.setState({ failed: false })}>
        retry
      </button>
    )
  }
}

describe('UniverseCanvas (web) pointer input', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.runAllTimers()
    vi.useRealTimers()
    disposeSpy.mockClear()
    glFactoryCalls.count = 0
    backend.devices.length = 0
  })
  const wrapper = (node: ReactNode) => {
    const view = render(node)
    return view.getByTestId('r3f-canvas')
  }

  it('takes the pointer by default, as the universe, demo, empty sky and landing canvases do', () => {
    expect(wrapper(<UniverseCanvas>{null}</UniverseCanvas>).style.pointerEvents).toBe('auto')
    cleanup()
    // A transparent viewport canvas (login, signup, landing) keeps its input too.
    expect(wrapper(<UniverseCanvas transparent>{null}</UniverseCanvas>).style.pointerEvents).toBe(
      'auto',
    )
  })

  it('takes no pointer when passive, whatever its clear', () => {
    expect(wrapper(<UniverseCanvas passive>{null}</UniverseCanvas>).style.pointerEvents).toBe(
      'none',
    )
    cleanup()
    const transparent = wrapper(
      <UniverseCanvas transparent passive>
        {null}
      </UniverseCanvas>,
    )
    expect(transparent.style.pointerEvents).toBe('none')
    expect(transparent.style.background).toBe('transparent')
  })
})

describe('UniverseCanvas (web) device lifecycle', () => {
  beforeEach(() => {
    disposeSpy.mockClear()
    glFactoryCalls.count = 0
    backend.devices.length = 0
    backend.loss.mockClear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.runAllTimers()
    vi.useRealTimers()
  })

  it('disposes the WebGPURenderer exactly once on unmount', async () => {
    const view = render(
      <UniverseCanvas>
        <group />
      </UniverseCanvas>,
    )
    expect(glFactoryCalls.count).toBe(1)
    expect(disposeSpy).not.toHaveBeenCalled()

    await act(async () => {})
    view.unmount()
    // The dispose is deferred one macrotask so StrictMode's simulated unmount can cancel it.
    vi.runAllTimers()
    expect(disposeSpy).toHaveBeenCalledTimes(1)

    // A second flush must not find another device to release.
    vi.runAllTimers()
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })

  it('does not dispose across a re-render', async () => {
    const view = render(
      <UniverseCanvas>
        <group />
      </UniverseCanvas>,
    )
    await act(async () => {})
    view.rerender(
      <UniverseCanvas>
        <mesh />
      </UniverseCanvas>,
    )
    vi.runAllTimers()
    expect(disposeSpy).not.toHaveBeenCalled()
  })

  it('survives StrictMode double-invoke without disposing the live device', async () => {
    // StrictMode runs the mount effect, its cleanup, then the body again — one commit, one instance,
    // so the cleanup's scheduled dispose must be cancelled by the re-mount. It has to be: R3F keeps
    // its root's `state.gl` across the double-invoke, and re-`configure` skips the `gl` factory
    // whenever a renderer already exists, so a device released here is never replaced.
    const view = render(
      <StrictMode>
        <UniverseCanvas>
          <group />
        </UniverseCanvas>
      </StrictMode>,
    )
    vi.runAllTimers()
    expect(disposeSpy).not.toHaveBeenCalled()

    await act(async () => {})
    view.unmount()
    vi.runAllTimers()
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })

  const child = <group />
  const scene = <UniverseCanvas>{child}</UniverseCanvas>
  const loss = {
    api: 'WebGPU',
    message: 'Adapter reset',
    reason: 'unknown',
    originalEvent: {},
  } as const

  it('releases just the resized canvas output before its device, leaving a live sibling alone', async () => {
    const view = render(<StrictMode>{scene}</StrictMode>)
    const sibling = render(scene)
    await act(async () => {})
    const first = attachOutput(backend.devices[0]!)
    const other = attachOutput(backend.devices[1]!)
    first.targets.set(other.canvas, other.target)
    const targetDispose = vi.spyOn(first.target, 'dispose')

    first.target.setSize(640, 480)
    view.rerender(
      <StrictMode>
        <UniverseCanvas dpr={2} active={false}>
          {child}
        </UniverseCanvas>
      </StrictMode>,
    )
    vi.runAllTimers()
    expect(first.current).not.toHaveBeenCalled()
    expect(first.release).not.toHaveBeenCalled()
    expect(targetDispose).toHaveBeenCalledOnce()

    view.unmount()
    expect(first.release).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(first.release).toHaveBeenCalledOnce()
    expect(first.release).toHaveBeenCalledBefore(disposeSpy)
    expect(targetDispose).toHaveBeenCalledOnce()
    expect(other.release).not.toHaveBeenCalled()
    expect(disposeSpy.mock.contexts).toEqual([backend.devices[0]])
    sibling.unmount()
    vi.runAllTimers()
    expect(first.release).toHaveBeenCalledOnce()
    expect(other.release).toHaveBeenCalledOnce()
    expect(disposeSpy.mock.contexts).toEqual(backend.devices)
  })

  it.each([
    'post only',
    'incompatible map',
    'other target',
    'other texture',
    'wrong owner',
    'depth',
  ])('skips unrelated output on teardown (%s)', async (shape) => {
    const view = render(scene)
    await act(async () => {})
    const device = backend.devices[0]!
    const { targets, target, release } = attachOutput(device)
    if (shape === 'post only') targets.clear()
    if (shape === 'incompatible map') Object.assign(device, { _frameBufferTargets: {} })
    if (shape === 'other target') target.isPostProcessingRenderTarget = false
    if (shape === 'other texture') target.texture.isRenderTargetTexture = false
    if (shape === 'wrong owner') target.texture.renderTarget = new RenderTarget()
    if (shape === 'depth') Object.assign(target, { depthTexture: target.texture })
    view.unmount()
    vi.runAllTimers()
    expect(release).not.toHaveBeenCalled()
    expect(disposeSpy.mock.contexts).toEqual([device])
  })

  it('preserves a renderer teardown error even if the optional lookup fails', async () => {
    const view = render(scene)
    await act(async () => {})
    const device = backend.devices[0]!
    const { current, release } = attachOutput(device)
    current.mockImplementationOnce(() => {
      throw new Error('Missing canvas')
    })
    const failure = new Error('Renderer teardown failed')
    disposeSpy.mockImplementationOnce(() => {
      throw failure
    })
    view.unmount()
    expect(() => vi.runAllTimers()).toThrow(failure)
    expect(release).not.toHaveBeenCalled()
    expect(disposeSpy.mock.contexts).toEqual([device])
  })

  it('still tears down a lost device once when optional output cleanup fails', async () => {
    render(scene)
    await act(async () => {})
    const device = backend.devices[0]!
    const { release } = attachOutput(device)
    release.mockImplementationOnce(() => {
      throw new Error('Unavailable texture')
    })
    await expect(act(async () => device.onDeviceLost(loss))).rejects.toThrow('Adapter reset')
    vi.runAllTimers()
    expect(release).toHaveBeenCalledOnce()
    expect(disposeSpy.mock.contexts).toEqual([device])
  })

  it('updates the live clear RGB and alpha without disturbing a scene dim or replacing the device', async () => {
    const view = render(<UniverseCanvas clearColor={0x102030}>{child}</UniverseCanvas>)
    await act(async () => {})
    const device = backend.devices[0]!
    expect(device.setClearColor).toHaveBeenLastCalledWith(0x102030, 1)

    const settings = {
      forceWebGL: false,
      dpr: 1.25,
      fov: 44,
      far: 2400,
      toneMapping: 'linear',
      exposure: 0.8,
    } as const
    view.rerender(
      <UniverseCanvas {...settings} clearColor={0x203040}>
        {child}
      </UniverseCanvas>,
    )
    expect(device.setClearColor).toHaveBeenLastCalledWith(0x203040, 1)
    expect(device.toneMapping).toBe(1)
    expect(device.toneMappingExposure).toBe(0.8)

    // SceneExposure writes only when its scale changes. A clear update must leave that dim intact.
    device.toneMappingExposure = 0.4
    view.rerender(
      <UniverseCanvas {...settings} transparent clearColor={0x203040}>
        {child}
      </UniverseCanvas>,
    )
    expect(device.setClearColor).toHaveBeenLastCalledWith(0, 0)
    view.rerender(
      <UniverseCanvas {...settings} transparent clearColor={0x304050}>
        {child}
      </UniverseCanvas>,
    )
    expect(device.setClearColor).toHaveBeenLastCalledWith(0, 0)
    view.rerender(
      <UniverseCanvas {...settings} clearColor={0x304050}>
        {child}
      </UniverseCanvas>,
    )
    expect(device.setClearColor).toHaveBeenLastCalledWith(0x304050, 1)
    expect(device.toneMappingExposure).toBe(0.4)
    vi.runAllTimers()
    expect(backend.devices).toHaveLength(1)
    expect(disposeSpy).not.toHaveBeenCalled()
  })

  it('starts one fresh owner per backend switch, even in StrictMode with the same children', async () => {
    const host = (forceWebGL: boolean, active = true) => (
      <StrictMode>
        <UniverseCanvas forceWebGL={forceWebGL} active={active} clearColor={0x103060}>
          {child}
        </UniverseCanvas>
      </StrictMode>
    )
    const view = render(host(false))
    const loop = () => view.getByTestId('r3f-canvas').getAttribute('data-frameloop')
    await act(async () => {})
    const first = backend.devices[0]!
    const output = attachOutput(first)
    expect(loop()).toBe('always')
    view.rerender(host(true))
    expect(loop()).toBe('never')
    expect(disposeSpy).not.toHaveBeenCalled()
    await act(async () => first.onDeviceLost(loss))
    vi.runAllTimers()
    const forced = backend.devices[1]!
    expect(loop()).toBe('always')
    expect(disposeSpy.mock.contexts).toEqual([first])
    expect(output.release).toHaveBeenCalledOnce()
    expect(forced.setClearColor).toHaveBeenLastCalledWith(0x103060, 1)

    view.rerender(host(false, false))
    await act(async () => {})
    vi.runAllTimers()
    expect(loop()).toBe('never')
    expect(disposeSpy.mock.contexts).toEqual([first, forced])
    view.rerender(host(false))
    expect(loop()).toBe('always')
    expect(backend.devices.map((device) => device.options)).toEqual([
      { forceWebGL: false, antialias: false },
      { forceWebGL: true, antialias: false },
      { forceWebGL: false, antialias: false },
    ])
    view.unmount()
    vi.runAllTimers()
    expect(disposeSpy.mock.contexts).toEqual(backend.devices)
  })

  it('surfaces a live device loss after StrictMode remount and retains the engine notification', async () => {
    render(<StrictMode>{scene}</StrictMode>)
    await act(async () => {})
    const device = backend.devices.at(-1)!
    await expect(act(async () => device.onDeviceLost(loss))).rejects.toThrow('Adapter reset')
    expect(backend.loss).toHaveBeenCalledWith(loss)
    expect(backend.loss.mock.contexts.at(-1)).toBe(device)
    vi.runAllTimers()
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })

  it('surfaces a loss during initialization and releases once when initialization settles', async () => {
    let finish!: () => void
    backend.init.mockImplementationOnce(
      () =>
        new Promise<undefined>((resolve) => {
          finish = () => resolve(undefined)
        }),
    )
    render(scene)
    await act(async () => {})
    const device = backend.devices.at(-1)!
    await expect(act(async () => device.onDeviceLost(loss))).rejects.toThrow('Adapter reset')
    vi.runAllTimers()
    expect(disposeSpy).not.toHaveBeenCalled()
    await act(async () => finish())
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })

  it('routes a rejected initialization to the surface boundary once and retries on a fresh renderer', async () => {
    // React reports the boundary's caught error on the console; the boundary records it instead.
    const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    onTestFinished(() => reported.mockRestore())
    backend.init.mockRejectedValueOnce(new Error('Adapter unavailable'))
    const caught: unknown[] = []
    const view = render(<Boundary onError={(error) => caught.push(error)}>{scene}</Boundary>)
    await act(async () => {})
    const failed = backend.devices.at(-1)!
    expect(caught).toEqual([new Error('Adapter unavailable')])
    // The host hands loss reporting back to the engine and skips the engine's own teardown, which
    // an uninitialized renderer cannot run without rejecting again.
    expect(failed.onDeviceLost).toBe(backend.loss)
    vi.runAllTimers()
    expect(disposeSpy).not.toHaveBeenCalled()

    act(() => view.getByRole('button', { name: 'retry' }).click())
    await act(async () => {})
    const healthy = backend.devices.at(-1)!
    expect(healthy).not.toBe(failed)
    expect(view.getByTestId('r3f-canvas').getAttribute('data-frameloop')).toBe('always')
    view.unmount()
    vi.runAllTimers()
    expect(disposeSpy.mock.contexts).toEqual([healthy])
    expect(caught).toHaveLength(1)
  })

  it('releases what a rejected initialization acquired before it failed', async () => {
    const device = { destroy: vi.fn() }
    const onContextLost = vi.fn()
    let canvas!: HTMLCanvasElement
    // Like a browser, losing the context fires the canvas event.
    const loseContext = vi.fn(() => canvas.dispatchEvent(new Event('webglcontextlost')))
    backend.init.mockImplementationOnce(async (renderer) => {
      canvas = renderer.domElement
      // WebGPU got a device before failing. The WebGL2 fallback hooked context loss and got a
      // context, then failed as well, leaving itself as the renderer's backend.
      renderer.backend.device = device
      canvas.addEventListener('webglcontextlost', onContextLost)
      renderer.backend = {
        device: null,
        _onContextLost: onContextLost,
        gl: {
          getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null),
        },
      }
      throw new Error('Adapter unavailable')
    })
    render(scene)
    await expect(act(async () => {})).rejects.toThrow('Adapter unavailable')
    expect(device.destroy).toHaveBeenCalledOnce()
    expect(loseContext).toHaveBeenCalledOnce()
    expect(onContextLost).not.toHaveBeenCalled()
    expect(backend.loss).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(device.destroy).toHaveBeenCalledOnce()
    expect(disposeSpy).not.toHaveBeenCalled()
  })

  it.each([
    ['rejects after remount', false, false],
    ['resolves after remount', true, false],
    ['rejects after backend switch', false, true],
    ['resolves after backend switch', true, true],
  ] as const)(
    'keeps a healthy replacement when a retired owner’s initialization %s',
    async (_, succeeds, switchBackend) => {
      let settle!: () => void
      const destroy = vi.fn()
      backend.init.mockImplementationOnce((renderer) => {
        renderer.backend.device = { destroy }
        return new Promise<undefined>((resolve, reject) => {
          settle = () => (succeeds ? resolve(undefined) : reject(new Error('Adapter unavailable')))
        })
      })
      const original = render(scene)
      await act(async () => {})
      const retired = backend.devices.at(-1)!
      const output = attachOutput(retired)
      let replacement = original
      if (switchBackend) {
        original.rerender(<UniverseCanvas forceWebGL>{child}</UniverseCanvas>)
      } else {
        original.unmount()
        replacement = render(scene)
      }
      await act(async () => {
        vi.runAllTimers()
      })
      const healthy = backend.devices.at(-1)!
      expect(healthy).not.toBe(retired)
      await act(async () => retired.onDeviceLost(loss))
      expect(output.current).not.toHaveBeenCalled()
      await act(async () => settle())
      expect(output.release).toHaveBeenCalledTimes(succeeds ? 1 : 0)
      expect(retired.onDeviceLost).toBe(backend.loss)
      expect(disposeSpy.mock.contexts).toEqual(succeeds ? [retired] : [])
      expect(replacement.getByTestId('r3f-canvas').getAttribute('data-frameloop')).toBe('always')
      replacement.unmount()
      vi.runAllTimers()
      expect(disposeSpy.mock.contexts).toEqual(succeeds ? [retired, healthy] : [healthy])
      expect(destroy).toHaveBeenCalledTimes(succeeds ? 0 : 1)
    },
  )

  it('keeps a replacement alive when the retired renderer reports loss at or after disposal', async () => {
    const original = render(scene)
    await act(async () => {})
    const retired = backend.devices.at(-1)!
    const lateNotification = retired.onDeviceLost.bind(retired)
    disposeSpy.mockImplementationOnce(() => retired.onDeviceLost(loss))
    original.unmount()
    const replacement = render(scene)
    await act(async () => {
      vi.runAllTimers()
      lateNotification(loss)
    })
    expect(backend.loss).toHaveBeenCalledTimes(2)
    expect(disposeSpy).toHaveBeenCalledTimes(1)
    expect(replacement.getByTestId('r3f-canvas').getAttribute('data-frameloop')).toBe('always')
    replacement.unmount()
    vi.runAllTimers()
    expect(disposeSpy).toHaveBeenCalledTimes(2)
  })
})

describe('UniverseCanvas (web) active input', () => {
  beforeEach(() => {
    cleanup()
    disposeSpy.mockClear()
    glFactoryCalls.count = 0
  })

  // The host defers its dispose one macrotask; let it land before the next case clears the spy.
  afterEach(async () => {
    cleanup()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  const frameloop = (view: ReturnType<typeof render>) =>
    view.getByTestId('r3f-canvas').getAttribute('data-frameloop')

  it('renders nothing before init, then runs while active', async () => {
    const view = render(
      <UniverseCanvas>
        <group />
      </UniverseCanvas>,
    )
    expect(frameloop(view)).toBe('never')
    await act(async () => {})
    expect(frameloop(view)).toBe('always')
  })

  it('parks the loop while inactive and resumes on the same device', async () => {
    const view = render(
      <UniverseCanvas active={false}>
        <group />
      </UniverseCanvas>,
    )
    await act(async () => {})
    expect(frameloop(view)).toBe('never')

    view.rerender(
      <UniverseCanvas active>
        <group />
      </UniverseCanvas>,
    )
    expect(frameloop(view)).toBe('always')

    view.rerender(
      <UniverseCanvas active={false}>
        <group />
      </UniverseCanvas>,
    )
    expect(frameloop(view)).toBe('never')
    expect(glFactoryCalls.count).toBe(1)
    expect(disposeSpy).not.toHaveBeenCalled()
  })
})
