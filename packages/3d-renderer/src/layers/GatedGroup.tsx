import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three/webgpu'

export interface GatedGroupProps {
  /** Polled every frame; while false nothing inside is drawn. Its frame work keeps running. */
  readonly isVisible: () => boolean
  readonly children: ReactNode
}

/** Before the default-priority layers, so a hidden frame is never drawn once. */
const GATE_PRIORITY = -1

/**
 * Shared R3F layer: hides a set of layers without unmounting them, on a condition read per frame
 * rather than through React state — a crossing can take a whole scene out of the picture at the
 * exact frame it is covered, and bring it back with its pipelines already built. A group carries no
 * render order of its own, so the layers inside keep theirs (VIS-29).
 */
export function GatedGroup({ isVisible, children }: GatedGroupProps) {
  const group = useRef<Group>(null)
  useFrame(() => {
    const node = group.current
    if (node) node.visible = isVisible()
  }, GATE_PRIORITY)
  return <group ref={group}>{children}</group>
}
