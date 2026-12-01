import { createElement, StrictMode } from 'react'
import { act, createRoot, extend, type RootState, type RootStore } from '@react-three/fiber'
import { positionGeometry } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { STAR_FIELD_PROFILE, StarField } from './StarField.tsx'

// The backdrop is the scene's largest FIXED cost — count × mote, paid on every surface that mounts a
// universe, invisible to any gate that starts from what a memory renders. The mote's topology and the
// per-theme ceiling are pinned by the backdrop catalogue's own test; what belongs here is the one
// thing the LAYER owns: that each platform takes its own count and radius as a pair.
describe('star field platform profiles', () => {
  it('reads both densities straight from the generated config', () => {
    expect(STAR_FIELD_PROFILE.web).toEqual({
      count: VALUES.rendering.starFieldCount,
      radius: VALUES.rendering.starFieldRadius,
    })
    expect(STAR_FIELD_PROFILE.mobile).toEqual({
      count: VALUES.rendering.starFieldCountMobile,
      radius: VALUES.rendering.starFieldRadiusMobile,
    })
  })

  // The promise §3.5 makes for the native MVP, and the reason the pair exists at all.
  it('gives the native MVP the smaller instance count', () => {
    expect(STAR_FIELD_PROFILE.mobile.count).toBeLessThan(STAR_FIELD_PROFILE.web.count)
  })
})

async function createFieldScene() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  extend({ InstancedMesh: THREE.InstancedMesh })
  const canvas = { width: 80, height: 60, style: {} } as HTMLCanvasElement
  const scene = new THREE.Scene()
  const root = createRoot(canvas)
  const renderer = {
    domElement: canvas,
    render: vi.fn(),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    xr: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
    renderLists: { dispose: vi.fn() },
    forceContextLoss: vi.fn(),
  }
  await root.configure({
    scene,
    gl: renderer as unknown as RootState['gl'],
    frameloop: 'never',
    size: { width: 80, height: 60, top: 0, left: 0 },
  })
  let store: RootStore
  let time = 0
  return {
    async select(field: string, mote?: string) {
      await act(async () => {
        store = root.render(
          createElement(StrictMode, null, createElement(StarField, { field, mote, count: 10 })),
        )
      })
      await act(async () => store.getState().advance((time += 1 / 60)))
      return scene.children[0] as
        THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial> | undefined
    },
    async dispose() {
      vi.useFakeTimers()
      try {
        await act(async () => root.unmount())
        await vi.runOnlyPendingTimersAsync()
      } finally {
        vi.useRealTimers()
        vi.unstubAllGlobals()
      }
    },
  }
}

describe('star field selection', () => {
  it('restores the same populated Milky Way after an empty field and another populated field', async () => {
    const scene = await createFieldScene()
    try {
      await scene.select('even')
      const direct = await scene.select('milky-way')
      expect(direct?.visible).toBe(true)
      expect(direct?.count).toBe(24)
      const original = direct?.instanceMatrix.array.slice()
      expect(await scene.select('empty')).toBeUndefined()
      const restored = await scene.select('milky-way')
      expect(restored?.visible).toBe(true)
      expect(restored?.count).toBe(24)
      expect(restored?.instanceMatrix.array).toEqual(original)
      expect((await scene.select('spiral'))?.count).toBe(20)
      expect((await scene.select('milky-way'))?.instanceMatrix.array).toEqual(original)
    } finally {
      await scene.dispose()
    }
  })

  it('shapes light across only the pinprick, including when a retired key falls back to it', async () => {
    const scene = await createFieldScene()
    try {
      // Ice Spark shares its icosahedron; Orb shares its tone. Neither shares its optical profile.
      for (const mote of ['pinprick', 'ice-spark', 'orb', 'retired']) {
        const mesh = await scene.select('even', mote)
        expect(mesh?.count).toBe(10)
        expect(mesh?.material.transparent).toBe(false)
        expect(mesh?.material.depthWrite).toBe(true)
        let readsBodyPosition = false
        mesh?.material.colorNode?.traverse((node) => {
          if (node === positionGeometry) readsBodyPosition = true
        })
        expect(readsBodyPosition, mote).toBe(mote === 'pinprick' || mote === 'retired')
      }
    } finally {
      await scene.dispose()
    }
  })
})
