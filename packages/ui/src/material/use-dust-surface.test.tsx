import { StrictMode, useState } from 'react'
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { dustRegistry } from './dust-registry.ts'
import { useDustHostAnnouncement, useDustSurface } from './use-dust-surface.ts'

function Surface({ leaving = false }: { leaving?: boolean }) {
  const { register, material } = useDustSurface<HTMLDivElement>('panel', { leaving })
  return <div ref={register} data-dust={material} data-testid="surface" />
}

const flush = () => act(async () => {})

describe('useDustSurface', () => {
  it("registers once for the element's lifetime, through StrictMode's double effects", async () => {
    const before = dustRegistry.surfaces().length
    const view = render(
      <StrictMode>
        <Surface />
      </StrictMode>,
    )
    await flush()
    const added = dustRegistry.surfaces().slice(before)
    expect(added).toHaveLength(1)
    const [record] = added

    view.rerender(
      <StrictMode>
        <Surface leaving />
      </StrictMode>,
    )
    await flush()
    // The same registration, now leaving — not a second one.
    expect(dustRegistry.surfaces().slice(before)).toHaveLength(1)
    expect(dustRegistry.surfaces().slice(before)[0]?.id).toBe(record!.id)
    expect(record!.leaving).toBe(true)

    view.unmount()
    await flush()
    expect(dustRegistry.surfaces()).toHaveLength(before)
  })

  it('releases every subscription and claim as the same node switches material', async () => {
    const host = dustRegistry.attachHost()
    const before = dustRegistry.surfaces().length
    const subscribe = dustRegistry.subscribe
    const active = new Set<() => void>()
    const listener = vi.spyOn(dustRegistry, 'subscribe').mockImplementation((callback) => {
      active.add(callback)
      const stop = subscribe(callback)
      return () => {
        active.delete(callback)
        stop()
      }
    })
    function Toggle({ enabled }: { enabled: boolean }) {
      const { register, attributes } = useDustSurface<HTMLButtonElement>('button-outlined', {
        enabled,
      })
      return <button ref={register} {...attributes} type="button" />
    }
    const view = render(
      <StrictMode>
        <Toggle enabled={false} />
      </StrictMode>,
    )
    try {
      for (let i = 0; i < 12; i++) {
        view.rerender(
          <StrictMode>
            <Toggle enabled />
          </StrictMode>,
        )
        await flush()
        expect(active.size).toBe(1)
        const added = dustRegistry.surfaces().slice(before)
        expect(added).toHaveLength(1)
        const { id } = added[0]!
        await act(async () => host.claim(id, true))
        view.rerender(
          <StrictMode>
            <Toggle enabled={false} />
          </StrictMode>,
        )
        await flush()
        expect(active.size).toBe(0)
        expect(dustRegistry.drawn(id)).toBe(false)
        expect(dustRegistry.surfaces()).toHaveLength(before)
      }
    } finally {
      view.unmount()
      await flush()
      listener.mockRestore()
      host.release()
    }
    expect(active.size).toBe(0)
  })

  it('wears the canvas form from the first frame when a host exists', async () => {
    const host = dustRegistry.attachHost()
    try {
      const view = render(<Surface />)
      expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
      await flush()
      expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
      view.unmount()
      await flush()
    } finally {
      host.release()
    }
    const view = render(<Surface />)
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('starts in the canvas form when a canvas mounting in the same commit announces itself, even one rendered after it', async () => {
    // The announcement is a layout effect of a LATER sibling, so the surface has already rendered
    // as CSS once; it must be corrected before paint, not a frame after.
    function Canvas() {
      useDustHostAnnouncement()
      return null
    }
    const view = render(
      <>
        <Surface />
        <Canvas />
      </>,
    )
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
    await flush()
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')

    // The canvas goes before its renderer ever started: nothing is left waiting on it.
    view.rerender(
      <>
        <Surface />
      </>,
    )
    await flush()
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('stays whole in CSS when a host attaches after it has painted, and changes form only once that host draws it', async () => {
    const view = render(<Surface />)
    await flush()
    const element = view.getByTestId('surface')
    expect(element.getAttribute('data-dust')).toBe('css')

    let host: ReturnType<typeof dustRegistry.attachHost> | null = null
    await act(async () => {
      host = dustRegistry.attachHost()
    })
    expect(element.getAttribute('data-dust')).toBe('css')

    const record = dustRegistry.surfaces().at(-1)!
    expect(record.arrived).toBe(true)
    await act(async () => {
      host!.claim(record.id, true)
    })
    expect(element.getAttribute('data-dust')).toBe('canvas')
    await act(async () => {
      host!.release()
    })
    expect(element.getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('keeps its registration when the host remounts the element under the same hook', async () => {
    function Toggle() {
      const [key, setKey] = useState(0)
      const { register } = useDustSurface<HTMLDivElement>('toast')
      return (
        <>
          <div key={key} ref={register} />
          <button type="button" onClick={() => setKey((k) => k + 1)} />
        </>
      )
    }
    const before = dustRegistry.surfaces().length
    const view = render(<Toggle />)
    await flush()
    expect(dustRegistry.surfaces().length - before).toBe(1)
    await act(async () => {
      view.getByRole('button').click()
    })
    await flush()
    // A new element is a new surface; the old one is gone, never two at once.
    expect(dustRegistry.surfaces().length - before).toBe(1)
    view.unmount()
    await flush()
  })

  it('registers a control with its role as its tone, and follows the role without registering again', async () => {
    function Action({ tone }: { tone: 'primary' | 'danger' }) {
      const { register } = useDustSurface<HTMLButtonElement>('button-contained', { tone })
      return <button type="button" ref={register} />
    }
    const before = dustRegistry.surfaces().length
    const view = render(<Action tone="danger" />)
    await flush()
    const [record] = dustRegistry.surfaces().slice(before)
    expect(record?.tone).toBe('danger')
    view.rerender(<Action tone="primary" />)
    await flush()
    const after = dustRegistry.surfaces().slice(before)
    expect(after).toHaveLength(1)
    expect(after[0]?.id).toBe(record!.id)
    expect(after[0]?.tone).toBe('primary')
    view.unmount()
    await flush()
  })
})
