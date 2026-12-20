import { it, expect } from 'vitest'
import * as THREE from 'three/webgpu'
import { advancePassage, holdCamera } from './MemoryPassage.tsx'
it('travels along the exact original ray from an arbitrary orbit, with no camera turn', () => {
  const camera = new THREE.PerspectiveCamera(55)
  camera.position.set(42, -53, -126)
  camera.lookAt(0, 0, 0)
  const held = holdCamera(camera)
  let previous = held.origin.length()
  const eye = { yaw: 0, pitch: 0 }
  for (let i = 0; i <= 100; i++) {
    const shade = advancePassage(camera, held, { progress: i / 100, eye })
    expect(camera.position.length()).toBeLessThanOrEqual(previous)
    expect(camera.position.clone().cross(held.origin).length()).toBeLessThan(1e-8)
    expect(camera.quaternion.equals(held.rotation)).toBe(true)
    if (i === 68) expect(shade).toBe(1)
    previous = camera.position.length()
  }
  expect(previous).toBe(0)
  expect(camera.fov).toBe(55)
  advancePassage(camera, held, { progress: 1, eye: { yaw: 1, pitch: 0.5 } })
  expect(camera.quaternion.equals(held.rotation)).toBe(false)
  advancePassage(camera, held, { progress: 0, eye })
  expect(camera.position.equals(held.origin)).toBe(true)
  expect(camera.quaternion.equals(held.rotation)).toBe(true)
})
