import { StrictMode, useState } from 'react'
import { act, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { dustRegistry } from './dust-registry.ts'
import { useDustSurface } from './use-dust-surface.ts'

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
})
