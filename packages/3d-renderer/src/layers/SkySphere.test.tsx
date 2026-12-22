import { StrictMode } from 'react'
import { act, createRoot, extend, type RootState, type RootStore } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { expect, it, onTestFinished, vi } from 'vitest'

import { loadGalaxyTexture } from '../assets/sky/galaxy-texture'
import { resolveSkyEffect } from '../assets/sky/sky-effects.ts'
import { SkySphere, type SkySphereProps } from './SkySphere.tsx'

// The real loader stays in place; a case that needs a painting queues its own pending load.
vi.mock(import('../assets/sky/galaxy-texture'), { spy: true })

type SkyMaterial = THREE.MeshBasicNodeMaterial
type Painting = Awaited<ReturnType<typeof loadGalaxyTexture>>

// The same TSL nodes are shared many times through a ray. Visit each only once.
function texturesIn(material: SkyMaterial) {
  const pending = new Set<THREE.Node>()
  if (material.colorNode) pending.add(material.colorNode)
  const textures = new Set<THREE.Texture>()
  for (const node of pending) {
    if (node instanceof THREE.TextureNode) textures.add(node.value)
    for (const child of node.getChildren()) pending.add(child)
  }
  return [...textures]
}

function latticeIn(material: SkyMaterial) {
  return texturesIn(material).filter((texture) => texture.format === THREE.RedIntegerFormat)
}

const original = [
  { color: '#1479ad', weight: 1 },
  { color: '#eb9686', weight: 2 },
]
const reweighted = [{ color: '#1479ad', weight: 3 }, original[1]!]
// The close part of a flight as the host draws it: Galaxy on a wider sphere that follows the camera.
const inner = { followCamera: true, radius: 14000 }

// One StrictMode sphere on a browserless R3F root, with every material disposal counted.
async function mountSky() {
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
  let sphere = 0
  let mounted = true
  async function unmount() {
    if (!mounted) return
    mounted = false
    vi.useFakeTimers()
    try {
      await act(async () => root.unmount())
      await vi.runOnlyPendingTimersAsync()
      await Promise.resolve()
    } finally {
      vi.useRealTimers()
    }
  }
  onTestFinished(async () => {
    try {
      await unmount()
    } finally {
      disposals.mockRestore()
      vi.unstubAllGlobals()
    }
  })
  await root.configure({
    scene,
    gl: renderer as unknown as RootState['gl'],
    frameloop: 'never',
    size: { width: 80, height: 60, left: 0, top: 0 },
  })
  const material = () =>
    (scene.children[0] as THREE.Mesh<THREE.BufferGeometry, SkyMaterial>).material
  let store: RootStore | undefined
  let time = 0
  /** Schedules a selection; the surrounding `act` commits it. */
  function render(effect: string, props: Partial<SkySphereProps> = {}) {
    store = root.render(
      <StrictMode>
        <SkySphere key={sphere} stops={original} effect={effect} {...props} />
      </StrictMode>,
    )
  }
  return {
    material,
    render,
    unmount,
    /** The next selection mounts a new sphere under the same StrictMode. */
    remount: () => void sphere++,
    disposals: () => disposals.mock.contexts.length,
    disposeCount: (subject: THREE.Material) =>
      disposals.mock.contexts.filter((disposed) => disposed === subject).length,
    async select(effect: string, props: Partial<SkySphereProps> = {}) {
      await act(async () => render(effect, props))
      return material()
    },
    /** Runs one frame's callbacks; the stub renderer draws nothing. */
    async frame() {
      await act(async () => store!.getState().advance((time += 1 / 60)))
    },
    camera: () => store!.getState().camera,
    mesh: () => scene.children[0] as THREE.Mesh<THREE.BufferGeometry, SkyMaterial>,
    scene,
  }
}

// The next galaxy load stays pending until the case answers it with a 1×1 image.
function pendingPainting() {
  const image = new THREE.DataTexture(new Uint8Array([30, 128, 255, 255]), 1, 1)
  const released = vi.fn()
  image.addEventListener('dispose', released)
  let resolve!: (painting: Painting) => void
  const loading = new Promise<Painting>((done) => {
    resolve = done
  })
  vi.mocked(loadGalaxyTexture).mockReturnValueOnce(loading)
  /** Answers the load; the surrounding `act` commits what the sphere does with it. */
  async function answer() {
    resolve(image as THREE.Texture as Painting)
    await loading
  }
  return { image, released, answer, arrive: () => act(answer) }
}

// What a recipe's builder is handed on each call, in order.
function builderInputs(effect: string) {
  const built = vi.spyOn(resolveSkyEffect(effect), 'build')
  onTestFinished(() => built.mockRestore())
  return () => built.mock.calls.map(([args]) => args)
}

