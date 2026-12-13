import { Component, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import {
  act,
  createRoot,
  extend,
  useThree,
  type RootState,
  type RootStore,
} from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { VisualBodySource } from '../asset-source.ts'
import { createFilamentBodySource } from '../assets/bodies/filament-body.ts'
import { FILAMENT_VERTEX_COLOR } from './ribbon-contract.ts'
import { FatLineLayer } from './FatLineLayer.tsx'
import { InstancedNodeLayer } from './InstancedNodeLayer.tsx'

extend({ InstancedMesh: THREE.InstancedMesh })

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(() => vi.unstubAllGlobals())

class Boundary extends Component<{ caught: Error[]; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    this.props.caught.push(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

async function ribbonHarness() {
  const canvas = {
    width: 80,
    height: 60,
    style: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLCanvasElement
  const gl = {
    domElement: canvas,
    setSize() {},
    setPixelRatio() {},
    render() {},
    xr: { isPresenting: false, addEventListener() {}, removeEventListener() {} },
    renderLists: { dispose() {} },
    forceContextLoss() {},
  } as unknown as RootState['gl']
  const caught: Error[] = []
  const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const root = createRoot(canvas)
  try {
    await root.configure({
      gl,
      dpr: 1,
      frameloop: 'never',
      size: { width: 80, height: 60, left: 0, top: 0 },
    })
    expect(warning.mock.calls).toEqual([
      ['THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.'],
    ])
  } finally {
    warning.mockRestore()
  }
  let store: RootStore
  let time = 0
  async function renderChild(child: ReactNode) {
    await act(async () => {
      store = root.render(<Boundary caught={caught}>{child}</Boundary>)
    })
  }
  return {
    caught,
    renderChild,
    render(source: VisualBodySource | null) {
      return renderChild(source && ribbon(source))
    },
    async frame() {
      await act(async () => store.getState().advance((time += 1 / 60)))
    },
    camera() {
      return store.getState().camera
    },
    resize(height: number, dpr: number) {
      store.getState().setSize(1080, height)
      store.getState().setDpr(dpr)
    },
    mesh() {
      return store.getState().scene.children.find((child) => child instanceof THREE.Mesh)
    },
    async dispose() {
      vi.useFakeTimers()
      try {
        await act(async () => root.unmount())
        await vi.runOnlyPendingTimersAsync()
        expect(diagnostic.mock.calls.map((args) => args[0])).toEqual(caught)
      } finally {
        vi.useRealTimers()
        diagnostic.mockRestore()
      }
    },
  }
}

function ribbon(source: VisualBodySource) {
  return (
    <FatLineLayer
      source={source}
      bodyId="filament"
      positions={{ current: new Float32Array([1, 2, 3, 4, 6, 5]), version: 1 }}
      endpointPairs={[0, 1]}
      count={1}
      widths={[0.2]}
      colors={[1, 0.5, 0.25]}
    />
  )
}

function observe(resource: THREE.Material | THREE.BufferGeometry) {
  const disposed = vi.fn()
  resource.addEventListener('dispose', disposed)
  return disposed
}

function deferredSource() {
  let resolve!: (object: THREE.Object3D) => void
  let reject!: (error: Error) => void
  const promise = new Promise<THREE.Object3D>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function sourceTree() {
  const geometry = new THREE.BoxGeometry()
  const retained = new THREE.MeshBasicNodeMaterial()
  const discarded = new THREE.MeshBasicNodeMaterial()
  const body = new THREE.Mesh(geometry, retained)
  const childGeometry = new THREE.BufferGeometry()
  body.add(
    new THREE.Mesh(childGeometry, [retained, discarded]),
    new THREE.Mesh(geometry, discarded),
  )
  return {
    body,
    retained,
    rootGeometry: observe(geometry),
    childGeometry: observe(childGeometry),
    kept: observe(retained),
    extra: observe(discarded),
  }
}

it('keeps only the live ribbon material and releases shared source resources once', async () => {
  const view = await ribbonHarness()
  const first = sourceTree()
  const next = sourceTree()
  try {
    await view.render({ resolve: () => first.body })
    expect(view.mesh()?.material).toBe(first.retained)
    expect(view.mesh()?.geometry).not.toBe(first.body.geometry)
    expect(first.rootGeometry).toHaveBeenCalledOnce()
    expect(first.childGeometry).toHaveBeenCalledOnce()
    expect(first.extra).toHaveBeenCalledOnce()
    expect(first.kept).not.toHaveBeenCalled()
    await view.render({ resolve: () => next.body })
    expect(view.mesh()?.material).toBe(next.retained)
    expect(first.kept).toHaveBeenCalledOnce()
    expect(next.kept).not.toHaveBeenCalled()
    await view.render(null)
    expect(next.kept).toHaveBeenCalledOnce()
    expect(view.caught).toEqual([])
  } finally {
    await view.dispose()
  }
})

it.each(['replacement', 'unmount'])('releases a late shared tree after %s', async (reason) => {
  const view = await ribbonHarness()
  const late = sourceTree()
  const current = reason === 'replacement' ? sourceTree() : null
  const deferred = deferredSource()
  try {
    await view.render({ resolve: () => deferred.promise })
    await view.render(current ? { resolve: () => current.body } : null)
    await act(async () => deferred.resolve(late.body))
    expect(view.mesh()?.material).toBe(current?.retained)
    for (const event of [late.rootGeometry, late.childGeometry, late.kept, late.extra]) {
      expect(event).toHaveBeenCalledOnce()
    }
    expect(view.caught).toEqual([])
  } finally {
    await view.dispose()
  }
})

it('releases a source without a root mesh and leaves the ribbon unmounted', async () => {
  const view = await ribbonHarness()
  const tree = sourceTree()
  try {
    await view.render({ resolve: () => new THREE.Group().add(tree.body) })
    expect(view.mesh()).toBeUndefined()
    for (const event of [tree.rootGeometry, tree.childGeometry, tree.kept, tree.extra]) {
      expect(event).toHaveBeenCalledOnce()
    }
    expect(view.caught).toEqual([])
  } finally {
    await view.dispose()
  }
})

it('releases incompatible grouped materials and reports the current source failure to the boundary', async () => {
  const view = await ribbonHarness()
  const first = new THREE.MeshBasicNodeMaterial()
  const second = new THREE.MeshBasicNodeMaterial()
  const geo = new THREE.BoxGeometry()
  for (const group of geo.groups) group.materialIndex = (group.materialIndex ?? 0) % 2
  const root = new THREE.Mesh(geo, [first, second])
  root.add(new THREE.Mesh(geo, first))
  const disposals = [geo, first, second].map(observe)
  try {
    await view.render({ resolve: () => root })
    expect(view.mesh()).toBeUndefined()
    expect(view.caught).toHaveLength(1)
    expect(view.caught[0]?.message).toMatch(/filament.*single material/i)
    for (const event of disposals) expect(event).toHaveBeenCalledOnce()
  } finally {
    await view.dispose()
  }
})

it('propagates the original current rejection and ignores an obsolete rejection', async () => {
  const view = await ribbonHarness()
  const pending = deferredSource()
  const current = new Error('current filament')
  try {
    await view.render({ resolve: () => pending.promise })
    await view.render({ resolve: () => Promise.reject(current) })
    await act(async () => pending.reject(new Error('obsolete filament')))
    expect(view.caught).toEqual([current])
    expect(view.mesh()).toBeUndefined()
  } finally {
    await view.dispose()
  }
})

it.each(['ribbon', 'instanced'])(
  'releases a resolved %s removed before its first commit',
  async (kind) => {
    const view = await ribbonHarness()
    const tree = sourceTree()
    function Parent() {
      const [shown, setShown] = useState(true)
      const source = useMemo(
        () => ({
          resolve() {
            // The resolver queues adoption, then the parent removes the layer in the same React batch.
            queueMicrotask(() => queueMicrotask(() => setShown(false)))
            return tree.body
          },
        }),
        [],
      )
      if (!shown) return null
      return kind === 'ribbon' ? (
        ribbon(source)
      ) : (
        <InstancedNodeLayer
          source={source}
          bodyId="node"
          count={1}
          positions={{ current: new Float32Array([0, 0, 0]), version: 1 }}
        />
      )
    }
    try {
      await view.renderChild(<Parent />)
      expect(view.mesh()).toBeUndefined()
      for (const event of [tree.rootGeometry, tree.childGeometry, tree.kept, tree.extra]) {
        expect(event).toHaveBeenCalledOnce()
      }
      expect(view.caught).toEqual([])
    } finally {
      await view.dispose()
    }
  },
)

// R3F may draw between React's layout and passive effects.
function ReadCommittedRibbon({ observe }: { observe: (mesh: THREE.Mesh) => void }) {
  const scene = useThree((state) => state.scene)
  useLayoutEffect(() => {
    const mesh = scene.children.find((object) => object instanceof THREE.Mesh)
    if (mesh) observe(mesh)
  }, [scene, observe])
  return null
}

async function ribbonCounts() {
  const view = await ribbonHarness()
  const source = { resolve: () => sourceTree().body }
  const positions: { current: Float32Array | null; version: number } = {
    current: new Float32Array([1, 2, 3, 4, 6, 5]),
    version: 1,
  }
  const endpoints = new Uint32Array([0, 1, 0, 1, 1, 0, 0, 1, 1, 0])
  const widths = new Float32Array([0.25, 0.3, 0.15, 0.2, 0.1])
  return {
    ...view,
    positions,
    async edges(count: number, color: number, beforePaint?: (mesh: THREE.Mesh) => void) {
      const colors = new Float32Array(3 * count).fill(color)
      await view.renderChild(
        <>
          <FatLineLayer
            source={source}
            bodyId="filament"
            positions={positions}
            endpointPairs={endpoints}
            widths={widths}
            colors={colors}
            count={count}
          />
          {beforePaint && <ReadCommittedRibbon observe={beforePaint} />}
        </>,
      )
      await view.frame()
      const mesh = view.mesh()!
      expect(mesh.geometry.drawRange).toEqual({ start: 0, count: count * 6 })
      expect(mesh.visible).toBe(count > 0)
      return mesh
    },
  }
}

it('pads only unresolved built-in strands and refreshes their support when the projection changes', async () => {
  const view = await ribbonHarness()
  const source = createFilamentBodySource()
  const positions = { current: new Float32Array([-2, 0, 0, 2, 0, 0]), version: 1 }
  const widths = [0.04, 0.35, 0]
  const props = {
    bodyId: 'filament',
    positions,
    endpointPairs: [0, 1, 0, 1, 0, 1],
    count: 3,
    widths,
    colors: new Float32Array(9).fill(1),
  }
  try {
    await view.renderChild(<FatLineLayer source={source} {...props} />)
    const camera = view.camera() as THREE.PerspectiveCamera
    camera.position.set(0, 0, 90)
    view.resize(720, 1)
    camera.fov = 55
    camera.updateProjectionMatrix()
    await view.frame()
    const geometry = view.mesh()!.geometry
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    const width = geometry.getAttribute('aFilamentWidth') as THREE.BufferAttribute
    const radius = (index: number) => Math.abs(position.getY(index))
    const initial = radius(0)
    expect(initial).toBeGreaterThan(0.09)
    expect(radius(4)).toBeCloseTo(0.35)
    expect(radius(8)).toBe(0)
    expect(position.getY(0)).toBe(-position.getY(1))
    expect(position.getX(0)).toBe(-2)
    expect(position.getX(2)).toBe(2)
    expect(width.getX(0)).toBeCloseTo(0.04)
    const originalVersion = width.version
    const version = position.version
    await view.frame()
    expect(position.version).toBe(version)
    view.resize(720, 2)
    await view.frame()
    expect(radius(0)).toBeLessThan(initial)
    expect(radius(0)).toBeGreaterThan(0.04)
    view.resize(1440, 2)
    await view.frame()
    expect(radius(0)).toBeCloseTo(0.04)
    camera.fov = 110
    camera.updateProjectionMatrix()
    await view.frame()
    expect(radius(0)).toBeGreaterThan(0.04)
    camera.position.z = 8
    await view.frame()
    expect(radius(0)).toBeCloseTo(0.04)
    expect(width.version).toBe(originalVersion)

    camera.position.z = 90
    await view.renderChild(<FatLineLayer source={source} {...props} widths={[0.3, 0.2, 0]} />)
    await view.frame()
    expect(width.getX(0)).toBeCloseTo(0.3)
    expect(radius(0)).toBeCloseTo(0.3)
    await view.renderChild(
      <FatLineLayer source={{ resolve: () => sourceTree().body }} {...props} />,
    )
    await view.frame()
    const custom = view.mesh()!.geometry
    expect(Math.abs(custom.getAttribute('position').getY(0))).toBeCloseTo(0.04)
    expect(custom.hasAttribute('aFilamentWidth')).toBe(false)
  } finally {
    await view.dispose()
  }
})

it('keeps just the latest live position prefix until the renderer consumes it', async () => {
  const view = await ribbonCounts()
  try {
    const mesh = await view.edges(3, 0.25)
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const tint = mesh.geometry.getAttribute(FILAMENT_VERTEX_COLOR) as THREE.BufferAttribute
    const prefix = [{ start: 0, count: 3 * 4 * 3 }]
    expect(position.updateRanges).toEqual(prefix)
    const initial = position.array.slice()
    const version = position.version
    const tintVersion = tint.version

    // The test renderer leaves updates pending. A camera move must replace the range.
    view.camera().position.x += 2
    await view.frame()
    expect(position.array).not.toEqual(initial)
    expect(position.version).toBe(version + 1)
    expect(position.updateRanges).toEqual(prefix)
    expect(tint.version).toBe(tintVersion)

    await view.frame()
    expect(position.version).toBe(version + 1)
    expect(position.updateRanges).toEqual(prefix)
    position.clearUpdateRanges()
    await view.frame()
    expect(position.version).toBe(version + 1)
    expect(position.updateRanges).toEqual([])

    const buffer = view.positions.current
    view.positions.version++
    await view.frame()
    expect(position.updateRanges).toEqual(prefix)
    view.positions.current = null
    await view.frame()
    expect(mesh.visible).toBe(false)
    expect(mesh.geometry.drawRange.count).toBe(0)
    expect(position.updateRanges).toEqual([])
    view.positions.current = buffer
    await view.frame()
    expect(mesh.visible).toBe(true)
    expect(mesh.geometry.drawRange.count).toBe(18)
    expect(position.updateRanges).toEqual(prefix)

    // A full upload is Three's empty-range path, even when a partial upload was pending.
    const restored = position.version
    await view.edges(4, 0.25)
    expect(position.version).toBe(restored + 1)
    expect(position.updateRanges).toEqual([])
    await view.edges(3, 0.25)
    expect(position.version).toBe(restored + 2)
    expect(position.updateRanges).toEqual(prefix)
  } finally {
    await view.dispose()
  }
})

it('reuses geometry within an edge capacity class and releases it when crossing the boundary', async () => {
  const view = await ribbonCounts()
  try {
    const three = await view.edges(3, 0.25)
    const released = observe(three.geometry)
    const four = await view.edges(4, 0.5)
    expect(four).toBe(three)
    const shrink = await view.edges(3, 0.75)
    expect(shrink).toBe(three)
    const regrown = await view.edges(4, 1)
    const tint = regrown.geometry.getAttribute(FILAMENT_VERTEX_COLOR) as THREE.BufferAttribute
    expect(tint.array).toEqual(new Float32Array(4 * 4 * 3).fill(1))
    const position = regrown.geometry.getAttribute('position') as THREE.BufferAttribute
    const revision = [position.version, tint.version]
    await view.frame()
    expect([position.version, tint.version]).toEqual(revision)
    expect(released).not.toHaveBeenCalled()
    const five = await view.edges(5, 0.25)
    expect(five).not.toBe(three)
    expect(five.geometry.index?.count).toBe(8 * 6)
    expect(released).toHaveBeenCalledOnce()
    const grownReleased = observe(five.geometry)
    await view.edges(1, 0.5)
    expect(grownReleased).toHaveBeenCalledOnce()
  } finally {
    await view.dispose()
  }
})

it('keeps the zero-edge draw range empty when the first edge disappears and returns', async () => {
  const view = await ribbonCounts()
  try {
    const empty = await view.edges(0, 0)
    const first = await view.edges(1, 0.5)
    expect(first).toBe(empty)
    expect(await view.edges(0, 0)).toBe(first)
    expect(await view.edges(1, 0.75)).toBe(first)
  } finally {
    await view.dispose()
  }
})

it.each([
  [0, 1],
  [1, 3],
  [3, 4],
  [4, 3],
])('commits every ribbon colour before the first possible draw on %i→%i', async (before, count) => {
  const view = await ribbonCounts()
  try {
    await view.edges(before, 0.25)
    const firstColours: number[][] = []
    await view.edges(count, 0.75, (mesh) => {
      const tint = mesh.geometry.getAttribute(FILAMENT_VERTEX_COLOR)
      firstColours.push(Array.from(tint.array.slice(0, count * 4 * 3)))
    })
    expect(firstColours).toEqual([Array<number>(count * 4 * 3).fill(0.75)])
  } finally {
    await view.dispose()
  }
})
