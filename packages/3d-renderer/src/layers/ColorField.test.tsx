import { act, createRoot, extend, type RootState, type RootStore } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ColorField,
  NEBULA_GAS_CLOCK,
  NEBULA_GAS_MAX_STEP,
  type ColorFieldProps,
} from './ColorField.tsx'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'

extend({ InstancedMesh: THREE.InstancedMesh })

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(() => vi.unstubAllGlobals())

async function createFieldHarness() {
  const canvas = {
    width: 800,
    height: 600,
    style: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLCanvasElement
  // The reconciler and three objects are real; only the backend that would require a GPU is a stub.
  const renderer = {
    render: vi.fn(),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    xr: {
      isPresenting: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    renderLists: { dispose: vi.fn() },
    forceContextLoss: vi.fn(),
    domElement: canvas,
  }
  const camera = new THREE.PerspectiveCamera(60, 800 / 600, 0.1, 1000)
  camera.position.set(0, 0, 10)
  camera.updateMatrixWorld()
  const props = {
    positions: { current: new Float32Array([1, 2, 3, 4, 5, 6]), version: 1 },
    count: 2,
    nodeIndices: new Int32Array([0, 1]),
    radii: new Float32Array([2, 3]),
    tints: new Float32Array([0.2, 0.3, 0.4, 0.4, 0.3, 0.2]),
    resolution: 8,
    falloffExponent: 2,
    baseIntensity: 0.5,
  }
  // R3F owns this deprecated clock internally. Assert its known diagnostic rather than leaking it.
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  let root: ReturnType<typeof createRoot>
  try {
    root = createRoot(canvas)
    await root.configure({
      gl: renderer as unknown as RootState['gl'],
      camera,
      frameloop: 'never',
      dpr: 1,
      size: { width: 800, height: 600, top: 0, left: 0 },
    })
    expect(warning.mock.calls).toEqual([
      ['THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.'],
    ])
  } finally {
    warning.mockRestore()
  }
  let store: RootStore
  let timestamp = 0
  return {
    props,
    camera,
    async render(key = 'field', channels: Partial<ColorFieldProps> = {}) {
      await act(async () => {
        store = root.render(<ColorField key={key} {...props} {...channels} />)
      })
    },
    mesh() {
      const mesh = store.getState().scene.children.find((child) => 'isInstancedMesh' in child)
      expect(mesh).toBeInstanceOf(THREE.InstancedMesh)
      return mesh as THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>
    },
    async frame(step = 1 / 60) {
      await act(async () => store.getState().advance((timestamp += step)))
    },
    async unmount() {
      await act(async () => {
        root.render(null)
      })
    },
    async dispose() {
      vi.useFakeTimers()
      try {
        await act(async () => root.unmount())
        await vi.runOnlyPendingTimersAsync()
      } finally {
        vi.useRealTimers()
      }
    },
  }
}

describe('ColorField settled-frame lifecycle', () => {
  it('preserves the populated mesh across 20 unchanged React rerenders without matrix uploads', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      const mesh = field.mesh()
      // Spy after construction: InstancedMesh writes its initial identity matrices in its constructor.
      const matrixWrites = vi.spyOn(mesh, 'setMatrixAt')
      await field.frame()
      expect(matrixWrites).toHaveBeenCalledTimes(field.props.count)
      expect(mesh.count).toBe(field.props.count)
      expect(mesh.visible).toBe(true)
      const matrices = Array.from(mesh.instanceMatrix.array)
      const uploadedVersion = mesh.instanceMatrix.version
      matrixWrites.mockClear()

      for (let rerender = 0; rerender < 20; rerender += 1) {
        await field.render()
        expect(field.mesh()).toBe(mesh)
        expect(mesh.count).toBe(field.props.count)
        expect(mesh.visible).toBe(true)
        await field.frame()
        expect(mesh.count).toBe(field.props.count)
        expect(mesh.visible).toBe(true)
        expect(Array.from(mesh.instanceMatrix.array)).toEqual(matrices)
        expect(mesh.instanceMatrix.version).toBe(uploadedVersion)
      }
      expect(matrixWrites).not.toHaveBeenCalled()
    } finally {
      await field.dispose()
    }
  })

  it('updates camera and buffer changes while a genuine remount waits for its first composition', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      const mesh = field.mesh()
      await field.frame()
      const initial = Array.from(mesh.instanceMatrix.array)
      const matrixWrites = vi.spyOn(mesh, 'setMatrixAt')
      const uploadedVersion = mesh.instanceMatrix.version

      field.camera.rotation.z = 0.1
      field.camera.updateMatrixWorld()
      await field.frame()
      expect(matrixWrites).toHaveBeenCalledTimes(field.props.count)
      expect(Array.from(mesh.instanceMatrix.array)).not.toEqual(initial)
      expect(mesh.instanceMatrix.version).toBe(uploadedVersion + 1)
      matrixWrites.mockClear()

      field.props.positions.current[0] = 7
      field.props.positions.version += 1
      await field.frame()
      expect(matrixWrites).toHaveBeenCalledTimes(field.props.count)
      expect(mesh.instanceMatrix.array[12]).toBe(7)
      const updated = Array.from(mesh.instanceMatrix.array)
      const updatedVersion = mesh.instanceMatrix.version
      matrixWrites.mockClear()
      await field.frame()
      expect(matrixWrites).not.toHaveBeenCalled()
      expect(mesh.instanceMatrix.version).toBe(updatedVersion)

      await field.render('remounted')
      const remounted = field.mesh()
      expect(remounted).not.toBe(mesh)
      expect(remounted.count).toBe(0)
      expect(remounted.visible).toBe(false)
      const remountWrites = vi.spyOn(remounted, 'setMatrixAt')
      await field.frame()
      expect(remountWrites).toHaveBeenCalledTimes(field.props.count)
      expect(remounted.count).toBe(field.props.count)
      expect(remounted.visible).toBe(true)
      expect(Array.from(remounted.instanceMatrix.array)).toEqual(updated)
    } finally {
      await field.dispose()
    }
  })
})