it('reuses only committed recipes for the current weights and opacity', async () => {
  const sky = await mountSky()
  const visited = new Set<THREE.Material>()
  const released = vi.fn()
  const first = await sky.select('grainient')
  const [cache] = latticeIn(first)
  expect(cache).toBeInstanceOf(THREE.DataTexture)
  cache.addEventListener('dispose', released)
  const second = await sky.select('lightfall')
  expect(latticeIn(second)).toHaveLength(0)
  visited.add(first)
  visited.add(second)
  expect(sky.disposeCount(first)).toBe(0)
  expect(await sky.select('grainient')).toBe(first)
  const fallback = await sky.select('removed-recipe')
  visited.add(fallback)
  expect(await sky.select('galaxy')).toBe(fallback)
  const recolored = original.map((stop) => ({ ...stop, color: '#613456' }))
  expect(await sky.select('lightfall', { stops: recolored, facing: 1 })).toBe(second)
  const weighted = await sky.select('lightfall', { stops: reweighted })
  visited.add(weighted)
  expect(weighted).not.toBe(second)
  expect(sky.disposeCount(first)).toBe(1)
  expect(sky.disposeCount(second)).toBe(1)
  const next = await sky.select('grainient', { stops: reweighted })
  visited.add(next)
  expect(next).not.toBe(first)
  const indices = latticeIn(next)
  expect(indices).toHaveLength(1)
  expect(indices[0]).toBe(cache)
  expect(released).not.toHaveBeenCalled()
  const dimmer = await sky.select('lightfall', { stops: reweighted, opacity: 0.24 })
  visited.add(dimmer)
  expect(dimmer).not.toBe(weighted)
  expect(sky.disposeCount(weighted)).toBe(1)
  expect(sky.disposeCount(dimmer)).toBe(0)
  await sky.unmount()
  expect(released).toHaveBeenCalledTimes(1)
  for (const material of visited) expect(sky.disposeCount(material)).toBe(1)
})

it('keeps the visited exterior recipe when the galaxy painting arrives mid-crossing', async () => {
  const load = vi.mocked(loadGalaxyTexture).mockClear()
  const painting = pendingPainting()
  const exteriorInputs = builderInputs('lightfall')
  const galaxyInputs = builderInputs('galaxy')
  const sky = await mountSky()

  const exteriors = new Set([await sky.select('lightfall')])
  const bare = await sky.select('galaxy', inner)
  expect(texturesIn(bare)).toEqual([])
  await painting.arrive()
  const painted = sky.material()
  expect(texturesIn(painted)).toEqual([painting.image])
  exteriors.add(await sky.select('lightfall'))
  expect(await sky.select('galaxy', inner)).toBe(painted)
  exteriors.add(await sky.select('lightfall'))
  const [exterior] = exteriors
  // StrictMode runs a memo's builder twice, so one visit is two builder calls.
  expect({
    exterior: {
      committed: exteriors.size,
      built: exteriorInputs().length,
      disposed: [...exteriors].reduce((sum, material) => sum + sky.disposeCount(material), 0),
    },
    galaxy: {
      committed: new Set([bare, painted]).size,
      built: galaxyInputs().length,
      disposed: [sky.disposeCount(bare), sky.disposeCount(painted)],
    },
    loads: load.mock.calls.length,
  }).toEqual({
    exterior: { committed: 1, built: 2, disposed: 0 },
    galaxy: { committed: 2, built: 4, disposed: [1, 0] },
    loads: 1,
  })
  // One palette built all of these, before and after the painting: the painting is the only input
  // that moved, and only Galaxy is handed it.
  const inputs = [...exteriorInputs(), ...galaxyInputs()]
  for (const args of inputs) {
    for (const input of ['gradient', 'time', 'count', 'weights'] as const) {
      expect(args[input]).toBe(inputs[0]![input])
    }
  }
  const { image } = painting
  expect(exteriorInputs().map((args) => args.painting)).toEqual([undefined, undefined])
  expect(galaxyInputs().map((args) => args.painting)).toEqual([undefined, undefined, image, image])

  // The other palette inputs still replace every visited recipe, the painted Galaxy included.
  const heavier = await sky.select('lightfall', { stops: reweighted })
  expect(heavier).not.toBe(exterior)
  expect(exteriorInputs().map((args) => args.painting)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ])
  expect([exterior, painted].map(sky.disposeCount)).toEqual([1, 1])
  const repainted = await sky.select('galaxy', { ...inner, stops: reweighted })
  expect(texturesIn(repainted)).toEqual([painting.image])
  const dimmer = await sky.select('galaxy', { ...inner, stops: reweighted, opacity: 0.24 })
  expect(dimmer).not.toBe(repainted)
  expect(texturesIn(dimmer)).toEqual([painting.image])
  expect([heavier, repainted, dimmer].map(sky.disposeCount)).toEqual([1, 1, 0])
  expect(painting.released).not.toHaveBeenCalled()

  await sky.unmount()
  expect(painting.released).toHaveBeenCalledTimes(1)
  const committed = [exterior, bare, painted, heavier, repainted, dimmer]
  expect(committed.map(sky.disposeCount)).toEqual([1, 1, 1, 1, 1, 1])
  expect(sky.disposals()).toBe(committed.length)
})

