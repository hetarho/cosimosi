import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'

import {
  buildEmotionGradientTexture,
  emotionRampCenters,
  type GradientStop,
  updateEmotionGradientTexture,
} from './emotion-gradient.ts'
import { emotionAnchors, emotionField, emotionRadius } from './sky-emotion.ts'

// The emotion partition is the axis every sky recipe divides its structure by, so its contract is
// checked as arithmetic rather than by eye: territories that sum to the whole sphere, anchors that are
// a lattice rather than a ring, and a graph that actually builds (a TSL graph that throws shows up as
// a blank canvas, never as an error).

const MOODS = 13

function stops(weights: readonly number[]) {
  return weights.map((weight) => ({ color: '#ff8800', weight }))
}

describe('emotion anchors', () => {
  it('places one feeling at the view centre, so a single-emotion sky opens facing its colour', () => {
    expect(emotionAnchors(1)).toEqual([[0, 0, -1]])
  })

  it('returns unit directions at every count up to the full mood set', () => {
    for (let count = 1; count <= MOODS; count++) {
      for (const [x, y, z] of emotionAnchors(count)) {
        expect(Math.hypot(x, y, z), `count ${count}`).toBeCloseTo(1, 6)
      }
    }
  })

  it('spreads over the sphere rather than around a circle', () => {
    // A ring arrangement would hold one coordinate almost constant. The lattice must not.
    const ys = emotionAnchors(MOODS).map(([, y]) => y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1.5)
  })

  it('keeps every pair apart, so no two feelings share a seat', () => {
    const anchors = emotionAnchors(MOODS)
    for (let i = 0; i < anchors.length; i++) {
      for (let j = i + 1; j < anchors.length; j++) {
        const dot =
          anchors[i][0] * anchors[j][0] +
          anchors[i][1] * anchors[j][1] +
          anchors[i][2] * anchors[j][2]
        expect(dot, `${i}/${j}`).toBeLessThan(0.95)
      }
    }
  })
})

describe('emotion territory', () => {
  it('gives a feeling exactly its share of the sphere', () => {
    // A cap of angular radius r covers (1 − cos r) / 2 of the sphere.
    for (const weight of [0.05, 0.2, 0.5, 0.8, 1]) {
      const area = (1 - Math.cos(emotionRadius(weight))) / 2
      expect(area, String(weight)).toBeCloseTo(weight, 10)
    }
  })

  it('covers the whole sphere once across a normalized weight set', () => {
    const weights = [0.4, 0.3, 0.2, 0.1]
    const covered = weights
      .map((w) => (1 - Math.cos(emotionRadius(w))) / 2)
      .reduce((sum, area) => sum + area, 0)
    expect(covered).toBeCloseTo(1, 10)
  })

  it('hands a single feeling the entire sphere', () => {
    expect(emotionRadius(1)).toBeCloseTo(Math.PI, 10)
  })
})