describe('ColorField resource ownership', () => {
  it('uploads unchanged tint and radius channels when resolution replaces the geometry', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      await field.frame()
      const initial = field.mesh()
      const matrices = Array.from(initial.instanceMatrix.array)

      field.props.resolution = 12
      await field.render()
      const changed = field.mesh()
      expect(changed.geometry).not.toBe(initial.geometry)
      expect(changed.geometry.getAttribute('aFieldTint')?.array).toEqual(field.props.tints)
      expect(changed.geometry.getAttribute('aFieldRadius')?.array).toEqual(field.props.radii)
      await field.frame()
      expect(Array.from(changed.instanceMatrix.array)).toEqual(matrices)
      expect(changed.count).toBe(field.props.count)
      expect(changed.visible).toBe(true)
    } finally {
      await field.dispose()
    }
  })

  it.each([
    {
      name: 'resolution-only',
      change: { resolution: 12 },
      geometryChanges: true,
      materialChanges: false,
    },
    {
      name: 'falloff-only',
      change: { falloffExponent: 3 },
      geometryChanges: false,
      materialChanges: true,
    },
    {
      name: 'intensity-only',
      change: { baseIntensity: 0.75 },
      geometryChanges: false,
      materialChanges: true,
    },
    {
      name: 'both-resource replacement',
      change: { resolution: 12, falloffExponent: 3 },
      geometryChanges: true,
      materialChanges: true,
    },
    { name: 'genuine keyed remount', change: {}, geometryChanges: true, materialChanges: true },
  ])(
    'disposes only departed resources on $name and releases current resources once on unmount',
    async ({ name, change, geometryChanges, materialChanges }) => {
      const field = await createFieldHarness()
      try {
        await field.render()
        await field.frame()
        const initial = field.mesh()
        const initialGeometryDisposed = vi.fn()
        const initialMaterialDisposed = vi.fn()
        initial.geometry.addEventListener('dispose', initialGeometryDisposed)
        initial.material.addEventListener('dispose', initialMaterialDisposed)
        const matrices = Array.from(initial.instanceMatrix.array)

        await field.render()
        await field.frame()
        expect(field.mesh()).toBe(initial)
        expect(initialGeometryDisposed).not.toHaveBeenCalled()
        expect(initialMaterialDisposed).not.toHaveBeenCalled()

        Object.assign(field.props, change)
        await field.render(name === 'genuine keyed remount' ? 'remounted' : 'field')
        const changed = field.mesh()
        expect(changed.geometry === initial.geometry).toBe(!geometryChanges)
        expect(changed.material === initial.material).toBe(!materialChanges)
        expect(initialGeometryDisposed).toHaveBeenCalledTimes(geometryChanges ? 1 : 0)
        expect(initialMaterialDisposed).toHaveBeenCalledTimes(materialChanges ? 1 : 0)
        const currentGeometryDisposed = vi.fn()
        const currentMaterialDisposed = vi.fn()
        changed.geometry.addEventListener('dispose', currentGeometryDisposed)
        changed.material.addEventListener('dispose', currentMaterialDisposed)
        const tint = changed.geometry.getAttribute('aFieldTint') as THREE.InstancedBufferAttribute
        const radius = changed.geometry.getAttribute(
          'aFieldRadius',
        ) as THREE.InstancedBufferAttribute
        expect(tint?.array).toEqual(field.props.tints)
        expect(radius?.array).toEqual(field.props.radii)
        await field.frame()
        expect(Array.from(changed.instanceMatrix.array)).toEqual(matrices)
        expect(changed.count).toBe(field.props.count)
        expect(changed.visible).toBe(true)
        const matrixWrites = vi.spyOn(changed, 'setMatrixAt')
        const matrixVersion = changed.instanceMatrix.version
        const tintVersion = tint.version
        const radiusVersion = radius.version
        await field.render(name === 'genuine keyed remount' ? 'remounted' : 'field')
        await field.frame()
        expect(field.mesh()).toBe(changed)
        expect(matrixWrites).not.toHaveBeenCalled()
        expect(changed.instanceMatrix.version).toBe(matrixVersion)
        expect(tint.version).toBe(tintVersion)
        expect(radius.version).toBe(radiusVersion)
        expect(currentGeometryDisposed).not.toHaveBeenCalled()
        expect(currentMaterialDisposed).not.toHaveBeenCalled()

        await field.unmount()
        expect(currentGeometryDisposed).toHaveBeenCalledOnce()
        expect(currentMaterialDisposed).toHaveBeenCalledOnce()
        expect(initialGeometryDisposed).toHaveBeenCalledOnce()
        expect(initialMaterialDisposed).toHaveBeenCalledOnce()
        await field.dispose()
        expect(currentGeometryDisposed).toHaveBeenCalledOnce()
        expect(currentMaterialDisposed).toHaveBeenCalledOnce()
      } finally {
        await field.dispose()
      }
    },
  )
})

