import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three/webgpu'

// Shared R3F layer: a group whose visibility is polled every frame, for a set of layers that must
// appear or go at a moment that changes per frame (a crossing passing a threshold) without that
// moment ever becoming React state. Hidden, the renderer skips the whole subtree; the children's own
// frame work keeps running, so showing them again draws this frame's picture, not a stale one.
export function FrameVisibility({
  getVisible,
  children,
}: {
  readonly getVisible: () => boolean
  readonly children: ReactNode
}) {
  const group = useRef<Group>(null)
  useFrame(() => {
    if (group.current) group.current.visible = getVisible()
  })
  return <group ref={group}>{children}</group>
}
