import { describe, expect, it } from 'vitest'
import { PerspectiveCamera } from 'three/webgpu'

import { SCREEN_ANCHOR_STRIDE, projectScreenAnchors } from './screen-anchors.ts'

// The DOM hit areas sit wherever this says a point is, so the three cases a hit area depends on are
// pinned: a point in view, a point behind the eye (reported toward the edge it would come in from),
// and a point with no coordinate yet.
describe('projectScreenAnchors', () => {
  const camera = new PerspectiveCamera(55, 2, 0.1, 1000)
  camera.position.set(0, 0, 0)
  camera.lookAt(0, 0, -1)
  camera.updateMatrixWorld()

  it('puts a point straight ahead at the centre of the frame, in front', () => {
    const out = new Float32Array(SCREEN_ANCHOR_STRIDE)
    projectScreenAnchors(camera, [0, 0, -10], 1, 800, 400, out)
    expect(out[0]).toBeCloseTo(400)
    expect(out[1]).toBeCloseTo(200)
    expect(out[2]).toBe(1)
  })

  it('reports a point behind and to the right far out on the right, not in front', () => {
    const out = new Float32Array(SCREEN_ANCHOR_STRIDE)
    projectScreenAnchors(camera, [5, 0, 10], 1, 800, 400, out)
    expect(out[0]).toBeGreaterThan(800)
    expect(out[2]).toBe(0)
  })

  it('reports a missing point as not in front', () => {
    const out = new Float32Array(SCREEN_ANCHOR_STRIDE * 2)
    projectScreenAnchors(camera, [Number.NaN, 0, 0], 2, 800, 400, out)
    expect(out[2]).toBe(0)
    expect(out[5]).toBe(0)
  })
})
