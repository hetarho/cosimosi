import { describe, expect, it } from 'vitest'

import { SKY_FOLLOW_RADIUS, SKY_SPHERE_RADIUS, UNIVERSE_CANVAS_FAR } from '@cosimosi/3d-renderer'
import { UNIVERSE_CAMERA_RIG } from '@cosimosi/universe/scene'

import { UNIVERSE_BACKDROP } from './UniverseSceneLayers.tsx'

// The one place all four numbers of the backdrop nesting invariant meet — the camera rig lives in
// @cosimosi/universe, the shell radius in generated config, the sky and the far plane in the
// renderer. Nothing else compares them, so a radius tuned in values.yaml can pass every other gate
// and still open the scene onto a hole. Both platform profiles are pinned: mobile carries its own
// count and its own radius, and a mobile-only camera envelope must not slip past this.
describe('backdrop scale ordering', () => {
  for (const [platform, profile] of Object.entries(UNIVERSE_BACKDROP)) {
    it(`nests the ${platform} backdrop inside the camera envelope and the far plane`, () => {
      // The latent web runs well past the lens but stays inside the star backdrop (VIS-42).
      expect(profile.latentWeb.reach).toBeLessThan(profile.starField.radius)
      const chain = [
        UNIVERSE_CAMERA_RIG.maxDistance,
        profile.starField.radius,
        SKY_SPHERE_RADIUS,
        UNIVERSE_CANVAS_FAR,
      ]
      for (let i = 1; i < chain.length; i++) {
        expect(chain[i], `${platform} step ${i}: ${chain[i - 1]} < ${chain[i]}`).toBeGreaterThan(
          chain[i - 1]!,
        )
      }
    })

    it(`keeps the followed ${platform} sky past every mote and inside the far plane`, () => {
      // Centred on the camera, the sky must clear the farthest a mote can be from the eye: the
      // zoom-out limit plus the shell radius. It tests depth after the opaque motes, so a nearer
      // sphere would paint over them (VIS-42).
      const farthestMote = UNIVERSE_CAMERA_RIG.maxDistance + profile.starField.radius
      expect(SKY_FOLLOW_RADIUS - farthestMote).toBeGreaterThanOrEqual(100)
      expect(SKY_FOLLOW_RADIUS).toBeLessThan(UNIVERSE_CANVAS_FAR)
      // The free hold's pan is unbounded: every mote stays in front of the followed sky while the
      // camera is within the sky-sphere radius of the origin, where the origin-centred sphere it
      // replaces already lost the camera, so no camera position is worse than before.
      expect(SKY_SPHERE_RADIUS + profile.starField.radius).toBeLessThanOrEqual(SKY_FOLLOW_RADIUS)
      expect(SKY_FOLLOW_RADIUS + 50).toBeLessThanOrEqual(UNIVERSE_CANVAS_FAR)
    })
  }

  it('gives the native MVP the cheaper backdrop', () => {
    expect(UNIVERSE_BACKDROP.mobile.starField.count).toBeLessThan(
      UNIVERSE_BACKDROP.web.starField.count,
    )
    expect(UNIVERSE_BACKDROP.mobile.latentWeb.moteSpacing).toBeGreaterThan(
      UNIVERSE_BACKDROP.web.latentWeb.moteSpacing,
    )
    expect(UNIVERSE_BACKDROP.mobile.latentWeb.knotMotes).toBeLessThan(
      UNIVERSE_BACKDROP.web.latentWeb.knotMotes,
    )
    expect(UNIVERSE_BACKDROP.mobile.latentWeb.strandSegments).toBeLessThan(
      UNIVERSE_BACKDROP.web.latentWeb.strandSegments,
    )
    expect(UNIVERSE_BACKDROP.mobile.latentWeb.reach).toBeLessThan(
      UNIVERSE_BACKDROP.web.latentWeb.reach,
    )
  })
})
