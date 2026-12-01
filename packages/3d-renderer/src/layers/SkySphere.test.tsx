import { StrictMode } from 'react'
import { act, createRoot, extend, type RootState } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'

import { SkySphere, type SkySphereProps } from './SkySphere.tsx'

it('reuses only committed recipes for the current weights and opacity', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  extend({ Mesh: THREE.Mesh })
  const canvas = { width: 80, height: 60, style: {} } as HTMLCanvasElement
  const scene = new THREE.Scene()
  const renderer = {
    render() {},
    setSize() {},
    setPixelRatio() {},
    xr: { addEventListener() {}, removeEventListener() {} },
    renderLists: { dispose() {} },
    forceContextLoss() {},
  }
  const root = createRoot(canvas)
  const disposals = vi.spyOn(THREE.Material.prototype, 'dispose')
  const disposeCount = (material: THREE.Material) =>
    disposals.mock.contexts.filter((disposed) => disposed === material).length
  const original = [
    { color: '#1479ad', weight: 1 },
    { color: '#eb9686', weight: 2 },
  ]
  async function select(effect: string, props: Partial<SkySphereProps> = {}) {
    await act(async () => {
      root.render(
        <StrictMode>
          <SkySphere stops={original} effect={effect} {...props} />
        </StrictMode>,
      )
    })
    return (scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>)
      .material
  }
  const visited = new Set<THREE.Material>()
  try {
    await root.configure({
      scene,
      gl: renderer as unknown as RootState['gl'],
      frameloop: 'never',
      size: { width: 80, height: 60, left: 0, top: 0 },
    })
    const first = await select('grainient')
    const second = await select('lightfall')
    visited.add(first)
    visited.add(second)
    expect(disposeCount(first)).toBe(0)
    expect(await select('removed-recipe')).toBe(first)
    const recolored = original.map((stop) => ({ ...stop, color: '#613456' }))
    expect(await select('lightfall', { stops: recolored, facing: 1 })).toBe(second)
    const reweighted = [{ color: '#1479ad', weight: 3 }, original[1]!]
    const weighted = await select('lightfall', { stops: reweighted })
    visited.add(weighted)
    expect(weighted).not.toBe(second)
    expect(disposeCount(first)).toBe(1)
    expect(disposeCount(second)).toBe(1)
    const dimmer = await select('lightfall', { stops: reweighted, opacity: 0.24 })
    visited.add(dimmer)
    expect(dimmer).not.toBe(weighted)
    expect(disposeCount(weighted)).toBe(1)
    expect(disposeCount(dimmer)).toBe(0)
  } finally {
    vi.useFakeTimers()
    try {
      await act(async () => root.unmount())
      await vi.runOnlyPendingTimersAsync()
      await Promise.resolve()
      for (const material of visited) expect(disposeCount(material)).toBe(1)
    } finally {
      vi.useRealTimers()
      disposals.mockRestore()
      vi.unstubAllGlobals()
    }
  }
})
