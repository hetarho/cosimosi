// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Component, useEffect, type ReactNode } from 'react'

import { Button, dustRegistry, tokens } from '@cosimosi/ui'

// The renderer cannot run in jsdom. The stub canvas reports its props, counts its disposals and can
// lose its device; the stub layer attaches to the registry while the canvas runs, as the real one
// does once its renderer is up, and claims (or declines) every surface it is handed.
const stub = vi.hoisted(() => ({
  dispose: vi.fn(),
  lose: false,
  claim: true,
  layerProps: null as Record<string, unknown> | null,
}))

vi.mock('@cosimosi/3d-renderer', async () => {
  const { createContext, useContext } = await import('react')
  const { dustViewportHosts } =
    await import('../../../../../../packages/3d-renderer/src/layers/dust-viewport-hosts.ts')
  const Running = createContext(true)
  return {
    dustViewportHosts,
    UniverseCanvas: ({
      active = true,
      transparent,
      children,
    }: {
      active?: boolean
      transparent?: boolean
      children: ReactNode
    }) => {
      useEffect(() => () => stub.dispose(), [])
      if (stub.lose) throw new Error('webgpu device lost: test')
      return (
        <div
          data-testid="dust-canvas"
          data-active={String(active)}
          data-transparent={String(transparent)}
        >
          <Running.Provider value={active}>{children}</Running.Provider>
        </div>
      )
    },
    DustChromeLayer: (props: {
      source: typeof dustRegistry
      pointsOnly?: boolean
      reducedMotion?: boolean
    }) => {
      stub.layerProps = props
      const running = useContext(Running)
      // A passive effect: a real renderer starts after the commit that announced it. It attaches
      // as the real layer does, leaving each face to the CSS when it draws points alone.
      useEffect(() => {
        if (!running) return
        const host = props.source.attachHost({ drawsFace: !props.pointsOnly })
        const answer = () => {
          for (const surface of props.source.surfaces()) host.claim(surface.id, stub.claim)
        }
        answer()
        // A host answers on its next frame, never inside the registry's own notification.
        const stop = dustRegistry.subscribe(() => queueMicrotask(answer))
        return () => {
          stop()
          host.release()
        }
      }, [props.source, props.pointsOnly, running])
      return null
    },
  }
})

vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: class extends Component<
    { children: ReactNode; fallback: ReactNode },
    { failed: boolean }
  > {
    state = { failed: false }
    static getDerivedStateFromError() {
      return { failed: true }
    }
    render() {
      return this.state.failed ? this.props.fallback : this.props.children
    }
  },
}))

const { DustChromeHost } = await import('./DustChromeHost.tsx')
const { dustViewportHosts } = await import('@cosimosi/3d-renderer')

let visibility: DocumentVisibilityState = 'visible'
const canDraw = () => true

