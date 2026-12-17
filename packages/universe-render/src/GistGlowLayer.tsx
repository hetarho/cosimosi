import { useCallback, useMemo } from 'react'

import { PointGlow } from '@cosimosi/3d-renderer'
import { gistGlowPresence, gistGlowTint, type InnerSkyInstance } from '@cosimosi/universe/scene'

export interface GistGlowLayerProps {
  /** One per memory with a published gist; with none there is no light and no entrance. */
  readonly instances: readonly InnerSkyInstance[]
  /** The universe centre — the self ([INV-7]) — where every published gist overlaps. */
  readonly centre: readonly [number, number, number]
  /** The crossing's travelled share: the light gives way to the parted stars as the viewer arrives. */
  readonly progressRef: { readonly current: number }
}

/**
 * World radius of the light at the centre. Big enough to read as the one entrance from the arrival
 * distance, small enough to sit inside the lens's own middle rather than over its stars.
 */
const GIST_GLOW_RADIUS = 7

// The light at the centre (proposed UL-25 `gist-glow`): where every published gist overlaps, seen from
// outside as one light — the single entrance to the inner sky, replacing the lifted gist copy
// ([CONSOL-6] opened by the one-universe ideation). One draw. Its colour is the gists' mean and its
// amplitude is fixed, so a universe with more gists shows a differently tinted light, never a
// brighter one. It names no gist and takes no pick: choosing one gist from outside was dropped.
export function GistGlowLayer({ instances, centre, progressRef }: GistGlowLayerProps) {
  const tint = useMemo(() => gistGlowTint(instances), [instances])
  const getPresence = useCallback(() => gistGlowPresence(progressRef.current), [progressRef])
  if (!tint) return null
  return (
    <PointGlow position={centre} radius={GIST_GLOW_RADIUS} tint={tint} getPresence={getPresence} />
  )
}
