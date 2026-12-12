import { createElement, StrictMode } from 'react'
import { act, createRoot, extend, type RootState, type RootStore } from '@react-three/fiber'
import { normalGeometry, positionGeometry, positionViewDirection } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { resolveBackdropField } from '../assets/backdrop/backdrop-fields.ts'
import { BACKDROP_MOTES, createBackdropMoteForm } from '../assets/backdrop/backdrop-motes.ts'
import { FieldMatrices } from './field-geometry.ts'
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
  const ownerDocument = Object.assign(new EventTarget(), { hidden: false })
  const canvas = Object.assign({ width: 80, height: 60, style: {} } as HTMLCanvasElement, {
    ownerDocument,
    isConnected: true,
  })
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
  // Keep R3F's live loop parked in the fixture. The fake renderer never completes
  // a draw until a test fires the captured Object3D callback.
  let queuedFrame: FrameRequestCallback | undefined
  const requestFrame = vi.fn((next: FrameRequestCallback) => {
    queuedFrame = next
    return 1
  })
  const advance = async (frames = 1) => {
    await act(async () => {
      for (let i = 0; i < frames; i++) store.getState().advance(++frame / FPS)
    })
  }
  return {
    advance,
    render: renderer.render,
    canvas,
    requestFrame,
    setActive(active: boolean) {
      vi.stubGlobal('requestAnimationFrame', requestFrame)
      vi.stubGlobal('cancelAnimationFrame', vi.fn())
      store.getState().setFrameloop(active ? 'always' : 'never')
    },
    afterRender(mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>) {
      const { gl, camera } = store.getState()
      return mesh.onAfterRender.bind(
        mesh,
        gl,
        scene,
        camera,
        mesh.geometry,
        mesh.material,
        new THREE.Group(),
      )
    },
    async select(field: string, mote?: string, reducedMotion = false, count = 10, radius?: number) {
      await act(async () => {
        store = root.render(
          createElement(
            StrictMode,
            null,
            createElement(StarField, { field, mote, count, radius, reducedMotion }),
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
        queuedFrame?.(0)
        await vi.runOnlyPendingTimersAsync()
      } finally {
        vi.useRealTimers()
        vi.unstubAllGlobals()
      }
    },
  }
}

describe('star field selection', () => {
  it.each([STAR_FIELD_PROFILE.web, STAR_FIELD_PROFILE.mobile])(
    'shares four columns of the same array across material builds ($count instances)',
    ({ count }) => {
      const matrices = new FieldMatrices()
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16)
      const view = matrices.bind(attribute)
      const offsets: number[] = []
      const buffers = new Set<THREE.InstancedInterleavedBuffer>()
      view.traverse((node) => {
        if (
          node instanceof THREE.BufferAttributeNode &&
          node.value instanceof THREE.InstancedInterleavedBuffer
        ) {
          offsets.push(node.bufferOffset)
          buffers.add(node.value)
        }
      })
      expect(offsets).toEqual([0, 4, 8, 12])
      expect(buffers.size).toBe(1)
      const [buffer] = buffers
      expect(buffer?.array).toBe(attribute.array)
      expect(buffer?.stride).toBe(16)
      expect(matrices.bind(attribute)).toBe(view)
      expect(buffer?.version).toBe(0)
      matrices.changed()
      expect(buffer?.version).toBe(1)
      expect(matrices.bind(attribute)).toBe(view)
    },
  )

  it.each([THREE.WebGLCoordinateSystem, THREE.WebGPUCoordinateSystem])(
    'keeps the same matrix storage and version on a tone change (%i)',
    async (api) => {
      const scene = await createFieldScene(api)
      try {
        const initial = (await scene.select('even', 'ice-spark'))!
        const { instanceMatrix, geometry, material } = initial
        const { version } = instanceMatrix
        const write = vi.spyOn(initial, 'setMatrixAt')
        const dispose = vi.spyOn(material, 'dispose')
        for (const mote of ['ice-spark', 'ember-dust', 'ice-spark', 'retired']) {
          const mesh = (await scene.select('even', mote))!
          expect(mesh === initial).toBe(true)
          expect(mesh.geometry).toBe(geometry)
          expect(mesh.instanceMatrix).toBe(instanceMatrix)
          expect(mesh.instanceMatrix.version).toBe(version)
        }
        expect(write).not.toHaveBeenCalled()
        expect(dispose).toHaveBeenCalledOnce()
        expect(initial.material).not.toBe(material)
        await scene.advance(30)
        expect(initial.instanceMatrix.version).toBe(version)
      } finally {
        await scene.dispose()
      }
    },
  )

  it('keeps the matching WebGL program alive through the first replacement draw only', async () => {
    const scene = await createFieldScene()
    try {
      const even = (await scene.select('even', 'ice-spark'))!
      scene.setActive(true)
      const retire = vi.spyOn(even.material, 'dispose')
      const geometry = vi.spyOn(even.geometry, 'dispose')
      const remove = vi.spyOn(scene.canvas.ownerDocument, 'removeEventListener')
      const scheduled = scene.requestFrame.mock.calls.length
      const packed = (await scene.select('packed', 'ice-spark'))!
      expect(geometry).toHaveBeenCalledOnce()
      expect(retire).not.toHaveBeenCalled()
      const callback = packed.onAfterRender
      const draw = scene.afterRender(packed)
      draw()
      expect(retire).toHaveBeenCalledOnce()
      expect(remove).toHaveBeenCalledWith('visibilitychange', callback)
      expect(scene.requestFrame).toHaveBeenCalledTimes(scheduled)
      expect(packed.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender)
      draw()
      expect(retire).toHaveBeenCalledOnce()

      const tone = vi.spyOn(packed.material, 'dispose')
      await scene.select('even', 'ember-dust')
      expect(tone).toHaveBeenCalledOnce()
    } finally {
      await scene.dispose()
    }
  })

  it('releases pending materials on another change, empty field and unmount', async () => {
    const scene = await createFieldScene()
    const last = vi.fn()
    try {
      const even = (await scene.select('even', 'ice-spark'))!
      scene.setActive(true)
      const retire = vi.spyOn(even.material, 'dispose')
      const packed = (await scene.select('packed', 'ice-spark'))!
      const release = vi.spyOn(packed.material, 'dispose')
      const stale = scene.afterRender(packed)
      const next = (await scene.select('even', 'ice-spark'))!
      expect(retire).toHaveBeenCalledOnce()
      expect(packed.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender)
      stale()
      expect(retire).toHaveBeenCalledOnce()
      expect(release).not.toHaveBeenCalled()
      await scene.select('empty', 'ice-spark')
      expect(release).toHaveBeenCalledOnce()
      expect(next.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender)
      const restored = (await scene.select('even', 'ice-spark'))!
      restored.material.addEventListener('dispose', last)
      await scene.select('packed', 'ice-spark')
      expect(last).not.toHaveBeenCalled()
    } finally {
      await scene.dispose()
    }
    expect(last).toHaveBeenCalledOnce()
  })

  it.each(['hide', 'detach', 'park'])('retires before a missing draw on %s', async (reason) => {
    const scene = await createFieldScene()
    try {
      const even = (await scene.select('even', 'ice-spark'))!
      scene.setActive(true)
      const retire = vi.spyOn(even.material, 'dispose')
      const packed = (await scene.select('packed', 'ice-spark'))!
      expect(retire).not.toHaveBeenCalled()
      if (reason === 'hide') {
        scene.canvas.ownerDocument.hidden = true
        scene.canvas.ownerDocument.dispatchEvent(new Event('visibilitychange'))
      } else if (reason === 'detach') {
        packed.removeFromParent()
        scene.canvas.isConnected = false
      } else scene.setActive(false)
      expect(retire).toHaveBeenCalledOnce()
      expect(packed.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender)
      const release = vi.spyOn(packed.material, 'dispose')
      await scene.select('even', 'ice-spark')
      expect(release).toHaveBeenCalledOnce()
    } finally {
      await scene.dispose()
    }
  })

  it('retires immediately on WebGPU even if the next field uses the same shader', async () => {
    const scene = await createFieldScene(THREE.WebGPUCoordinateSystem)
    try {
      const even = (await scene.select('even', 'ice-spark'))!
      scene.setActive(true)
      const retire = vi.spyOn(even.material, 'dispose')
      await scene.select('packed', 'ice-spark')
      expect(retire).toHaveBeenCalledOnce()
    } finally {
      await scene.dispose()
    }
  })

  it('marks a same-count scatter change before the first draw of the new field', async () => {
    const scene = await createFieldScene()
    const update = vi.spyOn(FieldMatrices.prototype, 'changed')
    try {
      const band = (await scene.select('milky-way', 'pinprick'))!
      const positions = band.instanceMatrix.array.slice()
      const version = band.instanceMatrix.version
      update.mockClear()
      scene.render.mockClear()
      const packed = (await scene.select('packed', 'pinprick'))!
      expect(packed.instanceMatrix).toBe(band.instanceMatrix)
      expect(packed.instanceMatrix.version).toBe(version + 1)
      expect(packed.instanceMatrix.array).not.toEqual(positions)
      expect(update).toHaveBeenCalledBefore(scene.render)
      await scene.advance(30)
      expect(update).toHaveBeenCalledOnce()
    } finally {
      update.mockRestore()
      await scene.dispose()
    }
  })

  it('retires the geometry alongside each replaced matrix, including empty and unmount', async () => {
    const scene = await createFieldScene()
    const last = vi.fn()
    try {
      const start = (await scene.select('even', 'ice-spark'))!
      const dispose = vi.spyOn(start.geometry, 'dispose')
      const original = start.instanceMatrix.array.slice()
      const resized = (await scene.select('even', 'ice-spark', false, 10, 100))!
      expect(resized.instanceMatrix).toBe(start.instanceMatrix)
      expect(resized.instanceMatrix.array).not.toEqual(original)
      expect(resized.rotation.y).toBeCloseTo((2 * resolveBackdropField('even').spin) / FPS, 10)

      const packed = (await scene.select('packed', 'ice-spark'))!
      expect(dispose).toHaveBeenCalledOnce()
      expect(packed.instanceMatrix.count).toBe(24)
      expect(packed.geometry).not.toBe(start.geometry)
      const close = vi.spyOn(packed.geometry, 'dispose')
      expect(await scene.select('empty', 'ice-spark')).toBeUndefined()
      expect(close).toHaveBeenCalledOnce()
      const restored = (await scene.select('even', 'ice-spark'))!
      expect(restored.instanceMatrix.array).toEqual(original)
      const next = vi.spyOn(restored.geometry, 'dispose')
      const changed = (await scene.select('even', 'ice-spark', false, 12))!
      expect(changed.instanceMatrix.count).toBe(12)
      expect(next).toHaveBeenCalledOnce()
      changed.geometry.addEventListener('dispose', last)
    } finally {
      await scene.dispose()
    }
    expect(last).toHaveBeenCalledOnce()
  })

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
