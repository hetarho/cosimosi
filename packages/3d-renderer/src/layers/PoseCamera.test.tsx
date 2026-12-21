// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'

const renderer = vi.hoisted(() => ({
  frame: null as null | ((state: unknown, delta: number) => void),
  priority: 0 as number | undefined,
  camera: null as unknown,
}))
vi.mock('@react-three/fiber', () => ({
  useFrame: (frame: typeof renderer.frame, priority?: number) => {
    renderer.frame = frame
    renderer.priority = priority
  },
  useThree: (select: (state: unknown) => unknown) => select({ camera: renderer.camera }),
}))
import { PoseCamera, type CameraAxes } from './PoseCamera.tsx'

afterEach(cleanup)
it('hands over the held camera, drives it from the pose, and gives the pose back on unmount', () => {
  const camera = new PerspectiveCamera(55, 4 / 3, 0.1, 1400)
  camera.position.set(170, -260, 210)
  camera.lookAt(40, 90, -30)
  camera.updateMatrixWorld()
  const held = { position: camera.position.clone(), quaternion: camera.quaternion.clone() }
  const projection = camera.projectionMatrix.clone()
  renderer.camera = camera
  const pose = new Float32Array([0, 0, 30000, 0, 0, 0, 1])
  const begin = vi.fn<(axes: CameraAxes) => void>()
  const frames: number[][] = []
  let next = 40000
  const view = render(
    <PoseCamera
      pose={pose}
      minFar={20000}
      onBegin={begin}
      onFrame={(dt, w, h) => {
        frames.push([dt, w, h])
        pose[2] = next
      }}
    />,
  )
  expect(begin).toHaveBeenCalledTimes(1)
  const axes = begin.mock.calls[0][0]
  expect(axes.position).toEqual([170, -260, 210])
  const turn = (v: Vector3) => v.applyQuaternion(held.quaternion).toArray()
  axes.right.forEach((c, i) => expect(c).toBeCloseTo(turn(new Vector3(1, 0, 0))[i], 6))
  axes.up.forEach((c, i) => expect(c).toBeCloseTo(turn(new Vector3(0, 1, 0))[i], 6))
  axes.forward.forEach((c, i) => expect(c).toBeCloseTo(turn(new Vector3(0, 0, -1))[i], 6))

  expect(renderer.priority).toBe(-1)
  const turned = new Quaternion().setFromAxisAngle(new Vector3(0.3, 0.8, -0.5).normalize(), 1.1)
  pose.set([turned.x, turned.y, turned.z, turned.w], 3)
  renderer.frame?.({ size: { width: 640, height: 480 } }, 0.016)
  expect(frames).toEqual([[0.016, 640, 480]])
  expect(camera.position.toArray()).toEqual([0, 0, 40000])
  expect(camera.quaternion.toArray()).toEqual(Array.from(pose.subarray(3)))
  expect(camera.far).toBe(60000)
  next = 100
  renderer.frame?.({ size: { width: 640, height: 480 } }, 0.016)
  expect(camera.far).toBe(20000)

  view.unmount()
  expect(camera.position.toArray()).toEqual(held.position.toArray())
  expect(camera.quaternion.toArray()).toEqual(held.quaternion.toArray())
  expect(camera.far).toBe(1400)
  expect(camera.projectionMatrix.elements).toEqual(projection.elements)
})