describe('emotion ramp layout', () => {
  it('centres each band on the running midpoint of its share', () => {
    expect(emotionRampCenters(stops([0.5, 0.3, 0.2]))).toEqual([0.25, 0.65, 0.9])
  })

  it('carries every emotion at full depth — a faint feeling is narrow, not washed out', () => {
    // One dominant feeling and one almost absent: both bands must reach the same colour, because
    // weight buys area and never depth.
    const texture = buildEmotionGradientTexture([
      { color: '#ff0000', weight: 0.97 },
      { color: '#ff0000', weight: 0.03 },
    ])
    const data = texture.image.data as Uint8Array
    const at = (t: number) => {
      const x = Math.min(255, Math.max(0, Math.round(t * 256 - 0.5)))
      return data[x * 4]
    }
    const centers = emotionRampCenters([
      { color: '#ff0000', weight: 0.97 },
      { color: '#ff0000', weight: 0.03 },
    ])
    expect(at(centers[1])).toBe(at(centers[0]))
    texture.dispose()
  })

  it.each([
    [998, 1, 1],
    [996, 2, 2],
    [979, 18, 2, 1],
    [988, ...Array<number>(12).fill(1)],
  ])(
    'keeps crowded hues distinct without expanding their territories (%i leading parts)',
    (...parts) => {
      const input = parts.map((weight, i) => ({ weight, color: i * 0x120a0e }))
      const gradient = buildEmotionGradientTexture()
      const data = gradient.image.data as Uint8Array
      const weights = parts.map((w) => w / 1000)
      const count = parts.length
      const field = emotionField({ gradient, count, weights })
      const centers = emotionRampCenters(input)
      const total = weights.reduce((a, b) => a + b, 0)
      expect(field.weights).toEqual(weights.map((w) => w / total))
      expect(field.anchors).toEqual(emotionAnchors(count))
      expect(field.radii).toEqual(field.weights.map(emotionRadius))
      expect(centers.at(-1)).toBeCloseTo(1 - weights[count - 1] / 2, 12)
      const first = parts.findIndex((w) => w <= 2)
      const version = gradient.version
      updateEmotionGradientTexture(gradient, input)
      const before = data.slice()
      input[count - 1].color = 0x00ff00
      updateEmotionGradientTexture(gradient, input)
      expect(gradient.image.data).toBe(data)
      expect(gradient.version).toBe(version + 2)
      expect(data.slice(0, -4)).toEqual(before.slice(0, -4))
      expect(data.slice(-4)).not.toEqual(before.slice(-4))
      for (let i = first; i < count; i++) {
        expectPinnedColor(field, i, gradient, 256 - count + i, input[i])
      }
      expectRampLookup(field, first - 1, gradient, centers[first - 1])
      gradient.dispose()
    },
  )

  it('keeps the same colour slots across a repaint below the precision of the sky weight key', () => {
    const weights = [0.998, 0.001, 0.001, 0]
    const input = weights.map((weight, i) => ({ weight, color: i * 0x442211 }))
    const gradient = buildEmotionGradientTexture(input)
    const field = emotionField({ gradient, count: 4, weights })
    input[0].weight -= 0.0000001
    input[3].weight += 0.0000001
    updateEmotionGradientTexture(gradient, input)
    for (const i of [1, 2, 3]) {
      expectPinnedColor(field, i, gradient, 252 + i, input[i])
    }
    gradient.dispose()
  })

  it('preserves the original clamped colour for genuinely zero shares', () => {
    const input = [0.9, 0.1, 0, 0, 0].map((weight, i) => ({ weight, color: i * 0x312204 }))
    const edge = buildEmotionGradientTexture(input.slice(0, 3))
    const gradient = buildEmotionGradientTexture(input)
    const weights = input.map((s) => s.weight)
    const field = emotionField({ gradient, count: input.length, weights })
    for (const i of [2, 3, 4]) {
      const texel = 251 + i
      expect(gradient.image.data?.slice(4 * texel, 4 * texel + 4)).toEqual(
        edge.image.data?.slice(-4),
      )
      expectRampLookup(field, i, gradient, (texel + 0.5) / 256)
    }
    gradient.dispose()
    edge.dispose()
  })

  it('keeps a true zero distinct from a later positive share rounded to the same key', () => {
    const input = [0.9999999, 0, 0.0000001].map((weight, i) => ({ weight, color: i * 0x442211 }))
    const gradient = buildEmotionGradientTexture(input)
    const field = emotionField({ gradient, count: 3, weights: [1, 0, 0] })
    const edge = buildEmotionGradientTexture(input.slice(0, 2))
    expect(gradient.image.data?.slice(-8, -4)).toEqual(edge.image.data?.slice(-4))
    expectPinnedColor(field, 2, gradient, 255, input[2])
    edge.dispose()
    gradient.dispose()
  })

  it.each([
    [0.992, 0.004, 0.004],
    [0.25, 0.748, 0.001, 0.001],
    [0.45, 0.001, 0.001, 0.548],
  ])('leaves spaced or custom-ordered bands at their midpoints (%f first)', (...weights) => {
    const input = stops(weights)
    const gradient = buildEmotionGradientTexture(input)
    const field = emotionField({ gradient, count: input.length, weights })
    emotionRampCenters(input).forEach((t, i) => expectRampLookup(field, i, gradient, t))
    gradient.dispose()
  })
})

