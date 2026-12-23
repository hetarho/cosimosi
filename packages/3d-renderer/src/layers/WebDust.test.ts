// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cameraPosition, positionGeometry, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  WebDust,
  WEB_DUST_CENTER,
  WEB_DUST_COLOR,
  WEB_DUST_SEED,
  WEB_DUST_SIZE,
  WEB_DUST_SOFT,
  createWebDustGeometry,
  createWebDustMaterial,
  writeCameraBasis,
  type WebDustPoints,
} from './WebDust.tsx'
import {
  WEB_HAIRLINE_COLOR,
  WEB_HAIRLINE_DIR,
  WEB_HAIRLINE_EDGE,
  WebHairline,
} from './WebHairline.tsx'
import { webPointGridOf } from './web-light.ts'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'

let frame: (state: unknown, delta: number) => void
vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: typeof frame) => {
    frame = callback
  },
}))
afterEach(cleanup)

// The dust's SHADER-STAGE contract, the way the old latent field's was held: everything per grain is
// read from an attribute, the twinkle included, so no stage ever reaches for the instance index (an
// index read inside `positionNode` leaves the fragment side holding a vertex-only variable and draws
// the whole web as nothing).
interface NodeLike {
  readonly type?: string
  traverse: (visit: (node: NodeLike) => void) => void
}

function kindsIn(node: unknown): ReadonlySet<string> {
  const kinds = new Set<string>()
  ;(node as NodeLike).traverse((child) => {
    if (child.type !== undefined) kinds.add(child.type)
  })
  return kinds
}

const OPTIONS = {
  time: uniform(0),
  right: uniform(new THREE.Vector3(1, 0, 0)),
  up: uniform(new THREE.Vector3(0, 1, 0)),
  pixelScale: uniform(0.002),
}

const points: WebDustPoints = {
  positions: new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]),
  sizes: new Float32Array([0.1, 0.2, 3]),
  softness: new Float32Array([0, 0, 1]),
  seeds: new Float32Array([0, 0.618, 0.236]),
  dims: new Float32Array([1, 0.5, 0.25]),
  count: 3,
}

describe('web dust material', () => {
  it('is additive ambience: no depth, both sides, one pass', () => {
    const material = createWebDustMaterial(OPTIONS)
    expect(material).toBeInstanceOf(THREE.MeshBasicNodeMaterial)
    expect(material.transparent).toBe(true)
    expect(material.blending).toBe(THREE.AdditiveBlending)
    expect(material.depthWrite).toBe(false)
    expect(material.depthTest).toBe(false)
    expect(material.side).toBe(THREE.DoubleSide)
    expect(material.forceSinglePass).toBe(true)
    material.dispose()
  })

  it('billboards each grain off the host’s camera basis, never off a matrix per instance', () => {
    const material = createWebDustMaterial(OPTIONS)
    const nodes = new Set<THREE.Node>()
    material.positionNode?.traverse((node) => nodes.add(node))
    expect(nodes.has(OPTIONS.right)).toBe(true)
    expect(nodes.has(OPTIONS.up)).toBe(true)
    expect(nodes.has(OPTIONS.pixelScale)).toBe(true)
    expect(nodes.has(positionGeometry)).toBe(true)
    expect(nodes.has(cameraPosition)).toBe(true)
    const kinds = kindsIn(material.positionNode)
    expect(kinds).toContain('AttributeNode')
    expect(kinds).not.toContain('IndexNode')
    material.dispose()
  })

  it('reads the twinkle clock and crosses the lit colour to the fragment stage as a varying', () => {
    const material = createWebDustMaterial(OPTIONS)
    const nodes = new Set<THREE.Node>()
    material.colorNode?.traverse((node) => nodes.add(node))
    expect(nodes.has(OPTIONS.time)).toBe(true)
    const kinds = kindsIn(material.colorNode)
    expect(kinds).toContain('VaryingNode')
    expect(kinds).not.toContain('IndexNode')
    material.dispose()
  })
})

