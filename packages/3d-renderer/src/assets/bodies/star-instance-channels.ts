import type { InstanceChannels } from '../../layers/InstancedNodeLayer.tsx'
import {
  STAR_INSTANCE_BRIGHTNESS,
  STAR_INSTANCE_SCALE,
  STAR_INSTANCE_SEED,
  STAR_INSTANCE_TINT,
} from './star-body.ts'

/** The four per-instance arrays the star body reads; `tint` has stride 3, the rest stride 1. */
export interface StarInstanceArrays {
  readonly scales: Float32Array
  readonly tint: Float32Array
  readonly brightness: Float32Array
  readonly seed: Float32Array
}

/**
 * The star body's per-instance buffer contract, written once beside the body that reads it:
 * attribute names, item sizes, their order, and the vertex-scale mirror. Each array is handed
 * through by identity, so a caller that keeps `scales`, tint and seed stable and replaces only
 * brightness uploads brightness alone.
 */
export function starInstanceChannels({
  scales,
  tint,
  brightness,
  seed,
}: StarInstanceArrays): InstanceChannels {
  return {
    scales,
    attributes: [
      { name: STAR_INSTANCE_TINT, array: tint, itemSize: 3 },
      { name: STAR_INSTANCE_BRIGHTNESS, array: brightness, itemSize: 1 },
      { name: STAR_INSTANCE_SEED, array: seed, itemSize: 1 },
    ],
    vertexScaleAttribute: STAR_INSTANCE_SCALE,
  }
}
