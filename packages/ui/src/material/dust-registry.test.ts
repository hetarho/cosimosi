import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  COVER_TOLERANCE_PX,
  DUST_ANNOUNCE_GRACE_MS,
  DUST_COVERED_ATTRIBUTE,
  DUST_CONTENT_PROPERTY,
  DUST_CUE_GRACE_MS,
  DUST_FACE_ATTRIBUTE,
  DUST_HANDOFF_WINDOW_MS,
  DUST_PHASE_ATTRIBUTE,
  DUST_VERDICT_GRACE_MS,
  createDustRegistry,
  dustCovered,
  dustRegistry,
  type DustCoverTarget,
  type DustCoverer,
} from './dust-registry.ts'
import { useDustSurface } from './use-dust-surface.ts'

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

/** jsdom lays nothing out, so a box has to be given to an element. */
function boxed(tag = 'div'): HTMLElement {
  const element = document.createElement(tag)
  element.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 40 }) as DOMRect
  document.body.append(element)
  return element
}

describe('dust registry', () => {
  it('lists a surface while it is added, flags its leave, and drops it on remove', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    document.body.append(element)
    const handle = registry.add(element, 'panel', { scrim: true, primary: false })
    const [record] = registry.surfaces()
    expect(record?.kind).toBe('panel')
    expect(record?.scrim).toBe(true)
    expect(record?.leaving).toBe(false)

    handle.setLeaving(true)
    expect(registry.surfaces()[0]?.leaving).toBe(true)
    handle.setLeaving(false)
    expect(registry.surfaces()[0]?.leaving).toBe(false)

    handle.remove()
    expect(registry.surfaces()).toEqual([])
    element.remove()
  })

  it('stops the verdict clock once a claimed surface is still gathering past the deadline', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const host = registry.attachHost()
    const handle = registry.add(boxed(), 'panel', { scrim: true })
    host.claim(handle.id, true)
    vi.advanceTimersByTime(DUST_VERDICT_GRACE_MS + 5)
    expect(registry.material(handle.id)).toBe('canvas')
    expect(registry.surfaces()[0]?.arrived).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    // Later unclaimed controls still have their own bounded wait.
    const second = registry.add(boxed(), 'field')
    vi.advanceTimersByTime(DUST_VERDICT_GRACE_MS + 5)
    expect(registry.material(second.id)).toBe('css')
    expect(vi.getTimerCount()).toBe(0)
    handle.remove()
    second.remove()
    host.release()
  })

  it('balances host claims, press listeners and timers across repeated modal cycles', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const mount = vi.spyOn(document, 'addEventListener')
    const unmount = vi.spyOn(document, 'removeEventListener')
    try {
      for (let i = 0; i < 50; i++) {
        const withdraw = registry.announceHost()
        const panel = registry.add(boxed(), 'panel', { scrim: true })
        const host = registry.attachHost()
        const field = registry.add(boxed('input'), 'field')
        host.claim(panel.id, true)
        host.claim(field.id, true)
        const frame = registry.surfaces()
        expect(registry.surfaces()).toBe(frame)
        expect(frame).toHaveLength(2)
        panel.remove()
        field.remove()
        host.claim(panel.id, true)
        expect(registry.drawn(panel.id)).toBe(false)
        host.release()
        withdraw()
        expect(registry.hosted()).toBe(false)
        expect(registry.surfaces()).toHaveLength(0)
        expect(vi.getTimerCount()).toBe(0)
      }
      expect(mount.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(50)
      expect(unmount.mock.calls).toEqual(mount.mock.calls)
    } finally {
      mount.mockRestore()
      unmount.mockRestore()
    }
  })

  it('invalidates the parent only when registration membership changes', () => {
    const registry = createDustRegistry()
    const element = boxed()
    const child = boxed('button')
    element.append(child)
    const button = registry.add(child, 'button-contained')
    const record = registry.surfaces()[0]!
    record.measure()
    expect(record.parentId).toBeNull()
    const parent = registry.add(element, 'panel')
    record.measure()
    expect(record.parentId).toBe(parent.id)
    parent.remove()
    record.measure()
    expect(record.parentId).toBeNull()
    button.remove()
  })

  it('paints the css form when nobody is there to draw it, and from then on has arrived', () => {
    const registry = createDustRegistry()
    const handle = registry.add(boxed(), 'toast')
    expect(registry.hosted()).toBe(false)
    expect(registry.provisional()).toBe('css')
    expect(registry.material(handle.id)).toBe('css')
    expect(registry.surfaces()[0]?.arrived).toBe(true)
  })

  it('never takes a surface that is already on screen away from its css form until a host draws it, and then hands it over as arrived', () => {
    const registry = createDustRegistry()
    const handle = registry.add(boxed(), 'panel')
    const [record] = registry.surfaces()

    // A host attaching says nothing about this surface yet: it stays whole, in CSS. (Going to
    // the canvas form here is what blanked every surface on a page with a parked canvas.)
    const host = registry.attachHost()
    expect(registry.material(handle.id)).toBe('css')
    expect(registry.drawn(handle.id)).toBe(false)

    // Drawn: the canvas form, and the record tells the host to seat it rather than gather it.
    host.claim(handle.id, true)
    expect(registry.material(handle.id)).toBe('canvas')
    expect(registry.drawn(handle.id)).toBe(true)
    expect(record?.arrived).toBe(true)

    // Declined, or the host gone: whole again in CSS at once, with nothing to wait for.
    host.claim(handle.id, false)
    expect(registry.material(handle.id)).toBe('css')
    host.claim(handle.id, true)
    host.release()
    expect(registry.hosted()).toBe(false)
    expect(registry.material(handle.id)).toBe('css')
    expect(record?.arrived).toBe(true)
  })

  it('holds a new surface in the canvas form, unseen, while a running host has yet to answer', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const host = registry.attachHost()
    expect(registry.provisional()).toBe('canvas')
    let changes = 0
    const stop = registry.subscribe(() => changes++)

    const taken = registry.add(boxed(), 'toast')
    expect(registry.material(taken.id)).toBe('canvas')
    expect(registry.surfaces()[0]?.arrived).toBe(false)
    host.claim(taken.id, true)
    expect(registry.material(taken.id)).toBe('canvas')
    // The same word twice changes nothing.
    const before = changes
    host.claim(taken.id, true)
    expect(changes).toBe(before)
    // Gathering is not arriving; settled is.
    const [record] = registry.surfaces()
    record!.report({ phase: 'gathering', gather: 0.5, content: 0 })
    expect(record!.arrived).toBe(false)
    record!.report({ phase: 'settled', gather: 1, content: 1 })
    expect(record!.arrived).toBe(true)

    // Declined (outside the canvas): CSS, once every host has declined.
    const second = registry.attachHost()
    const declined = registry.add(boxed(), 'toast')
    host.claim(declined.id, false)
    expect(registry.material(declined.id)).toBe('canvas')
    second.claim(declined.id, false)
    expect(registry.material(declined.id)).toBe('css')

    // Unanswered: a host that is stalled does not keep a surface unseen past the grace.
    const stalled = registry.add(boxed(), 'toast')
    vi.advanceTimersByTime(DUST_VERDICT_GRACE_MS - 20)
    expect(registry.material(stalled.id)).toBe('canvas')
    vi.advanceTimersByTime(40)
    expect(registry.material(stalled.id)).toBe('css')
    // …and when the host does get to it, it is an arrived surface, not one to gather.
    const stalledRecord = registry.surfaces().find((s) => s.id === stalled.id)
    host.claim(stalled.id, true)
    expect(registry.material(stalled.id)).toBe('canvas')
    expect(stalledRecord?.arrived).toBe(true)
    stop()
    host.release()
    second.release()
  })

  it('waits for an announced host, and gives up on one that never starts', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const early = registry.add(boxed(), 'panel')
    const withdraw = registry.announceHost()
    expect(registry.provisional()).toBe('canvas')
    // What was on screen before the announcement is not taken back.
    expect(registry.material(early.id)).toBe('css')

    const waiting = registry.add(boxed(), 'panel')
    expect(registry.material(waiting.id)).toBe('canvas')
    // The renderer comes up: the announcement is spent, and the surface waits on the host's word.
    vi.advanceTimersByTime(DUST_ANNOUNCE_GRACE_MS - 100)
    expect(registry.material(waiting.id)).toBe('canvas')
    const host = registry.attachHost()
    vi.advanceTimersByTime(200)
    expect(registry.material(waiting.id)).toBe('canvas')
    host.claim(waiting.id, true)
    expect(registry.surfaces().find((s) => s.id === waiting.id)?.arrived).toBe(false)
    host.release()
    withdraw()

    // Announced, never started: the surface stops waiting when the grace runs out.
    registry.announceHost()
    const stranded = registry.add(boxed(), 'panel')
    expect(registry.material(stranded.id)).toBe('canvas')
    vi.advanceTimersByTime(DUST_ANNOUNCE_GRACE_MS + 10)
    expect(registry.material(stranded.id)).toBe('css')
    expect(registry.provisional()).toBe('css')

    // Announced and withdrawn (the canvas unmounted before it started): the same, at once.
    const stopAnnouncing = registry.announceHost()
    const orphan = registry.add(boxed(), 'panel')
    expect(registry.material(orphan.id)).toBe('canvas')
    stopAnnouncing()
    expect(registry.material(orphan.id)).toBe('css')
  })

  it('keeps a surface that is out of sight as the canvas\u2019s, so it gathers when it comes back instead of flashing whole', () => {
    const registry = createDustRegistry()
    const element = boxed('button')
    const handle = registry.add(element, 'button-outlined')
    const host = registry.attachHost()
    const [record] = registry.surfaces()
    host.claim(handle.id, true)
    record!.report({ phase: 'settled', gather: 1, content: 1 })

    // Hidden: no box, so no verdict stands, and it is no longer something the viewer has seen.
    element.style.visibility = 'hidden'
    element.checkVisibility = () => false
    expect(record!.measure()).toBeNull()
    expect(registry.drawn(handle.id)).toBe(false)
    expect(registry.material(handle.id)).toBe('canvas')
    expect(record!.arrived).toBe(false)
    // Its content is reset, so the frame it comes back on shows nothing ahead of its dust.
    expect(element.style.getPropertyValue(DUST_CONTENT_PROPERTY)).toBe('0')
    expect(element.getAttribute(DUST_PHASE_ATTRIBUTE)).toBe('scattered')

    // Back: still the canvas form, still not arrived — the host gathers it.
    element.checkVisibility = () => true
    expect(record!.measure()).not.toBeNull()
    expect(registry.material(handle.id)).toBe('canvas')
    expect(record!.arrived).toBe(false)

    // With no host left there is nothing to wait for: it is whole in CSS.
    element.checkVisibility = () => false
    record!.measure()
    host.release()
    expect(registry.material(handle.id)).toBe('css')
  })

  it('leaves an inert surface in its css form: it is on screen and readable, just not actionable', () => {
    const registry = createDustRegistry()
    const host = registry.attachHost()
    const element = boxed()
    const handle = registry.add(element, 'panel')
    expect(registry.material(handle.id)).toBe('canvas')
    element.setAttribute('inert', '')
    expect(registry.surfaces()[0]?.measure()).toBeNull()
    expect(registry.material(handle.id)).toBe('css')
    expect(registry.surfaces()[0]?.arrived).toBe(true)
    host.release()
  })

  it('remembers the surface a press landed on as the origin of what comes up within a moment of it', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const host = registry.attachHost()
    const panel = boxed()
    const label = document.createElement('span')
    panel.append(label)
    const pressed = registry.add(panel, 'panel')
    expect(registry.surfaces()[0]?.originId).toBeNull()

    // The press lands on something inside the surface; the surface is the origin.
    label.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const brought = registry.add(boxed('button'), 'button-outlined')
    expect(registry.surfaces().find((s) => s.id === brought.id)?.originId).toBe(pressed.id)

    // A keyboard press arrives as a click alone.
    vi.advanceTimersByTime(DUST_HANDOFF_WINDOW_MS + 50)
    const unrelated = registry.add(boxed('button'), 'button-outlined')
    expect(registry.surfaces().find((s) => s.id === unrelated.id)?.originId).toBeNull()
    label.dispatchEvent(new Event('click', { bubbles: true }))
    const byKeyboard = registry.add(boxed('button'), 'button-outlined')
    expect(registry.surfaces().find((s) => s.id === byKeyboard.id)?.originId).toBe(pressed.id)

    // A surface that was out of sight and comes back on the press arrives from it as well.
    const hidden = boxed('button')
    hidden.checkVisibility = () => false
    const returning = registry.add(hidden, 'button-outlined')
    const record = registry.surfaces().find((s) => s.id === returning.id)!
    record.measure()
    vi.advanceTimersByTime(DUST_HANDOFF_WINDOW_MS + 50)
    label.dispatchEvent(new Event('click', { bubbles: true }))
    hidden.checkVisibility = () => true
    record.measure()
    expect(record.originId).toBe(pressed.id)

    // A press on nothing registered is no origin, and a surface is never its own.
    document.body.dispatchEvent(new Event('click', { bubbles: true }))
    const after = registry.add(boxed('button'), 'button-outlined')
    expect(registry.surfaces().find((s) => s.id === after.id)?.originId).toBeNull()
    host.release()
  })

  it('measures a detached or hidden element as nothing, and resolves the surface it sits inside', () => {
    const registry = createDustRegistry()
    const loose = document.createElement('div')
    registry.add(loose, 'tooltip')
    expect(registry.surfaces()[0]?.measure()).toBeNull()

    const parent = document.createElement('div')
    const child = document.createElement('button')
    parent.append(child)
    document.body.append(parent)
    const inner = registry.add(child, 'button-contained', { primary: true })
    const outer = registry.add(parent, 'panel', { scrim: true })
    child.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 40 }) as DOMRect
    const measured = registry.surfaces().find((s) => s.id === inner.id)!
    expect(measured.measure()?.rect).toMatchObject({ x: 10, y: 20, width: 100, height: 40 })
    expect(measured.parentId).toBe(outer.id)
    expect(measured.primary).toBe(true)

    parent.setAttribute('inert', '')
    expect(measured.measure()).toBeNull()
    parent.remove()
  })

  it('waits far longer for a host\u2019s word on a cue than on a surface, and reads a cue as a box and a pulse', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const host = registry.attachHost()
    const element = boxed()
    const queried = vi.spyOn(element, 'matches')
    const cue = registry.add(element, 'cue', { pulseMs: 1800 })
    const record = registry.surfaces().find((s) => s.id === cue.id)!
    expect(record.kind).toBe('cue')
    expect(record.pulseMs).toBe(1800)
    // It takes no pointer and no focus, so there is no state to ask the element for.
    expect(record.measure()).toMatchObject({
      rect: { x: 10, y: 20, width: 100, height: 40 },
      hovered: false,
      pressed: false,
      focused: false,
      disabled: false,
    })
    expect(queried).not.toHaveBeenCalled()

    // A host stalled on a long frame is waited for: the ring a cue\u2019s CSS form draws would
    // otherwise paint whole round a control that is still coming together.
    vi.advanceTimersByTime(DUST_VERDICT_GRACE_MS + 40)
    expect(registry.material(cue.id)).toBe('canvas')
    vi.advanceTimersByTime(DUST_CUE_GRACE_MS)
    expect(registry.material(cue.id)).toBe('css')

    // A host with nothing for it to circle says so, and the ring is there at once.
    const other = registry.add(boxed(), 'cue')
    expect(registry.surfaces().find((s) => s.id === other.id)?.pulseMs).toBeNull()
    host.claim(other.id, false)
    expect(registry.material(other.id)).toBe('css')
    host.release()
  })

  it('reads a control as held from its ARIA state, and spends no read on a surface that cannot be held', () => {
    const registry = createDustRegistry()
    const heldOf = (kind: 'button-outlined' | 'button-contained' | 'field', attrs: object) => {
      const element = boxed('button')
      for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value))
      const handle = registry.add(element, kind)
      const record = registry.surfaces().find((s) => s.id === handle.id)!
      const held = record.measure()?.held
      handle.remove()
      return held
    }
    for (const attrs of [
      { 'aria-pressed': 'true' },
      { 'aria-selected': 'true' },
      { 'aria-checked': 'true' },
      { 'aria-current': 'page' },
      { 'aria-current': 'true' },
      { 'aria-current': 'step' },
    ]) {
      expect(heldOf('button-outlined', attrs)).toBe(true)
      expect(heldOf('button-contained', attrs)).toBe(true)
      expect(heldOf('field', attrs)).toBe(true)
    }
    for (const attrs of [
      {},
      { 'aria-pressed': 'false' },
      { 'aria-selected': 'false' },
      { 'aria-checked': 'false' },
      { 'aria-checked': 'mixed' },
      { 'aria-current': 'false' },
    ]) {
      expect(heldOf('button-outlined', attrs)).toBe(false)
    }

    // A passive surface carrying the same state is not a control: it is not held, and the
    // measure never asks the element about it.
    for (const kind of ['panel', 'popover', 'toast', 'tooltip', 'cue'] as const) {
      const element = boxed()
      element.setAttribute('aria-pressed', 'true')
      element.setAttribute('aria-current', 'page')
      const matched = vi.spyOn(element, 'matches')
      const read = vi.spyOn(element, 'getAttribute')
      const handle = registry.add(element, kind)
      const record = registry.surfaces().find((s) => s.id === handle.id)!
      expect(record.measure()?.held).toBe(false)
      const asked = [...matched.mock.calls, ...read.mock.calls].map(([query]) => String(query))
      expect(
        asked.filter((query) => /aria-(pressed|selected|checked|current)/.test(query)),
      ).toEqual([])
      handle.remove()
    }
  })

  it('reports a text control as focused for keyboard focus alone, and every other kind as before', () => {
    const registry = createDustRegistry()
    /** jsdom has no input modality, so what `:focus-visible` and `:focus-within` answer is set
     *  here: a pointer press leaves DOM focus on the button (within, not visible). */
    const control = (
      tag: string,
      state: { visible?: boolean; within?: boolean; hover?: boolean },
    ) => {
      const element = boxed(tag)
      vi.spyOn(element, 'matches').mockImplementation((query: string) =>
        query.split(',').some((part) => {
          const selector = part.trim()
          return (
            (selector === ':focus-visible' && !!state.visible) ||
            (selector === ':focus-within' && !!state.within) ||
            (selector === ':hover' && !!state.hover)
          )
        }),
      )
      return element
    }
    const focusedOf = (
      kind: Parameters<typeof registry.add>[1],
      state: { visible?: boolean; within?: boolean; hover?: boolean },
    ) => {
      const handle = registry.add(control('button', state), kind)
      const measure = registry
        .surfaces()
        .find((s) => s.id === handle.id)!
        .measure()
      handle.remove()
      return measure?.focused
    }

    // A text control pressed with the pointer keeps DOM focus, but it is not keyboard focus:
    // its cloud disperses once the pointer has left, whether or not the pointer is still over it.
    expect(focusedOf('button-text', { within: true })).toBe(false)
    expect(focusedOf('button-text', { within: true, hover: true })).toBe(false)
    expect(focusedOf('button-text', {})).toBe(false)
    // Keyboard focus lights it, and so does focus inside a keyboard-focused control.
    expect(focusedOf('button-text', { visible: true })).toBe(true)
    expect(focusedOf('button-text', { visible: true, within: true })).toBe(true)

    // Every other kind reads focus as it did: keyboard focus, or focus anywhere inside.
    for (const kind of [
      'button-contained',
      'button-outlined',
      'field',
      'panel',
      'popover',
      'toast',
      'tooltip',
    ] as const) {
      expect(focusedOf(kind, { within: true }), kind).toBe(true)
      expect(focusedOf(kind, { visible: true }), kind).toBe(true)
      expect(focusedOf(kind, {}), kind).toBe(false)
    }
  })

  it('measures a text control like the other buttons, and never holds its label back for dust', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    /** A control whose pointer and focus state the test sets: jsdom has no hover or focus. */
    const control = (state: { hover?: boolean; active?: boolean; focus?: boolean }) => {
      const element = boxed('button')
      const own = element.matches.bind(element)
      vi.spyOn(element, 'matches').mockImplementation(
        (query: string) =>
          (query.includes(':hover') && !!state.hover) ||
          (query.includes(':active') && !!state.active) ||
          (query.includes(':focus-visible') && !!state.focus) ||
          own(query),
      )
      return element
    }
    const measureOf = (kind: 'button-text' | 'button-outlined', element: HTMLElement) => {
      const handle = registry.add(element, kind)
      const measure = registry
        .surfaces()
        .find((s) => s.id === handle.id)!
        .measure()
      handle.remove()
      return measure
    }
    for (const state of [{}, { hover: true }, { focus: true }, { active: true, hover: true }]) {
      const text = measureOf('button-text', control(state))
      const outlined = measureOf('button-outlined', control(state))
      expect(text).toMatchObject({
        hovered: outlined!.hovered,
        focused: outlined!.focused,
        pressed: outlined!.pressed,
        disabled: false,
        held: false,
      })
    }
    const disabled = control({})
    disabled.setAttribute('disabled', '')
    expect(measureOf('button-text', disabled)?.disabled).toBe(true)
    // Held is the CSS wash on a text control (UI-68), never its dust.
    const pressed = control({})
    pressed.setAttribute('aria-pressed', 'true')
    expect(measureOf('button-text', pressed)?.held).toBe(false)

    // The label is whole from registration on: no host, a host, an announced host, any phase.
    const present = (element: HTMLElement) => {
      expect(element.style.getPropertyValue(DUST_CONTENT_PROPERTY)).toBe('1')
      expect(element.getAttribute(DUST_PHASE_ATTRIBUTE)).toBe('settled')
    }
    const bare = boxed('button')
    const alone = registry.add(bare, 'button-text')
    present(bare)
    const withdraw = registry.announceHost()
    const announced = boxed('button')
    registry.add(announced, 'button-text')
    present(announced)
    const host = registry.attachHost()
    const hosted = boxed('button')
    const taken = registry.add(hosted, 'button-text')
    present(hosted)
    host.claim(taken.id, true)
    const record = registry.surfaces().find((s) => s.id === taken.id)!
    for (const phase of ['scattered', 'gathering', 'settled', 'scattering'] as const) {
      record.report({ phase, gather: 0, content: 0 })
      present(hosted)
    }
    // Out of sight and back: the label still never waits.
    hosted.checkVisibility = () => false
    expect(record.measure()).toBeNull()
    present(hosted)
    hosted.checkVisibility = () => true
    record.measure()
    present(hosted)
    vi.advanceTimersByTime(DUST_CUE_GRACE_MS)
    present(hosted)
    // A control that turns into a text control shows its label at once.
    const turned = boxed('button')
    const switched = registry.add(turned, 'button-outlined')
    host.claim(switched.id, true)
    expect(turned.style.getPropertyValue(DUST_CONTENT_PROPERTY)).not.toBe('1')
    switched.update('button-text', {})
    present(turned)
    alone.remove()
    host.release()
    withdraw()
  })

  it('writes the readout onto the element, and clears it on remove', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    document.body.append(element)
    const handle = registry.add(element, 'panel')
    const [record] = registry.surfaces()
    record!.report({ phase: 'gathering', gather: 0.5, content: 0.25 })
    expect(element.style.getPropertyValue(DUST_CONTENT_PROPERTY)).toBe('0.25')
    expect(element.getAttribute(DUST_PHASE_ATTRIBUTE)).toBe('gathering')
    handle.remove()
    // A late frame from a detached host cannot restore state on the retired element.
    record!.report({ phase: 'settled', gather: 1, content: 1 })
    expect(record!.measure()).toBeNull()
    expect(element.style.getPropertyValue(DUST_CONTENT_PROPERTY)).toBe('')
    expect(element.hasAttribute(DUST_PHASE_ATTRIBUTE)).toBe(false)
    element.remove()
  })

  it('derives its palette from the tokens as hex: the primary for the dust, the specular for the glints', () => {
    const { depth, dust, glint } = createDustRegistry().palette()
    expect(depth).toMatch(/^#[0-9a-f]{6}$/)
    expect(glint).toMatch(/^#[0-9a-f]{6}$/)
    expect(dust).toHaveLength(3)
    for (const tint of dust) expect(tint).toMatch(/^#[0-9a-f]{6}$/)
    expect(dust[0]).not.toBe(glint)
  })

  it('carries a button\u2019s role as its tone, and follows the role when it changes', () => {
    const registry = createDustRegistry()
    const plain = registry.add(boxed('button'), 'button-outlined')
    const toned = registry.add(boxed('button'), 'button-contained', { tone: 'danger' })
    const tone = (id: number) => registry.surfaces().find((s) => s.id === id)?.tone
    expect(tone(plain.id)).toBeNull()
    expect(tone(toned.id)).toBe('danger')
    // A role is a state of the control, not part of what it is: the surface is not re-added.
    toned.setTone('neutral')
    expect(tone(toned.id)).toBe('neutral')
    toned.setTone(null)
    expect(tone(toned.id)).toBeNull()
  })

  it('names a tone for every role beside the primary, and keeps the neutral one quieter than the dust', () => {
    const { dust, secondary, tertiary, neutral, danger } = createDustRegistry().palette()
    for (const tone of [secondary, tertiary, neutral, danger]) {
      expect(tone).toMatch(/^#[0-9a-f]{6}$/)
      expect(dust).not.toContain(tone)
    }
    const luminance = (hex: string) => {
      const linear = (at: number) => {
        const v = parseInt(hex.slice(at, at + 2), 16) / 255
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5)
    }
    // Neutral has no hue to name. It is about as light as the dust a primary rim is made of —
    // light enough that its ring reads 3:1 on the dark, never so light that the quiet role
    // outshines the main action.
    expect(luminance(neutral)).toBeGreaterThan(luminance(danger))
    expect(luminance(neutral)).toBeLessThanOrEqual(luminance(dust[1]!) + 0.02)
  })
})

/**
 * The half of the form that lives in CSS. Each rule below closed a way for a surface to show
 * complete before its dust, or twice; they are single declarations that a tidy-up would take for
 * noise, so they are pinned here by what they say.
 */
describe('dust face under a points-only host', () => {
  it('leaves what a points-only host claims in the canvas form with its face in CSS, and follows the claim from one kind of host to the other', () => {
    const registry = createDustRegistry()
    const menu = registry.add(boxed(), 'popover')
    expect(registry.material(menu.id)).toBe('css')
    expect(registry.face(menu.id)).toBe('css')

    const points = registry.attachHost({ drawsFace: false })
    points.claim(menu.id, true)
    expect(registry.material(menu.id)).toBe('canvas')
    expect(registry.face(menu.id)).toBe('css')

    // Each handover reaches a subscriber with the face already moved.
    const heard: string[] = []
    const stop = registry.subscribe(() => heard.push(registry.face(menu.id)))
    const bodies = registry.attachHost()
    bodies.claim(menu.id, true)
    expect(registry.material(menu.id)).toBe('canvas')
    expect(heard.at(-1)).toBe('canvas')
    bodies.release()
    expect(registry.material(menu.id)).toBe('canvas')
    expect(heard.at(-1)).toBe('css')

    // A host that draws bodies takes over what the points-only one lets go of.
    points.release()
    const viewport = registry.attachHost()
    viewport.claim(menu.id, true)
    expect(heard.at(-1)).toBe('canvas')
    viewport.release()
    expect(registry.material(menu.id)).toBe('css')
    expect(heard.at(-1)).toBe('css')
    stop()
    menu.remove()
  })

  it('waits for a points-only host with its face in CSS, and for a host that draws bodies without', () => {
    vi.useFakeTimers()
    const registry = createDustRegistry()
    const points = registry.attachHost({ drawsFace: false })
    const waiting = registry.add(boxed(), 'popover')
    expect(registry.material(waiting.id)).toBe('canvas')
    expect(registry.face(waiting.id)).toBe('css')
    const bodies = registry.attachHost()
    expect(registry.face(waiting.id)).toBe('canvas')
    bodies.release()
    points.release()
    waiting.remove()
  })

  it('wears the marker beside data-dust only while a points-only host holds the surface', async () => {
    const element = boxed()
    const { result, unmount } = renderHook(() => useDustSurface<HTMLElement>('popover'))
    await act(async () => {
      result.current.register(element)
    })
    const record = dustRegistry.surfaces().at(-1)!
    const marker = () => result.current.attributes[DUST_FACE_ATTRIBUTE]
    expect(result.current.attributes['data-dust']).toBe('css')
    expect(marker()).toBeUndefined()

    const points = dustRegistry.attachHost({ drawsFace: false })
    await act(async () => points.claim(record.id, true))
    expect(result.current.attributes['data-dust']).toBe('canvas')
    expect(marker()).toBe('css')

    const bodies = dustRegistry.attachHost()
    await act(async () => bodies.claim(record.id, true))
    expect(result.current.attributes['data-dust']).toBe('canvas')
    expect(marker()).toBeUndefined()

    await act(async () => bodies.release())
    expect(result.current.attributes['data-dust']).toBe('canvas')
    expect(marker()).toBe('css')

    // Released, the surface wears the CSS form, which needs no marker.
    await act(async () => points.release())
    expect(result.current.attributes['data-dust']).toBe('css')
    expect(marker()).toBeUndefined()
    unmount()
    await act(async () => {})
  })
})

describe('dust material CSS', () => {
  const css = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')
  /** The declarations of the first rule whose selector list is exactly `selector`. */
  const rule = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/,\s*/g, ',\\s*')
    const found = new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)
    return found?.[1] ?? ''
  }

  it('holds a disabled control to its dust, over the utility that halves it', () => {
    expect(rule("[data-dust='canvas']:disabled")).toMatch(
      /opacity:\s*calc\(0\.5 \* var\(--dust-content, 0\)\)\s*!important/,
    )
  })

  it('puts a waiting surface out of sight at once, not through the control’s own transition', () => {
    expect(rule("[data-dust='canvas']:not([data-dust-phase])")).toMatch(
      /transition:\s*none\s*!important/,
    )
  })

  it('runs no CSS animation on a surface the canvas draws, over any utility', () => {
    expect(rule("[data-dust='canvas']")).toMatch(/animation:\s*none\s*!important/)
    // Every animation the sheet declares is one the canvas form stands down, by the rule above.
    expect(css).not.toMatch(/\[data-dust='canvas'\][^{]*\{[^}]*animation:\s*(?!none)[a-z]/)
  })

  it('plays no entrance on a surface a host has already had', () => {
    expect(rule('[data-dust-phase].dialog-enter, [data-dust-phase].sheet-enter')).toMatch(
      /animation:\s*none/,
    )
  })

  it('shuts the pointer out of a scattering surface only while the canvas draws it', () => {
    expect(rule("[data-dust='canvas'][data-dust-phase='scattering']")).toMatch(
      /pointer-events:\s*none/,
    )
    expect(rule("[data-dust-phase='scattering']")).toBe('')
  })

  it('fills the face of no button: the body under a label is the depth, never the role colour', () => {
    for (const selector of ['.btn-contained', '.btn-outlined']) {
      const body = /background-color:\s*([^;]+);/.exec(rule(selector))?.[1] ?? ''
      expect(body).toMatch(/var\(--color-depth\)/)
      expect(body).not.toMatch(/--btn-(c|ink|band)\b/)
    }
    expect(rule('.btn-text')).toMatch(/background-color:\s*transparent/)
    // On a ground that is opaque and its own colour even that dark is given up, or it would be
    // a plate there: a solid card turns the body and the seat off for what stands on it.
    expect(rule('.card-surface')).toMatch(/--btn-body:\s*transparent/)
    expect(rule('.card-surface')).toMatch(/--btn-seat:\s*transparent/)
    expect(rule('.btn-contained')).toMatch(/background-color:\s*var\(--btn-body,/)
    expect(rule('.btn-outlined')).toMatch(/background-color:\s*var\(--btn-body,/)
    expect(rule('.btn-text')).toMatch(/--seat:\s*var\(--btn-seat, var\(--color-depth\)\)/)
    // Even the fallback is a band of separate grains with no stroke underneath.
    expect(rule('.btn-contained, .btn-outlined')).toMatch(/border:\s*1px dotted transparent/)
    const grains = rule(":is(.btn-contained, .btn-outlined)[data-dust='css']::before")
    expect(grains).toContain('radial-gradient(')
    expect(grains).toContain('mask-composite: exclude')
    expect(rule(".btn-contained[data-dust='canvas']::before")).toBe('')
  })

  it('hides a covered surface whole, over the content ramp and any utility', () => {
    expect(rule('[data-dust-covered], [data-dust-covered] *')).toMatch(
      /visibility:\s*hidden\s*!important/,
    )
  })

  it('uses one deep scrim, with an opaque modal when the canvas is unavailable', () => {
    expect(rule('.dust-scrim')).toMatch(/background-color:\s*transparent/)
    expect(rule('.dust-modal-scrim')).toContain('var(--color-depth) 88%')
    expect(rule(".dust-surface[aria-modal='true'][data-dust='css']")).toContain(
      'background-color: var(--color-depth)',
    )
  })

  it('keeps the moving thumb visible through the track and fields free of a second edge', () => {
    const track = rule(".segment-track[data-dust-track='canvas']")
    expect(track).toMatch(/background-color:\s*transparent/)
    expect(track).toMatch(/border-color:\s*transparent/)
    expect(rule(".field-surface[data-dust='canvas']")).toMatch(/border-color:\s*transparent/)
    // The well goes only to a host that draws it; a points-only host leaves it to the CSS.
    const well = rule(".field-surface[data-dust='canvas']:not([data-dust-face='css'])")
    expect(well).toMatch(/background-color:\s*transparent/)
    expect(well).toMatch(/box-shadow:\s*none/)
    expect(
      rule(
        ".field-surface[data-dust='canvas']:not([data-dust-face='css']):focus-visible, .state-focus .field-surface[data-dust='canvas']:not([data-dust-face='css'])",
      ),
    ).toContain('var(--field-ring)')
  })

  it('hands body, ring and band to the canvas while keeping a real edge declared for forced colours', () => {
    const canvas = rule(".btn-outlined[data-dust='canvas'], .btn-contained[data-dust='canvas']")
    expect(canvas).toMatch(/border-color:\s*transparent/)
    expect(canvas).not.toMatch(/border:\s*(none|0)/)
    const body = rule(
      ":is(.btn-outlined, .btn-contained)[data-dust='canvas']:not([data-dust-face='css'])",
    )
    expect(body).toMatch(/background-color:\s*transparent/)
    expect(body).toMatch(/box-shadow:\s*none/)
    // A text label has no body to stand on, so it carries its own seat and a declared edge,
    // solid: no dotted style remains on a control whose hand is answered by dust (UI-44).
    expect(rule('.btn-text')).toMatch(/border:\s*1px solid transparent/)
    expect(rule('.btn-text')).toMatch(/text-shadow:[^;]*var\(--seat\)/)
  })
})

describe('dust cover (UI-70)', () => {
  const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })
  const sheet = {
    id: 1,
    rect: box(600, 0, 300, 800),
    scrim: false,
    opened: 1,
    leaving: false,
    ancestors: new Set<number>(),
  }
  const dialog = { ...sheet, id: 2, rect: box(300, 200, 400, 300), scrim: true, opened: 2 }
  const later = { ...dialog, id: 3, opened: 3 }
  const control = (rect = box(620, 20, 80, 30), extra: Partial<DustCoverTarget> = {}) => ({
    id: 10,
    kind: 'button-outlined' as const,
    aboveScrim: false,
    rect,
    cover: null,
    within: new Set<number>(),
    ...extra,
  })

  const cases: readonly {
    readonly name: string
    readonly target: DustCoverTarget
    readonly coverers: readonly DustCoverer[]
    readonly covered: boolean
  }[] = [
    { name: 'a control wholly under a sheet', target: control(), coverers: [sheet], covered: true },
    {
      name: 'partial overlap covers whole',
      target: control(box(560, 20, 80, 30)),
      coverers: [sheet],
      covered: true,
    },
    {
      name: 'an intrusion of exactly the tolerance does not',
      target: control(box(600 - 80 + COVER_TOLERANCE_PX, 20, 80, 30)),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'abutting boxes do not',
      target: control(box(520, 20, 80, 30)),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'a leaving surface covers nothing',
      target: control(),
      coverers: [{ ...sheet, leaving: true }],
      covered: false,
    },
    {
      name: 'its own content (DOM or parent chain) is exempt',
      target: control(undefined, { within: new Set([1]) }),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'a surface the coverer sits inside is exempt',
      target: control(undefined, { id: 7 }),
      coverers: [{ ...sheet, ancestors: new Set([7]) }],
      covered: false,
    },
    {
      name: 'a toast is never covered',
      target: control(undefined, { kind: 'toast' }),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'a tooltip is never covered',
      target: control(undefined, { kind: 'tooltip' }),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'what stands above the modal layer is never covered',
      target: control(undefined, { aboveScrim: true }),
      coverers: [sheet],
      covered: false,
    },
    {
      name: 'a dialog covers a sheet',
      target: control(sheet.rect, { id: sheet.id, kind: 'panel', cover: sheet }),
      coverers: [sheet, dialog],
      covered: true,
    },
    {
      name: 'a sheet never covers a dialog, opened later or not',
      target: control(dialog.rect, { id: dialog.id, kind: 'panel', cover: dialog }),
      coverers: [{ ...sheet, opened: 9 }, dialog],
      covered: false,
    },
    {
      name: 'of two dialogs the later covers the earlier',
      target: control(dialog.rect, { id: dialog.id, kind: 'panel', cover: dialog }),
      coverers: [dialog, later],
      covered: true,
    },
    {
      name: 'and the earlier never the later',
      target: control(later.rect, { id: later.id, kind: 'panel', cover: later }),
      coverers: [dialog, later],
      covered: false,
    },
    {
      name: 'a surface never covers itself',
      target: control(sheet.rect, { id: sheet.id, kind: 'panel', cover: sheet }),
      coverers: [sheet],
      covered: false,
    },
  ]
  it.each(cases)('$name', ({ target, coverers, covered }) => {
    expect(dustCovered(target, coverers)).toBe(covered)
  })

  /** An element with a fixed box, for the registry. */
  const at = (rect: ReturnType<typeof box>, parent: Element = document.body) => {
    const element = document.createElement('div')
    element.getBoundingClientRect = () =>
      ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }) as DOMRect
    parent.append(element)
    return element
  }
  const flushMicrotasks = () => new Promise<void>((resolve) => queueMicrotask(resolve))

  it('marks, without a host, what lies under a sheet as it opens and clears it as it leaves or closes', async () => {
    const registry = createDustRegistry()
    const under = at(box(620, 20, 80, 30))
    const beside = at(box(10, 20, 80, 30))
    registry.add(under, 'button-outlined')
    registry.add(beside, 'button-outlined')
    const panel = at(sheet.rect)
    const inside = at(box(620, 100, 80, 30), panel)
    registry.add(inside, 'button-outlined')
    const handle = registry.add(panel, 'panel', { covers: true })
    await flushMicrotasks()
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
    expect(beside.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
    expect(inside.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
    expect(panel.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)

    // Starting to leave lifts the cover at once (reduced motion and full motion alike).
    handle.setLeaving(true)
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
    handle.setLeaving(false)
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
    handle.remove()
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
  })

  it('re-measures on a resize, with no loop of its own, and binds nothing once no surface covers', async () => {
    const registry = createDustRegistry()
    const under = at(box(620, 20, 80, 30))
    registry.add(under, 'button-outlined')
    let rect = sheet.rect
    const panel = document.createElement('section')
    panel.getBoundingClientRect = () =>
      ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }) as DOMRect
    document.body.append(panel)
    const frames = vi.spyOn(globalThis, 'requestAnimationFrame')
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const handle = registry.add(panel, 'panel', { covers: true })
    await flushMicrotasks()
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)

    rect = box(800, 0, 300, 800)
    window.dispatchEvent(new Event('resize'))
    await flushMicrotasks()
    expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)

    handle.remove()
    expect(frames).not.toHaveBeenCalled()
    const resizes = (spy: typeof added) =>
      spy.mock.calls.filter(([type]) => type === 'resize').length
    expect(resizes(added)).toBe(1)
    expect(resizes(removed)).toBe(1)
  })

  it('hands a host covered on the measure, for the covered surface and what sits inside it, and follows the boxes each frame', async () => {
    const registry = createDustRegistry()
    registry.attachHost()
    const card = at(box(560, 20, 120, 200))
    const child = at(box(570, 30, 20, 20), card)
    const free = at(box(10, 20, 80, 30))
    const [cardHandle, childHandle, freeHandle] = [
      registry.add(card, 'panel'),
      registry.add(child, 'button-outlined'),
      registry.add(free, 'button-outlined'),
    ]
    const measure = (id: number) =>
      registry
        .surfaces()
        .find((record) => record.id === id)!
        .measure()
    // Nothing open: a host that ignores the field sees it false.
    expect(measure(cardHandle.id)?.covered).toBe(false)

    let rect = sheet.rect
    const panel = document.createElement('div')
    panel.getBoundingClientRect = () =>
      ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }) as DOMRect
    document.body.append(panel)
    const handle = registry.add(panel, 'panel', { covers: true })
    // jsdom has no layout: the covered surface keeps its standing and is measured as before.
    expect(measure(cardHandle.id)).toMatchObject({ covered: true, rect: { x: 560 } })
    expect(card.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
    expect(measure(childHandle.id)?.covered).toBe(true)
    expect(child.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
    expect(measure(freeHandle.id)?.covered).toBe(false)
    expect(measure(handle.id)?.covered).toBe(false)

    // The next frame (a new pass) reads the moved box.
    rect = box(800, 0, 300, 800)
    await new Promise<void>((resolve) => queueMicrotask(resolve))
    expect(measure(cardHandle.id)?.covered).toBe(false)
    expect(card.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
  })

  it('exempts a portalled surface a press inside the coverer brought up (a menu)', () => {
    const registry = createDustRegistry()
    const panel = at(sheet.rect)
    const trigger = at(box(620, 100, 80, 30), panel)
    registry.add(panel, 'panel', { covers: true })
    registry.add(trigger, 'button-outlined')
    trigger.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const menu = at(box(560, 130, 120, 100))
    const handle = registry.add(menu, 'popover')
    expect(
      registry
        .surfaces()
        .find((r) => r.id === handle.id)!
        .measure()?.covered,
    ).toBe(false)
  })

  describe('chrome with no dust of its own', () => {
    it('is covered and uncovered by the same rule as a control, with no host attached', async () => {
      const registry = createDustRegistry()
      const under = at(box(620, 20, 80, 30))
      const edge = at(box(899, 20, 80, 30))
      const beside = at(box(10, 20, 80, 30))
      registry.addChrome(under)
      registry.addChrome(edge)
      registry.addChrome(beside)
      const panel = at(sheet.rect)
      const inside = at(box(620, 100, 80, 30), panel)
      registry.addChrome(inside)
      const handle = registry.add(panel, 'panel', { covers: true })
      await flushMicrotasks()
      expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
      // Abutting within the tolerance is not covering; the surface's own content is exempt.
      expect(edge.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
      expect(beside.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
      expect(inside.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)

      handle.setLeaving(true)
      expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
      handle.setLeaving(false)
      expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
      handle.remove()
      expect(under.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
    })

    it('rides the host frame of a covering surface, and is read on arrival while one is open', async () => {
      const registry = createDustRegistry()
      registry.attachHost()
      let rect = sheet.rect
      const panel = document.createElement('div')
      panel.getBoundingClientRect = () =>
        ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }) as DOMRect
      document.body.append(panel)
      const handle = registry.add(panel, 'panel', { covers: true })
      await flushMicrotasks()
      const late = at(box(620, 20, 80, 30))
      const chrome = registry.addChrome(late)
      await flushMicrotasks()
      expect(late.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)

      // A host's frame measures the covering surface; the chrome follows the box it moved to.
      rect = box(800, 0, 300, 800)
      await flushMicrotasks()
      registry
        .surfaces()
        .find((record) => record.id === handle.id)!
        .measure()
      expect(late.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)

      chrome.remove()
      handle.remove()
    })

    it('is never a surface: not listed, no claim, no points for a host to draw', async () => {
      const registry = createDustRegistry()
      const host = registry.attachHost()
      const claim = vi.spyOn(host, 'claim')
      const element = at(box(620, 20, 80, 30))
      const before = registry.surfaces().length
      const chrome = registry.addChrome(element)
      expect(registry.surfaces()).toHaveLength(before)
      const panel = at(sheet.rect)
      const handle = registry.add(panel, 'panel', { covers: true })
      await flushMicrotasks()
      expect(element.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
      // Only the panel is a surface; the chrome has no record, phase attribute or content ramp.
      expect(registry.surfaces()).toHaveLength(before + 1)
      expect(element.hasAttribute(DUST_PHASE_ATTRIBUTE)).toBe(false)
      expect(element.style.getPropertyValue(DUST_CONTENT_PROPERTY)).toBe('')
      expect(claim).not.toHaveBeenCalled()
      chrome.remove()
      handle.remove()
      expect(element.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
      expect(registry.surfaces()).toHaveLength(before)
    })

    it('hands focus to the covering surface and gives it back as that surface leaves', async () => {
      const registry = createDustRegistry()
      const button = at(box(620, 20, 80, 30))
      button.tabIndex = 0
      registry.addChrome(button)
      const panel = at(sheet.rect)
      panel.tabIndex = -1
      button.focus()
      expect(document.activeElement).toBe(button)
      const handle = registry.add(panel, 'panel', { covers: true })
      await flushMicrotasks()
      expect(button.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(true)
      expect(document.activeElement).toBe(panel)

      handle.setLeaving(true)
      expect(button.hasAttribute(DUST_COVERED_ATTRIBUTE)).toBe(false)
      expect(document.activeElement).toBe(button)
      handle.remove()
    })

    it('does not take focus back from where the viewer has put it, nor from a removed element', async () => {
      const registry = createDustRegistry()
      const button = at(box(620, 20, 80, 30))
      button.tabIndex = 0
      const elsewhere = at(box(10, 20, 80, 30))
      elsewhere.tabIndex = 0
      registry.addChrome(button)
      const panel = at(sheet.rect)
      panel.tabIndex = -1
      button.focus()
      const handle = registry.add(panel, 'panel', { covers: true })
      await flushMicrotasks()
      elsewhere.focus()
      handle.setLeaving(true)
      expect(document.activeElement).toBe(elsewhere)
      handle.remove()

      // A remembered element that is gone is skipped.
      const gone = at(box(620, 80, 80, 30))
      gone.tabIndex = 0
      registry.addChrome(gone)
      const next = at(sheet.rect)
      next.tabIndex = -1
      gone.focus()
      const second = registry.add(next, 'panel', { covers: true })
      await flushMicrotasks()
      gone.remove()
      next.remove()
      second.remove()
      expect(document.activeElement).toBe(document.body)
    })
  })
})