describe('web dust geometry', () => {
  it('is one instanced quad per grain carrying every per-grain channel', () => {
    const geometry = createWebDustGeometry(points)
    expect(geometry).toBeInstanceOf(THREE.InstancedBufferGeometry)
    expect(geometry.instanceCount).toBe(3)
    expect(geometry.getIndex()?.count).toBe(6)
    for (const [name, itemSize] of [
      [WEB_DUST_CENTER, 3],
      [WEB_DUST_SIZE, 1],
      [WEB_DUST_SOFT, 1],
      [WEB_DUST_SEED, 1],
      [WEB_DUST_COLOR, 3],
    ] as const) {
      const attribute = geometry.getAttribute(name)
      expect(attribute, name).toBeInstanceOf(THREE.InstancedBufferAttribute)
      expect(attribute.itemSize, name).toBe(itemSize)
      expect(attribute.count, name).toBe(3)
    }
    expect(Array.from(geometry.getAttribute(WEB_DUST_CENTER).array)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ])
    // The colour is the pass's to rewrite every interval, so it is flagged dynamic.
    expect((geometry.getAttribute(WEB_DUST_COLOR) as THREE.BufferAttribute).usage).toBe(
      THREE.DynamicDrawUsage,
    )
    // Bounds cover the grains, not the unit quad.
    expect(geometry.boundingSphere?.radius).toBeGreaterThan(Math.hypot(7, 8, 9))
    geometry.dispose()
  })

  it('sizes to the live count and never past the positions it was given', () => {
    const geometry = createWebDustGeometry({ ...points, count: 5 })
    expect(geometry.instanceCount).toBe(3)
    const empty = createWebDustGeometry({ ...points, positions: new Float32Array(0), count: 0 })
    expect(empty.instanceCount).toBe(0)
    geometry.dispose()
    empty.dispose()
  })
})

describe('writeCameraBasis', () => {
  it('reads the camera’s world right and up', () => {
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(0, -80, 42)
    camera.up.set(0, 0, 1)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const right = { value: new THREE.Vector3() }
    const up = { value: new THREE.Vector3() }
    writeCameraBasis(camera, right, up)
    expect(right.value.length()).toBeCloseTo(1)
    expect(up.value.length()).toBeCloseTo(1)
    expect(right.value.dot(up.value)).toBeCloseTo(0)
    // Looking from -y toward the origin with z up, right is +x.
    expect(right.value.x).toBeCloseTo(1)
    expect(up.value.z).toBeGreaterThan(0.5)
  })
})

describe('web layers on the frame loop', () => {
  const state = {
    camera: new THREE.PerspectiveCamera(),
    size: { height: 600 },
    viewport: { dpr: 1 },
  }
  const light = { base: [0.1, 0.2, 0.3] as const, litGain: 1, litLift: 0 }
  const hairline = {
    segments: new Float32Array([-1, 0, 0, 1, 0, 0]),
    midpoints: new Float32Array(3),
    dims: new Float32Array([1]),
    count: 1,
  }

  it('keeps the dust behind bodies and unpickable, freezes twinkle, and skips idle uploads', () => {
    const props = { points, ...light, reducedMotion: true, paceScale: 3 }
    const view = renderHook(WebDust, { initialProps: props })
    const mesh = view.result.current?.props.object as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshBasicNodeMaterial
    >
    expect(mesh.renderOrder).toBe(-1)
    expect(mesh.raycast).not.toBe(THREE.Mesh.prototype.raycast)
    expect(mesh.visible).toBe(false)
    frame(state, 0.5)
    expect(mesh.visible).toBe(true)
    const colors = mesh.geometry.getAttribute(WEB_DUST_COLOR) as THREE.BufferAttribute
    const version = colors.version
    expect(version).toBeGreaterThan(0)
    const uniforms: { value: unknown }[] = []
    mesh.material.colorNode?.traverse((node) => {
      if ('isUniformNode' in node && 'value' in node) uniforms.push(node)
    })
    const clock = uniforms.find((node) => node.value === REDUCED_MOTION_FROZEN_TIME)
    expect(clock).toBeDefined()
    frame(state, 1)
    expect(clock?.value).toBe(REDUCED_MOTION_FROZEN_TIME)
    expect(colors.version).toBe(version)
    view.rerender({ ...props, reducedMotion: false })
    frame(state, 0.5)
    expect(clock?.value).toBe(REDUCED_MOTION_FROZEN_TIME + 0.5 * props.paceScale)
    view.rerender({ ...props, points: { ...points, count: 0 } })
    expect(view.result.current).toBeNull()
  })

  it('keeps the ribbon behind bodies and unpickable and drops an empty batch', () => {
    const view = renderHook(WebHairline, { initialProps: { hairline, ...light } })
    const mesh = view.result.current?.props.object as THREE.Mesh
    expect(mesh.renderOrder).toBe(-1)
    expect(mesh.raycast).not.toBe(THREE.Mesh.prototype.raycast)
    expect(mesh.visible).toBe(false)
    frame(state, 1)
    expect(mesh.visible).toBe(true)
    view.rerender({ hairline: { ...hairline, count: 0 }, ...light })
    expect(view.result.current).toBeNull()
  })
})