function expectPinnedColor(
  field: ReturnType<typeof emotionField>,
  i: number,
  gradient: THREE.DataTexture,
  texel: number,
  stop: GradientStop,
) {
  const reference = buildEmotionGradientTexture([stop])
  const data = gradient.image.data as Uint8Array
  expect(data.slice(texel * 4, texel * 4 + 4)).toEqual(reference.image.data?.slice(0, 4))
  expectRampLookup(field, i, gradient, (texel + 0.5) / 256)
  reference.dispose()
}

// Inspect the actual lookup, including materials built before the first palette repaint.
function expectRampLookup(
  field: ReturnType<typeof emotionField>,
  i: number,
  gradient: THREE.Texture,
  t: number,
) {
  const textures: THREE.Texture[] = []
  const coordinates: number[] = []
  field.colorOf(i).traverse((node) => {
    if (node instanceof THREE.TextureNode) textures.push(node.value)
    if (node instanceof THREE.ConstNode) coordinates.push(Number(node.value))
  })
  expect(textures).toHaveLength(1)
  expect(textures[0]).toBe(gradient)
  expect(coordinates).toContain(t)
}

describe('emotion field graph', () => {
  it('builds a colour graph at every count, and shares that resolve', () => {
    const texture = buildEmotionGradientTexture(stops([0.4, 0.3, 0.2, 0.1]))
    for (const count of [1, 2, 5, MOODS]) {
      const weights = Array.from({ length: count }, (_, i) => count - i)
      const field = emotionField({ gradient: texture, count, weights })
      expect(field.anchors, `count ${count}`).toHaveLength(count)
      expect(field.color).toBeDefined()
      expect(field.presence).toBeDefined()
      expect(field.shareOf(0)).toBeDefined()
      expect(field.colorOf(count - 1)).toBeDefined()
      // Normalized shares, primary-first and summing to one.
      expect(field.weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 10)
      expect(field.weights[0]).toBeGreaterThanOrEqual(field.weights[count - 1])
    }
    texture.dispose()
  })

  it('mounts the blended colour on a material without throwing', () => {
    const texture = buildEmotionGradientTexture(stops([0.6, 0.4]))
    const field = emotionField({ gradient: texture, count: 2, weights: [0.6, 0.4] })
    const material = new THREE.MeshBasicNodeMaterial()
    material.colorNode = field.color
    expect(material.colorNode).toBeDefined()
    material.dispose()
    texture.dispose()
  })

  it('samples the supplied ramp and takes its presence from the sole emotion', () => {
    const gradient = buildEmotionGradientTexture(stops([7]))
    const field = emotionField({ gradient, count: 1, weights: [7] })
    expect(field.weights).toEqual([1])
    expect(field.radii).toEqual([Math.PI])
    expect(field.presence).toBe(field.shareOf(0))

    // Both the sky and features must follow a repaint of this same texture.
    for (const color of [field.color, field.colorOf(0)]) {
      const textures = new Set<THREE.Texture>()
      color.traverse((node) => {
        if (node instanceof THREE.TextureNode) textures.add(node.value)
      })
      expect(textures.size).toBe(1)
      expect(textures.has(gradient)).toBe(true)
    }
    gradient.dispose()
  })

  it.each([
    { weights: [], shares: [1] },
    { weights: [1], shares: [1] },
    { weights: [3, 1], shares: [0.75, 0.25] },
  ])(
    'clamps colour, share and angle queries to the end bands for $weights',
    ({ weights, shares }) => {
      const gradient = buildEmotionGradientTexture(stops(weights))
      const field = emotionField({ gradient, count: weights.length, weights })
      expect(field.weights).toEqual(shares)
      for (const query of [field.colorOf, field.shareOf, field.angleTo]) {
        const first = query(0)
        const last = query(shares.length - 1)
        expect(first.isNode).toBe(true)
        expect(last.isNode).toBe(true)
        if (shares.length > 1) expect(last).not.toBe(first)
        expect(query(-1)).toBe(first)
        expect(query(99)).toBe(last)
      }
      gradient.dispose()
    },
  )
})
