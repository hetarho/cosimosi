// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

import { Button, Card, dustRegistry } from '@cosimosi/ui'

import { attachDrawingHost, expectDustSeated, expectNoCardInDust } from './dust-host.ts'

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
})

describe('the drawing-host stand-in', () => {
  it('seats surfaces registered before and after it attached, and lets go on release', async () => {
    render(<Button variant="outlined">first</Button>)
    const release = attachDrawingHost()
    expect(dustRegistry.hosted()).toBe(true)
    render(
      <>
        <Button variant="outlined">second</Button>
        <Card>opaque</Card>
      </>,
    )
    await act(async () => {})
    for (const name of ['first', 'second']) {
      expect(screen.getByRole('button', { name }).getAttribute('data-dust')).toBe('canvas')
    }
    expect(() => expectDustSeated(document.body, 2)).not.toThrow()
    release()
    expect(dustRegistry.hosted()).toBe(false)
  })

  it('fails when a surface wears the CSS form or an opaque card carries a dust attribute', async () => {
    render(<Button variant="outlined">bare</Button>)
    await act(async () => {})
    // No host: the surface settles in its CSS form, which the helper must refuse.
    expect(() => expectDustSeated(document.body)).toThrow()
    const stray = document.createElement('div')
    stray.className = 'card-surface'
    stray.setAttribute('data-dust', 'canvas')
    document.body.append(stray)
    const release = attachDrawingHost()
    await act(async () => {})
    expect(() => expectDustSeated(document.body)).toThrow()
    release()
  })
})

describe('the nested-card guard', () => {
  it('makes expectDustSeated fail on a card-surface inside a seated dust surface', async () => {
    render(
      <Card variant="glass">
        <Card variant="solid">nested</Card>
      </Card>,
    )
    const release = attachDrawingHost()
    await act(async () => {})
    expect(() => expectDustSeated(document.body)).toThrow(/card-surface/)
    release()
  })

  it('lets expectDustSeated pass for a seated dust surface with no card inside', async () => {
    render(
      <>
        <Card variant="glass">face</Card>
        <Card variant="solid">beside</Card>
      </>,
    )
    const release = attachDrawingHost()
    await act(async () => {})
    expect(() => expectDustSeated(document.body)).not.toThrow()
    release()
  })

  it('fires on a card-surface inside a dust surface, however deep', () => {
    render(
      <Card variant="glass">
        <div>
          <Card variant="solid">nested</Card>
        </div>
      </Card>,
    )
    expect(() => expectNoCardInDust()).toThrow()
  })

  it('stays quiet for a card beside a dust surface and for a dust surface with no card', () => {
    render(
      <>
        <Card variant="glass">face</Card>
        <Card variant="solid">beside</Card>
      </>,
    )
    expect(() => expectNoCardInDust()).not.toThrow()
  })

  it('reads only the root it is given', () => {
    const { container } = render(<Card variant="solid">alone</Card>)
    expect(() => expectNoCardInDust(container)).not.toThrow()
  })
})
