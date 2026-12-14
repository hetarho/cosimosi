import { describe, expect, it } from 'vitest'

import { DUST_CONTENT_PROPERTY, DUST_PHASE_ATTRIBUTE, createDustRegistry } from './dust-registry.ts'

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

  it('wears the canvas form from the first frame while a host exists, and the css form once every host declines', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    const handle = registry.add(element, 'toast')
    let changes = 0
    const stop = registry.subscribe(() => changes++)
    // No host: the CSS form.
    expect(registry.hosted()).toBe(false)
    expect(registry.material(handle.id)).toBe('css')

    // A host attaches: the canvas's, before it has said a word about this surface.
    const host = registry.attachHost()
    expect(registry.material(handle.id)).toBe('canvas')
    expect(registry.drawn(handle.id)).toBe(false)

    host.claim(handle.id, true)
    expect(registry.drawn(handle.id)).toBe(true)
    host.claim(handle.id, true)
    expect(changes).toBe(2)

    // Declined (outside the canvas): back to CSS, but only once every host has declined.
    const second = registry.attachHost()
    host.claim(handle.id, false)
    expect(registry.material(handle.id)).toBe('canvas')
    second.claim(handle.id, false)
    expect(registry.material(handle.id)).toBe('css')

    host.release()
    second.release()
    expect(registry.hosted()).toBe(false)
    expect(registry.material(handle.id)).toBe('css')
    stop()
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
    // jsdom lays nothing out, so a box has to be given to it.
    child.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 40 }) as DOMRect
    const measured = registry.surfaces().find((s) => s.id === inner.id)!
    expect(measured.measure()?.rect).toMatchObject({ x: 10, y: 20, width: 100, height: 40 })
    expect(measured.parentId).toBe(outer.id)
    expect(measured.primary).toBe(true)

    parent.setAttribute('inert', '')
    expect(measured.measure()).toBeNull()
    parent.remove()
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
})