beforeEach(() => {
  stub.dispose.mockClear()
  stub.lose = false
  stub.claim = true
  stub.layerProps = null
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const host = () => document.querySelector<HTMLElement>('[data-dust-host="shared"]')

describe('DustChromeHost', () => {
  it('mounts one transparent, points-only canvas fixed over the viewport when no host is there', () => {
    render(<DustChromeHost canDraw={canDraw} />)
    const element = host()
    expect(element).not.toBeNull()
    expect(element!.hasAttribute('inert')).toBe(true)
    expect(element!.className.split(' ')).toEqual(
      expect.arrayContaining([
        'pointer-events-none',
        '**:pointer-events-none!',
        'fixed',
        'inset-0',
      ]),
    )
    // Stacked from the z tokens: one step above a dialog, under the guide and every toast.
    expect(element!.className).toContain('z-[calc(var(--z-modal)_+_1)]')
    expect(Number(tokens.z.modal) + 1).toBeLessThan(Number(tokens.z.guide))
    expect(Number(tokens.z.guide)).toBeLessThan(Number(tokens.z.toast))
    expect(screen.getByTestId('dust-canvas').getAttribute('data-transparent')).toBe('true')
    expect(stub.layerProps).toMatchObject({ source: dustRegistry, pointsOnly: true })
  })

  it('renders nothing while a viewport host is announced, attached or mounted', () => {
    const withdraw = dustRegistry.announceHost()
    const view = render(<DustChromeHost canDraw={canDraw} />)
    expect(host()).toBeNull()
    act(() => withdraw())
    expect(host()).not.toBeNull()
    view.unmount()

    const attached = dustRegistry.attachHost()
    const again = render(<DustChromeHost canDraw={canDraw} />)
    expect(host()).toBeNull()
    act(() => attached.release())
    expect(host()).not.toBeNull()

    // A viewport canvas arriving later takes the page back from the shared host.
    stub.dispose.mockClear()
    let release = () => {}
    act(() => {
      release = dustViewportHosts.hold()
    })
    expect(host()).toBeNull()
    expect(stub.dispose).toHaveBeenCalledTimes(1)
    act(() => release())
    expect(host()).not.toBeNull()
    again.unmount()
  })

  it('renders nothing where the browser has no WebGPU and no WebGL2', () => {
    render(<DustChromeHost canDraw={() => false} />)
    expect(host()).toBeNull()
  })

  it('disposes the canvas once on unmount and leaves no listener or timer behind', () => {
    vi.useFakeTimers()
    const added = new Map<EventTarget, number>()
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target)
      const remove = target.removeEventListener.bind(target)
      vi.spyOn(target, 'addEventListener').mockImplementation((...args) => {
        added.set(target, (added.get(target) ?? 0) + 1)
        add(...args)
      })
      vi.spyOn(target, 'removeEventListener').mockImplementation((...args) => {
        added.set(target, (added.get(target) ?? 0) - 1)
        remove(...args)
      })
    }
    const timers = vi.getTimerCount()
    const view = render(<DustChromeHost canDraw={canDraw} />)
    expect(host()).not.toBeNull()
    view.unmount()
    expect(stub.dispose).toHaveBeenCalledTimes(1)
    expect([...added.values()].every((count) => count === 0)).toBe(true)
    expect(vi.getTimerCount()).toBe(timers)
  })

  it('parks the canvas while the document is hidden', () => {
    render(<DustChromeHost canDraw={canDraw} />)
    const active = () => screen.getByTestId('dust-canvas').getAttribute('data-active')
    expect(active()).toBe('true')
    act(() => {
      visibility = 'hidden'
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(active()).toBe('false')
    // Parked, the canvas is no host: nothing waits on it.
    expect(dustRegistry.hosted()).toBe(false)
  })

  it('attaches as a host that draws no face, so every surface it holds keeps its CSS face', async () => {
    const attach = vi.spyOn(dustRegistry, 'attachHost')
    render(
      <>
        <Button>go</Button>
        <DustChromeHost canDraw={canDraw} />
      </>,
    )
    await act(async () => {})
    expect(stub.layerProps).toMatchObject({ pointsOnly: true })
    expect(attach).toHaveBeenCalledWith({ drawsFace: false })
    const button = screen.getByRole('button', { name: 'go' })
    expect(button.getAttribute('data-dust')).toBe('canvas')
    expect(button.getAttribute('data-dust-face')).toBe('css')
  })

  it('hands every surface its CSS form when the device is lost, without an exception', async () => {
    const view = render(
      <>
        <Button>go</Button>
        <DustChromeHost canDraw={canDraw} />
      </>,
    )
    // A surface registers once the commit's attaches have landed.
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'go' }).getAttribute('data-dust')).toBe('canvas')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stub.lose = true
    expect(() =>
      view.rerender(
        <>
          <Button>go</Button>
          <DustChromeHost canDraw={() => true} />
        </>,
      ),
    ).not.toThrow()
    expect(dustRegistry.hosted()).toBe(false)
    expect(screen.getByRole('button', { name: 'go' }).getAttribute('data-dust')).toBe('css')
    expect(screen.getByRole('button', { name: 'go' }).hasAttribute('data-dust-face')).toBe(false)
  })
})
