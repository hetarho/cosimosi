import { normalView, positionViewDirection } from 'three/tsl'

// Both vectors are unit length in view space. The eye ray varies across a perspective
// image, and the two walls of a translucent shell share the same grazing response.
export function viewFacing() {
  return normalView.dot(positionViewDirection).abs().clamp(0, 1)
}