function contributorChannels(count: number) {
  return {
    count,
    nodeIndices: Int32Array.from({ length: count }, (_, slot) => slot),
    radii: Float32Array.from({ length: count }, (_, slot) => 1 + slot / 8),
    tints: Float32Array.from({ length: count * 3 }, (_, index) => (index % 7) / 8),
  }
}

describe('ColorField contributor publication', () => {
  it('preserves caller arrays across replacement, palette-only changes and replay', async () => {
    const field = await createFieldHarness()
    const a = contributorChannels(1)
    const b = { ...a, tints: new Float32Array([0.75, 0.5, 0.25]), radii: new Float32Array([7]) }
    const originalTint = a.tints.slice()
    const originalRadius = a.radii.slice()
    try {
      await field.render('field', a)
      await field.frame()
      const mesh = field.mesh()
      const tint = mesh.geometry.getAttribute('aFieldTint') as THREE.InstancedBufferAttribute
      const radius = mesh.geometry.getAttribute('aFieldRadius') as THREE.InstancedBufferAttribute
      const matrixVersion = mesh.instanceMatrix.version
      const radiusVersion = radius.version
      await field.render('field', { ...a, tints: b.tints })
      await field.frame()
      expect(tint.array).toEqual(b.tints)
      expect(mesh.instanceMatrix.version).toBe(matrixVersion)
      expect.soft(radius.version).toBe(radiusVersion)
      await field.render('field', b)
      await field.frame()
      expect(radius.getX(0)).toBe(7)
      expect.soft(a.tints).toEqual(originalTint)
      expect.soft(a.radii).toEqual(originalRadius)
      await field.render('field', a)
      await field.frame()
      expect.soft(tint.array).toEqual(originalTint)
      expect(radius.array).toEqual(originalRadius)
    } finally {
      await field.dispose()
    }
  })

  it('withholds incomplete channels and recovers with the same inputs and mesh', async () => {
    const field = await createFieldHarness()
    const complete = contributorChannels(3)
    const partial = [
      { tints: null },
      { tints: new Float32Array(8) },
      { radii: null },
      { radii: new Float32Array(2) },
      { nodeIndices: null },
      { nodeIndices: new Int32Array(2) },
    ]
    try {
      await field.render('field', contributorChannels(1))
      await field.frame()
      for (const missing of partial) {
        await field.render('field', { ...complete, ...missing })
        const mesh = field.mesh()
        expect(mesh.visible).toBe(false)
        expect(mesh.count).toBe(0)
        await field.frame()
        expect(mesh.visible).toBe(false)
        expect(mesh.count).toBe(0)
        await field.render('field', complete)
        await field.frame()
        expect(field.mesh()).toBe(mesh)
        expect(mesh.visible).toBe(true)
        expect(mesh.count).toBe(3)
        expect(mesh.geometry.getAttribute('aFieldTint').count).toBeGreaterThanOrEqual(3)
        expect(mesh.geometry.getAttribute('aFieldRadius').count).toBeGreaterThanOrEqual(3)
      }
      // Recovery can commit before the frame loop has observed the incomplete input.
      await field.render('field', { ...complete, tints: null })
      await field.render('field', complete)
      await field.frame()
      expect(field.mesh().visible).toBe(true)
      expect(field.mesh().count).toBe(3)
    } finally {
      await field.dispose()
    }
  })

  it('keeps the active prefix valid through growth, shrink and an empty field', async () => {
    const field = await createFieldHarness()
    field.props.positions.current = Float32Array.from({ length: 96 * 3 }, (_, i) => i)
    try {
      for (const count of [0, 1, 3, 96, 3, 1, 0]) {
        const channels = contributorChannels(count)
        await field.render('field', channels)
        await field.frame()
        const mesh = field.mesh()
        expect(mesh.visible).toBe(count > 0)
        expect(mesh.count).toBe(count)
        if (!count) continue
        const tint = mesh.geometry.getAttribute('aFieldTint') as THREE.InstancedBufferAttribute
        const radius = mesh.geometry.getAttribute('aFieldRadius') as THREE.InstancedBufferAttribute
        expect(tint.array.slice(0, count * 3)).toEqual(channels.tints)
        expect(radius.array.slice(0, count)).toEqual(channels.radii)
        expect(mesh.instanceMatrix.array[(count - 1) * 16 + 12]).toBe((count - 1) * 3)
      }
    } finally {
      await field.dispose()
    }
  })
})

