// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { Component, StrictMode, type ReactNode } from 'react'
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
    }: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      gl: (props: Record<string, unknown>) => any
      frameloop: string
    }) => {
      const renderer = useRef<unknown>(null)
      if (!renderer.current) {
        glFactoryCalls.count += 1
        renderer.current = gl({})
      }
      // Scene children are deliberately dropped: R3F renders them through its own reconciler into
      // the three scene graph, never into the DOM.
      return <div data-testid="r3f-canvas" data-frameloop={frameloop} />
    },
  }
})

/** What an init can touch on the renderer: the backend it swaps on fallback, and the canvas. */
interface InitTarget {
  backend: Record<string, unknown>
  readonly domElement: HTMLCanvasElement
}

const disposeSpy = vi.hoisted(() => vi.fn())
const backend = vi.hoisted(() => ({
  devices: [] as Pick<WebGPURenderer, 'onDeviceLost'>[],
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
    constructor() {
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

  const scene = (
    <UniverseCanvas>
      <group />
    </UniverseCanvas>
  )
  const loss = {
    api: 'WebGPU',
    message: 'Adapter reset',
    reason: 'unknown',
    originalEvent: {},
  } as const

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
    ['rejects', false],
    ['resolves', true],
  ] as const)(
    'keeps a healthy replacement when a retired owner’s initialization %s late',
    async (_, succeeds) => {
      let settle!: () => void
      backend.init.mockImplementationOnce(
        () =>
          new Promise<undefined>((resolve, reject) => {
            settle = () =>
              succeeds ? resolve(undefined) : reject(new Error('Adapter unavailable'))
          }),
      )
      const original = render(scene)
      await act(async () => {})
      const retired = backend.devices.at(-1)!
      original.unmount()
      const replacement = render(scene)
      await act(async () => {
        vi.runAllTimers()
      })
      const healthy = backend.devices.at(-1)!
      await act(async () => settle())
      expect(retired.onDeviceLost).toBe(backend.loss)
      expect(disposeSpy.mock.contexts).toEqual(succeeds ? [retired] : [])
      expect(replacement.getByTestId('r3f-canvas').getAttribute('data-frameloop')).toBe('always')
      replacement.unmount()
      vi.runAllTimers()
      expect(disposeSpy.mock.contexts).toEqual(succeeds ? [retired, healthy] : [healthy])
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