describe('web statics across remounts', () => {
  const state = {
    camera: new THREE.PerspectiveCamera(),
    size: { height: 600 },
    viewport: { dpr: 1 },
  }
  const light = { base: [0.1, 0.2, 0.3] as const, litGain: 1, litLift: 0 }
  const STATIC = [WEB_DUST_CENTER, WEB_DUST_SIZE, WEB_DUST_SOFT, WEB_DUST_SEED] as const

  /** The fixture's grains as their own web object, counting every read of its sizes. */
  function countedPoints() {
    const reads = { sizes: 0 }
    const counted: WebDustPoints = {
      ...points,
      get sizes() {
        reads.sizes++
        return points.sizes
      },
    }
    return { counted, reads }
  }

  it('measures the dust reach once per points object, with the same geometry each time', () => {
    const { counted, reads } = countedPoints()
    const unheld = createWebDustGeometry({ ...points })
    const first = createWebDustGeometry(counted)
    // One read for the attribute's copy and one per grain for the reach.
    expect(reads.sizes).toBe(1 + points.count)
    const second = createWebDustGeometry(counted)
    expect(reads.sizes).toBe(2 + points.count)
    for (const geometry of [first, second]) {
      for (const name of STATIC)
        expect(Array.from(geometry.getAttribute(name).array)).toEqual(
          Array.from(unheld.getAttribute(name).array),
        )
      expect(geometry.boundingSphere).toEqual(unheld.boundingSphere)
      expect(geometry.instanceCount).toBe(unheld.instanceCount)
    }
    expect(second.boundingSphere).not.toBe(first.boundingSphere)
    // A second web object is measured for itself.
    const other = countedPoints()
    createWebDustGeometry(other.counted).dispose()
    expect(other.reads.sizes).toBe(1 + points.count)
    unheld.dispose()
    first.dispose()
    second.dispose()
  })

  it('builds the dust statics once across mount, unmount and remount', () => {
    const { counted, reads } = countedPoints()
    const props = { points: counted, ...light }
    const mounted = renderHook(WebDust, { initialProps: props })
    const firstMesh = mounted.result.current?.props.object as THREE.Mesh
    frame(state, 0.5)
    const grid = webPointGridOf(counted, counted.positions, points.count)
    const firstReads = reads.sizes
    expect(firstReads).toBe(1 + points.count)
    const disposed = vi.fn()
    firstMesh.geometry.addEventListener('dispose', disposed)
    mounted.unmount()
    expect(disposed).toHaveBeenCalledTimes(1)

    const remounted = renderHook(WebDust, { initialProps: props })
    const mesh = remounted.result.current?.props.object as THREE.Mesh
    expect(mesh.geometry).not.toBe(firstMesh.geometry)
    // The remount copies the sizes for its attribute and walks no grain again.
    expect(reads.sizes).toBe(firstReads + 1)
    expect(webPointGridOf(counted, counted.positions, points.count)).toBe(grid)
    expect(mesh.geometry.boundingSphere).toEqual(firstMesh.geometry.boundingSphere)
    for (const name of STATIC)
      expect(Array.from(mesh.geometry.getAttribute(name).array)).toEqual(
        Array.from(firstMesh.geometry.getAttribute(name).array),
      )
    frame(state, 0.5)
    expect(mesh.visible).toBe(true)
    const colors = mesh.geometry.getAttribute(WEB_DUST_COLOR)
    expect(colors.array).not.toBe(firstMesh.geometry.getAttribute(WEB_DUST_COLOR).array)
    expect(Array.from(colors.array.slice(0, 3))).toEqual(Array.from(new Float32Array(light.base)))

    // Another web object holds statics of its own.
    const other = countedPoints()
    renderHook(WebDust, { initialProps: { points: other.counted, ...light } })
    expect(other.reads.sizes).toBe(1 + points.count)
    expect(webPointGridOf(other.counted, other.counted.positions, points.count)).not.toBe(grid)
  })

  it('shares the ribbon statics across mount, unmount and remount, intact after the dispose', () => {
    const hairline = {
      segments: new Float32Array([-1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 2, 0]),
      midpoints: new Float32Array([0, 0, 0, 1, 1, 0]),
      dims: new Float32Array([1, 0.5]),
      count: 2,
    }
    const names = ['position', WEB_HAIRLINE_DIR, WEB_HAIRLINE_EDGE] as const
    const mounted = renderHook(WebHairline, { initialProps: { hairline, ...light } })
    const firstMesh = mounted.result.current?.props.object as THREE.Mesh
    frame(state, 1)
    const grid = webPointGridOf(hairline, hairline.midpoints, 2)
    const arrays = names.map((name) => firstMesh.geometry.getAttribute(name).array)
    const copies = arrays.map((array) => Array.from(array))
    const index = firstMesh.geometry.getIndex()!.array
    const indexCopy = Array.from(index)
    const disposed = vi.fn()
    firstMesh.geometry.addEventListener('dispose', disposed)
    mounted.unmount()
    expect(disposed).toHaveBeenCalledTimes(1)

    const remounted = renderHook(WebHairline, { initialProps: { hairline, ...light } })
    const mesh = remounted.result.current?.props.object as THREE.Mesh
    expect(mesh.geometry).not.toBe(firstMesh.geometry)
    names.forEach((name, at) => {
      const attribute = mesh.geometry.getAttribute(name)
      expect(attribute).not.toBe(firstMesh.geometry.getAttribute(name))
      expect(attribute.array).toBe(arrays[at])
      expect(Array.from(attribute.array)).toEqual(copies[at])
    })
    expect(mesh.geometry.getIndex()!.array).toBe(index)
    expect(Array.from(index)).toEqual(indexCopy)
    expect(webPointGridOf(hairline, hairline.midpoints, 2)).toBe(grid)
    frame(state, 1)
    expect(mesh.visible).toBe(true)
    expect(mesh.geometry.getAttribute(WEB_HAIRLINE_COLOR).array).not.toBe(
      firstMesh.geometry.getAttribute(WEB_HAIRLINE_COLOR).array,
    )

    // Another web object over equal segments gets arrays of its own.
    const other = renderHook(WebHairline, {
      initialProps: { hairline: { ...hairline }, ...light },
    })
    const otherMesh = other.result.current?.props.object as THREE.Mesh
    names.forEach((name, at) => {
      expect(otherMesh.geometry.getAttribute(name).array).not.toBe(arrays[at])
      expect(Array.from(otherMesh.geometry.getAttribute(name).array)).toEqual(copies[at])
    })
  })
})
