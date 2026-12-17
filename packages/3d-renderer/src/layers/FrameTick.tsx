import { useFrame } from '@react-three/fiber'

// Shared R3F layer: hands the frame delta to a plain callback so consumers outside the
// three boundary (e.g. a worker bridge pump) can run per-frame work without importing
// R3F. The callback must not set React state or read a store per frame (§3.2).
//
// `priority` orders the callback against the other per-frame work: a negative one runs before every
// layer at the default 0 (a step whose output those layers read this frame), never past PostFX's 1.
export function FrameTick({
  onFrame,
  priority = 0,
}: {
  readonly onFrame: (dt: number) => void
  readonly priority?: number
}) {
  useFrame((_, delta) => onFrame(delta), Math.min(0, priority))
  return null
}