type FieldMaterial = THREE.MeshBasicNodeMaterial

function graphNodes(node: THREE.Node | null | undefined) {
  const nodes = new Set<THREE.Node>()
  node?.traverse((child) => nodes.add(child))
  return nodes
}

type ClockNode = THREE.Node & { readonly isUniformNode?: boolean; value: number }

function gasClock(material: THREE.Material) {
  const clocks = [...graphNodes((material as FieldMaterial).opacityNode)].filter(
    (node): node is ClockNode =>
      (node as ClockNode).isUniformNode === true && node.name === NEBULA_GAS_CLOCK,
  )
  expect(clocks).toHaveLength(1)
  return clocks[0]!
}

describe('ColorField gas drift', () => {
  it('feeds the clock to the opacity alone and leaves the tint path as it was', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      const material = field.mesh().material as FieldMaterial
      const clock = gasClock(material)
      expect(graphNodes(material.colorNode).has(clock)).toBe(false)
      expect(material).toMatchObject({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      })
      expect(field.mesh().renderOrder).toBe(-2)
    } finally {
      await field.dispose()
    }
  })

  it('advances by the clamped frame delta, even on frames that upload no matrix', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      const mesh = field.mesh()
      const clock = gasClock(mesh.material)
      expect(clock.value).toBe(0)
      await field.frame()
      const uploaded = mesh.instanceMatrix.version
      const matrixWrites = vi.spyOn(mesh, 'setMatrixAt')
      let expected = clock.value
      expect(expected).toBeCloseTo(1 / 60, 9)
      // Settled frames skip the matrix upload; the gas still walks, and a stall walks one step.
      for (const step of [1 / 60, 1 / 30, 0.1, 0.5, 3, 1 / 60]) {
        await field.frame(step)
        expected += Math.min(step, NEBULA_GAS_MAX_STEP)
        expect(clock.value).toBeCloseTo(expected, 9)
      }
      expect(NEBULA_GAS_MAX_STEP).toBe(0.1)
      expect(matrixWrites).not.toHaveBeenCalled()
      expect(mesh.instanceMatrix.version).toBe(uploaded)
      // A field with no contributors draws nothing, and its gas keeps walking all the same.
      await field.render('field', contributorChannels(0))
      await field.frame(0.05)
      expect(field.mesh().visible).toBe(false)
      expect(clock.value).toBeCloseTo(expected + 0.05, 9)
    } finally {
      await field.dispose()
    }
  })

  it('holds the frozen frame under reduced motion and resumes from it on the same material', async () => {
    const field = await createFieldHarness()
    try {
      await field.render()
      const material = field.mesh().material
      const clock = gasClock(material)
      await field.frame(0.05)
      await field.frame(0.05)
      expect(clock.value).toBeCloseTo(0.1, 9)
      await field.render('field', { reducedMotion: true })
      expect(field.mesh().material).toBe(material)
      for (const step of [1 / 60, 0.05, 2, 1 / 60]) {
        await field.frame(step)
        expect(clock.value).toBe(REDUCED_MOTION_FROZEN_TIME)
      }
      await field.render('field', { reducedMotion: false })
      expect(field.mesh().material).toBe(material)
      await field.frame(0.05)
      expect(clock.value).toBeCloseTo(REDUCED_MOTION_FROZEN_TIME + 0.05, 9)
      await field.frame(0.05)
      expect(clock.value).toBeCloseTo(REDUCED_MOTION_FROZEN_TIME + 0.1, 9)
    } finally {
      await field.dispose()
    }
  })
})