it('releases the bare Galaxy in the commit that takes the painting and returns outside', async () => {
  const load = vi.mocked(loadGalaxyTexture).mockClear()
  const painting = pendingPainting()
  const sky = await mountSky()
  const exterior = await sky.select('lightfall')
  const bare = await sky.select('galaxy', inner)

  // The load answers before the crossing's cleanup can cancel it, so one commit takes both.
  await act(async () => {
    sky.render('lightfall')
    await painting.answer()
  })
  expect({
    exteriorKept: sky.material() === exterior,
    disposed: { exterior: sky.disposeCount(exterior), bare: sky.disposeCount(bare) },
  }).toEqual({ exteriorKept: true, disposed: { exterior: 0, bare: 1 } })
  expect(painting.released).not.toHaveBeenCalled()

  const painted = await sky.select('galaxy', inner)
  expect(texturesIn(painted)).toEqual([painting.image])
  expect(load).toHaveBeenCalledTimes(1)
  expect(await sky.select('lightfall')).toBe(exterior)
  expect([exterior, bare, painted].map(sky.disposeCount)).toEqual([0, 1, 0])

  await sky.unmount()
  expect(painting.released).toHaveBeenCalledTimes(1)
  const committed = [exterior, bare, painted]
  expect(committed.map(sky.disposeCount)).toEqual([1, 1, 1])
  expect(sky.disposals()).toBe(committed.length)
})

it('releases a painting that resolves after its load was cancelled', async () => {
  const load = vi.mocked(loadGalaxyTexture).mockClear()
  const reconnected = pendingPainting()
  const left = pendingPainting()
  const kept = pendingPainting()
  const sky = await mountSky()
  const replaced = await sky.select('lightfall')

  // StrictMode reconnects a sphere mounted under it, which cancels that sphere's first load.
  sky.remount()
  const bare = await sky.select('galaxy', inner)
  expect(load).toHaveBeenCalledTimes(2)
  const exterior = await sky.select('lightfall')
  await reconnected.arrive()
  await left.arrive()
  expect([reconnected, left].map(({ released }) => released.mock.calls.length)).toEqual([1, 1])
  expect(sky.material()).toBe(exterior)
  expect([replaced, bare, exterior].map(sky.disposeCount)).toEqual([1, 0, 0])

  expect(await sky.select('galaxy', inner)).toBe(bare)
  expect(load).toHaveBeenCalledTimes(3)
  await kept.arrive()
  const painted = sky.material()
  expect(texturesIn(painted)).toEqual([kept.image])
  expect(await sky.select('lightfall')).toBe(exterior)
  expect([bare, exterior, painted].map(sky.disposeCount)).toEqual([1, 0, 0])

  await sky.unmount()
  expect([reconnected, left, kept].map(({ released }) => released.mock.calls.length)).toEqual([
    1, 1, 1,
  ])
  const committed = [replaced, bare, exterior, painted]
  expect(committed.map(sky.disposeCount)).toEqual([1, 1, 1, 1])
  expect(sky.disposals()).toBe(committed.length)
})

// The rigs that move the camera run after the sky's frame callback, so only the draw-time follow
// sees the pose the frame is drawn with. The stub renderer never draws, so the test does its two
// steps by hand.
it('centres a followed sphere on the camera it is drawn with', async () => {
  const sky = await mountSky()
  const origin = new THREE.Vector3()
  const translation = (body: THREE.Object3D) =>
    new THREE.Vector3().setFromMatrixPosition(body.matrixWorld)
  const draw = async (props: Partial<SkySphereProps>) => {
    await sky.select('lightfall', { ...props, facing: 1 })
    await sky.frame()
    const body = sky.mesh()
    const camera = sky.camera()
    const facing = body.quaternion.clone()
    // A rig moves the eye after the sky's frame callback has copied it.
    camera.position.set(120, -40, 300)
    camera.updateMatrixWorld()
    // What the renderer does before it draws the sphere: refresh the scene's matrices, then call
    // the hook with its camera.
    sky.scene.updateMatrixWorld()
    body.onBeforeRender(
      null as never,
      sky.scene,
      camera,
      body.geometry,
      body.material,
      null as never,
    )
    return { body, camera, facing }
  }

  const followed = await draw({ followCamera: true, radius: 1300 })
  expect(followed.body.position.toArray()).toEqual(followed.camera.position.toArray())
  expect(translation(followed.body).toArray()).toEqual(followed.camera.position.toArray())
  expect(followed.body.quaternion.equals(followed.facing)).toBe(true)

  const fixed = await draw({ followCamera: false })
  expect(fixed.body.position.toArray()).toEqual(origin.toArray())
  expect(translation(fixed.body).toArray()).toEqual(origin.toArray())
  expect(fixed.body.quaternion.equals(fixed.facing)).toBe(true)
})
