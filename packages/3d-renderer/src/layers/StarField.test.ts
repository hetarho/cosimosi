import { createElement, StrictMode } from 'react'
import { act, createRoot, extend, type RootState, type RootStore } from '@react-three/fiber'
import { normalGeometry, positionGeometry, positionViewDirection } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { resolveBackdropField } from '../assets/backdrop/backdrop-fields.ts'
import { BACKDROP_MOTES, createBackdropMoteForm } from '../assets/backdrop/backdrop-motes.ts'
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

const FPS = 60

async function createFieldScene(
  coordinateSystem: THREE.CoordinateSystem = THREE.WebGLCoordinateSystem,
) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  extend({ InstancedMesh: THREE.InstancedMesh })
  const canvas = { width: 80, height: 60, style: {} } as HTMLCanvasElement
  const scene = new THREE.Scene()
  const root = createRoot(canvas)
  const renderer = {
    coordinateSystem,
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
  let frame = 0
  const advance = async (frames = 1) => {
    await act(async () => {
      for (let i = 0; i < frames; i++) store.getState().advance(++frame / FPS)
    })
  }
  return {
    advance,
    async select(field: string, mote?: string, reducedMotion = false) {
      await act(async () => {
        store = root.render(
          createElement(
            StrictMode,
            null,
            createElement(StarField, { field, mote, count: 10, reducedMotion }),
          ),
        )
      })
      await advance()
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
  it('reuses the exact WebGL grain corners across tones without changing triangle order', async () => {
    const scene = await createFieldScene()
    const source = createBackdropMoteForm('grain').geometry
    try {
      const grain = (await scene.select('even', 'pinprick'))!.geometry
      expect(source.getIndex()).toBeNull()
      expect(grain.getAttribute('position').count).toBe(12)
      expect(grain.getIndex()?.count).toBe(20 * 3)
      expect(Object.keys(grain.attributes)).toEqual(['position'])
      const expanded = grain.toNonIndexed()
      expect(new Uint8Array(expanded.getAttribute('position').array.buffer)).toEqual(
        new Uint8Array(source.getAttribute('position').array.buffer),
      )
      expanded.dispose()

      const dispose = vi.spyOn(grain, 'dispose')
      for (const mote of BACKDROP_MOTES.filter((row) => row.form === 'grain')) {
        const mesh = await scene.select('even', mote.key)
        expect(mesh?.geometry, mote.key).toBe(grain)
      }
      expect(dispose).not.toHaveBeenCalled()
      const orb = await scene.select('even', 'orb')
      expect(dispose).toHaveBeenCalledOnce()
      expect(orb?.geometry.getIndex()).toBeNull()
      expect(orb?.geometry.hasAttribute('normal')).toBe(true)
    } finally {
      source.dispose()
      await scene.dispose()
    }
  })

  it('keeps the original non-indexed grain on WebGPU', async () => {
    const scene = await createFieldScene(THREE.WebGPUCoordinateSystem)
    try {
      const grain = (await scene.select('even', 'pinprick'))!.geometry
      expect(grain).toBeInstanceOf(THREE.IcosahedronGeometry)
      expect(grain.getIndex()).toBeNull()
      expect(grain.getAttribute('position').count).toBe(60)
      expect((await scene.select('even', 'ember-dust'))?.geometry).toBe(grain)
    } finally {
      await scene.dispose()
    }
  })

  it('keeps the accumulated spin through tone, form and retired-key previews', async () => {
    const scene = await createFieldScene()
    try {
      const start = (await scene.select('even', 'pinprick'))!
      const original = start.instanceMatrix.array.slice()
      const disposeMaterial = vi.spyOn(start.material, 'dispose')
      const disposeGrain = vi.spyOn(start.geometry, 'dispose')
      const spin = resolveBackdropField('even').spin
      await scene.advance(30 * FPS - 1)
      expect(start.rotation.y).toBeCloseTo(30 * spin, 10)

      const preview = async (field: string, mote: string, frames: number) => {
        const mesh = await scene.select(field, mote)
        expect(mesh?.rotation.y).toBeCloseTo((30 + frames / FPS) * spin, 10)
        expect(mesh?.visible).toBe(true)
        expect(mesh?.count).toBe(10)
        expect(mesh?.instanceMatrix.array).toEqual(original)
      }
      await preview('even', 'ice-spark', 1)
      expect(disposeMaterial).toHaveBeenCalledTimes(1)
      expect(disposeGrain).not.toHaveBeenCalled()
      await preview('even', 'orb', 2)
      expect(disposeGrain).toHaveBeenCalledTimes(1)
      await preview('retired-field', 'retired-mote', 3)
    } finally {
      await scene.dispose()
    }
  })

  it('holds the current angle during reduced-motion previews and resumes from it', async () => {
    const scene = await createFieldScene()
    try {
      await scene.select('even')
      await scene.advance(30 * FPS - 1)
      const spin = resolveBackdropField('even').spin
      const paused = await scene.select('even', 'ice-spark', true)
      await scene.advance(FPS)
      expect(paused?.rotation.y).toBeCloseTo(30 * spin, 10)
      const swapped = await scene.select('even', 'orb', true)
      expect(swapped?.rotation.y).toBeCloseTo(30 * spin, 10)
      const resumed = await scene.select('even', 'orb')
      expect(resumed?.rotation.y).toBeCloseTo((30 + 1 / FPS) * spin, 10)
    } finally {
      await scene.dispose()
    }
  })

  it('restores the same populated Milky Way after an empty field and another populated field', async () => {
    const scene = await createFieldScene()
    try {
      await scene.select('even')
      const direct = await scene.select('milky-way')
      const firstStep = resolveBackdropField('milky-way').spin / FPS
      expect(direct?.rotation.y).toBeCloseTo(firstStep, 10)
      expect(direct?.visible).toBe(true)
      expect(direct?.count).toBe(24)
      const original = direct?.instanceMatrix.array.slice()
      expect(await scene.select('empty')).toBeUndefined()
      const restored = await scene.select('milky-way')
      expect(restored?.rotation.y).toBeCloseTo(firstStep, 10)
      expect(restored?.visible).toBe(true)
      expect(restored?.count).toBe(24)
      expect(restored?.instanceMatrix.array).toEqual(original)
      expect((await scene.select('spiral'))?.count).toBe(20)
      expect((await scene.select('milky-way'))?.instanceMatrix.array).toEqual(original)
    } finally {
      await scene.dispose()
    }
  })

  it('keeps the pinprick profile on the default and retired keys among solid motes', async () => {
    const scene = await createFieldScene()
    try {
      // Ice Spark shares its icosahedron; Orb shares its tone. Neither shares its optical profile.
      for (const mote of ['pinprick', 'ice-spark', 'orb', 'retired']) {
        const mesh = await scene.select('even', mote)
        expect(mesh?.count).toBe(10)
        expect(mesh?.material).toMatchObject({
          transparent: false,
          depthTest: true,
          depthWrite: true,
        })
        const nodes = new Set<THREE.Node>()
        mesh?.material.colorNode?.traverse((node) => nodes.add(node))
        const pinprick = mote === 'pinprick' || mote === 'retired'
        expect(nodes.has(positionGeometry), mote).toBe(pinprick)
        expect(nodes.has(positionViewDirection), mote).toBe(pinprick)
        expect(nodes.has(normalGeometry), mote).toBe(false)
        const methods = [...nodes].map((node) => ('method' in node ? node.method : undefined))
        for (const method of ['dFdx', 'dFdy', 'sqrt']) {
          expect(methods.includes(method), mote).toBe(pinprick)
        }
      }
    } finally {
      await scene.dispose()
    }
  })

  it('filters diffraction in local coordinates without changing its additive depth or spin', async () => {
    const scene = await createFieldScene()
    try {
      const mesh = (await scene.select('even', 'diffraction'))!
      expect(mesh.material).toMatchObject({
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
      })
      const nodes = new Set<THREE.Node>()
      mesh.material.colorNode?.traverse((node) => nodes.add(node))
      expect(nodes.has(positionGeometry)).toBe(true)
      expect(nodes.has(normalGeometry)).toBe(true)
      const methods = [...nodes].map((node) => ('method' in node ? node.method : undefined))
      expect(methods).toEqual(expect.arrayContaining(['dFdx', 'dFdy']))

      await scene.advance(FPS - 1)
      const paused = await scene.select('even', 'diffraction', true)
      expect(paused).toBe(mesh)
      expect(mesh.rotation.y).toBeCloseTo(resolveBackdropField('even').spin, 10)
      expect(mesh.count).toBe(10)
    } finally {
      await scene.dispose()
    }
  })
})
