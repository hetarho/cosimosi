import { describe, expect, it } from 'vitest'

import { createDustRegistry } from './dust-registry.ts'

describe('dust registry', () => {
  it('lists a surface while it is added, stamps its leave, and drops it on remove', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    document.body.append(element)
    const handle = registry.add(element, 'panel', { scrim: true })
    const [record] = registry.surfaces()
    expect(record?.kind).toBe('panel')
    expect(record?.scrim).toBe(true)
    expect(record?.leftAt).toBeNull()

    handle.setLeaving(true)
    expect(registry.surfaces()[0]?.leftAt).not.toBeNull()
    handle.setLeaving(false)
    expect(registry.surfaces()[0]?.leftAt).toBeNull()

    handle.remove()
    expect(registry.surfaces()).toEqual([])
    element.remove()
  })

  it('reports drawn only while some host holds a claim, and clears every claim on release', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    const handle = registry.add(element, 'toast')
    let changes = 0
    const stop = registry.subscribe(() => changes++)
    expect(registry.drawn(handle.id)).toBe(false)

    const host = registry.attachHost()
    host.claim(handle.id, true)
    expect(registry.drawn(handle.id)).toBe(true)
    host.claim(handle.id, true)
    expect(changes).toBe(1)

    host.release()
    expect(registry.drawn(handle.id)).toBe(false)
    stop()
  })

  it('measures a detached element as nothing', () => {
    const registry = createDustRegistry()
    const element = document.createElement('div')
    registry.add(element, 'tooltip')
    expect(registry.surfaces()[0]?.measure()).toBeNull()
  })

  it('derives its palette from the tokens as hex', () => {
    const { specular, depth, tints } = createDustRegistry().palette()
    expect(specular).toMatch(/^#[0-9a-f]{6}$/)
    expect(depth).toMatch(/^#[0-9a-f]{6}$/)
    expect(tints[0]).toBe(specular)
    expect(tints.length).toBeGreaterThan(1)
  })
})
