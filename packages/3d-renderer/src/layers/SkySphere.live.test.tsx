import { StrictMode } from 'react'
import { act, createRoot, extend, type RootState } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { expect, it, onTestFinished, vi } from 'vitest'

import { buildEmotionGradientTexture } from '../assets/sky/emotion-gradient.ts'
import { GRAINIENT_SPIN } from '../assets/sky/grainient-sky.ts'
import { emotionAnchors, emotionCenters, emotionRadius } from '../assets/sky/sky-emotion.ts'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'
import {
  createSkyMaterial,
  normalizeSkyWeights,
  skyFacingAt,
  skyFacingQuaternion,
  SkySphere,
  type SkySphereProps,
} from './SkySphere.tsx'

type Body = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>

async function mount() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  extend({ Mesh: THREE.Mesh })
  const canvas = { width: 80, height: 60, style: {} } as HTMLCanvasElement
  const scene = new THREE.Scene()
  const root = createRoot(canvas)
  const renderer = {
    render() {},
    setSize() {},
    setPixelRatio() {},
    xr: { addEventListener() {}, removeEventListener() {} },
    renderLists: { dispose() {} },
    forceContextLoss() {},
  }
  await root.configure({
    scene,
    gl: renderer as unknown as RootState['gl'],
    frameloop: 'never',
    size: { width: 80, height: 60, left: 0, top: 0 },
  })
  onTestFinished(async () => {
    vi.useFakeTimers()
    try {
      await act(async () => root.unmount())
      await vi.runOnlyPendingTimersAsync()
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  return async (weights: number[], props: Partial<SkySphereProps> = {}, key = 'guide') => {
    const stops = weights.map((weight, i) => ({ color: 0x1479ad + i * 1024, weight }))
    let advance!: RootState['advance']
    await act(async () => {
      advance = root
        .render(
          <StrictMode>
            <SkySphere key={key} stops={stops} livePalette {...props} />
          </StrictMode>,
        )
        .getState().advance
    })
    const body = scene.children[0] as Body
    return { body, material: body.material, advance, stops }
  }
}

// Inspect the actual compiled bindings before a frame runs. Neither backend starts a render loop.
function compile(body: Body, forceWebGL: boolean) {
  const canvas = { width: 80, height: 60, style: {} } as HTMLCanvasElement
  const renderer = new THREE.WebGPURenderer({ forceWebGL, canvas })
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false)
  const Builder = forceWebGL ? THREE.GLSLNodeBuilder : THREE.WGSLNodeBuilder
  const builder = new Builder(body, renderer) as THREE.NodeBuilder & {
    scene: THREE.Scene
    camera: THREE.Camera
    build(): void
    fragmentShader: string
    uniforms: { fragment: { value: unknown }[] }
  }
  builder.scene = body.parent as THREE.Scene
  builder.camera = new THREE.PerspectiveCamera()
  builder.build()
  const uniforms = builder.uniforms.fragment.map(({ value }) => value)
  return {
    shader: builder.fragmentShader,
    samples: builder.fragmentShader.match(forceWebGL ? /texture\(/g : /textureSample\(/g)?.length,
    anchors: uniforms.filter((v) => v instanceof THREE.Vector4),
    bands: uniforms.filter((v) => v instanceof THREE.Vector2),
    ramp: uniforms.find(
      (v): v is THREE.DataTexture => v instanceof THREE.DataTexture && v.image.height === 1,
    )!,
  }
}

const five = [9, 6, 3, 2, 0.001]
const six = [9, 6, 3, 2, 2, 1]
const changed = [3, 3, 2, 2, 1, 1]

it.each([false, true])(
  'updates the same six shader inputs before drawing (forceWebGL=%s)',
  async (forceWebGL) => {
    const select = await mount()
    const frozen = { reducedMotion: true, facing: 2, facingLambda: 0.1 }
    const { body, material } = await select(five, frozen)
    const { anchors, bands, ramp, samples } = compile(body, forceWebGL)
    expect(samples).toBe(6)
    expect(anchors).toHaveLength(6)
    expect(bands).toHaveLength(6)
    let frame = 0
    for (const weights of [five, six, changed, five, [0, 0, 0], [1]]) {
      const next = await select(weights, frozen)
      expect(next.material).toBe(material)
      expect(body.visible).toBe(true)
      const count = weights.length
      const rounded = normalizeSkyWeights(next.stops).map((w) => Number(w.toFixed(6)))
      const total = rounded.reduce((sum, w) => sum + w, 0)
      const lattice = emotionAnchors(count)
      const centers = emotionCenters(rounded, count)
      for (let i = 0; i < 6; i++) {
        const share = (rounded[i] ?? 0) / total
        expect(anchors[i].toArray()).toEqual([...(lattice[i] ?? [0, 0, -1]), share])
        expect(bands[i].x).toBe(Math.max(emotionRadius(share), 0.04))
        expect(bands[i].y).toBe(centers[i] ?? 0.5)
      }
      const expected = buildEmotionGradientTexture(next.stops)
      expect(ramp.image.data).toEqual(expected.image.data)
      expected.dispose()
      next.advance(++frame / 60)
      const facing = skyFacingQuaternion(count, frozen.facing)
      const goal = new THREE.Quaternion()
      if (facing) skyFacingAt(facing, GRAINIENT_SPIN, REDUCED_MOTION_FROZEN_TIME, goal)
      expect(body.quaternion.toArray()).toEqual(goal.toArray())
    }
  },
)

it('owns live inputs per sphere and releases them when the sphere is replaced', async () => {
  const select = await mount()
  const { material, body } = await select(five)
  const { ramp, anchors } = compile(body, false)
  const disposed = vi.spyOn(material, 'dispose')
  const released = vi.spyOn(ramp, 'dispose')
  expect((await select(six, { effect: 'grainient' })).material).toBe(material)
  expect(disposed).not.toHaveBeenCalled()
  const next = await select(five, {}, 'remount')
  expect(disposed).toHaveBeenCalledTimes(1)
  expect(released).toHaveBeenCalledTimes(1)
  expect(next.material).not.toBe(material)
  const replacement = compile(next.body, false)
  expect(replacement.ramp).not.toBe(ramp)
  expect(replacement.anchors[5]).not.toBe(anchors[5])
  expect(replacement.anchors[5].w).toBe(0)
  expect(anchors[5].w).toBeGreaterThan(0)
})

it('keeps empty, overflow, ordinary and count-driven skies on their original path', async () => {
  const select = await mount()
  const guide = await select(five)
  const empty = await select([])
  expect(empty.body.visible).toBe(false)
  expect(empty.material).not.toBe(guide.material)
  for (const count of [7, 13]) {
    const large = await select(Array.from({ length: count }, () => 1))
    expect(large.body.visible).toBe(true)
    expect(compile(large.body, false).samples).toBe(count)
  }
  for (const props of [{ livePalette: false }, { effect: 'lightfall' }]) {
    const first = await select(six, props)
    expect((await select(six, props)).material).toBe(first.material)
    expect((await select(changed, props)).material).not.toBe(first.material)
  }
})

it.each([false, true])(
  'compiles the animated galaxy with a real painting sampler on both backends (forceWebGL=%s)',
  (forceWebGL) => {
    const gradient = buildEmotionGradientTexture()
    const painting = new THREE.DataTexture(new Uint8Array([30, 128, 255, 255]), 1, 1)
    painting.magFilter = painting.minFilter = THREE.LinearFilter
    const material = createSkyMaterial({
      gradient,
      painting,
      time: uniform(1),
      effect: 'galaxy',
      count: 0,
      weights: [],
      opacity: 0.88,
      headroom: 0.68,
    })
    const body = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), material)
    new THREE.Scene().add(body)
    const { shader, samples } = compile(body, forceWebGL)
    expect(samples).toBe(1)
    expect(shader.match(/\bsin\(/g)?.length).toBeGreaterThanOrEqual(3)
    body.geometry.dispose()
    material.dispose()
    painting.dispose()
    gradient.dispose()
  },
)
