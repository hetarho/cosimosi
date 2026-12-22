// The backdrop nests, and every layer of it must stay in this order (tech/rendering.md):
//
//   camera zoom-out limit < StarField shell < SkySphere radius < canvas far plane
//
// Each `<` is load-bearing. A camera that outruns the star shell sees the field as a ball hanging in
// the middle of the frame instead of a sky around it; a camera that leaves the sky sphere loses the
// background entirely (it is painted on the sphere's INNER face); and a sky beyond the far plane is
// clipped into a growing hole straight ahead as you pull back.
//
// The two ends of the ordering live elsewhere — the zoom-out limit with the rigs, the shell radius
// in `rendering.star_field_radius[_mobile]` — so these two are named here rather than left as bare
// defaults in the components: `universe-render/backdrop-scale.test` walks all four as one chain, and the web
// and native canvas hosts must not drift to different far planes.
//
// A navigable surface (the universe scene, the demo) does not keep the sky at the origin: it centres
// the sphere on the camera (`followCamera`), so zoom and travel never scale or shift the sky and the
// star backdrop moves against it (VIS-42). That sphere nests by distance from the CAMERA instead, and
// it clears two lower bounds and stays under the far plane:
//
//   camera zoom-out limit + StarField shell < SKY_FOLLOW_RADIUS     (orbiting the origin)
//   SKY_SPHERE_RADIUS     + StarField shell <= SKY_FOLLOW_RADIUS    (panned away from it)
//   SKY_FOLLOW_RADIUS + 50 <= canvas far plane
//
// The sky draws after the opaque motes and tests depth, so any mote farther from the eye than the
// followed radius dims behind the sky. The first bound is the farthest a mote can be from a camera
// orbiting the origin. The free hold's pan is unbounded and can carry the camera past that envelope,
// so the second bound keeps every mote in front while the camera stays within the sky-sphere radius
// of the origin: the distance at which the origin-centred sphere this replaces lost the camera
// altogether, so no camera position is worse than before. Bounding the pan is a navigation decision.

/** Default radius of the enclosing emotion sky sphere. */
export const SKY_SPHERE_RADIUS = 700

/**
 * Radius of the outer sky when it follows the camera. 1300 clears both lower bounds above: 940 for
 * a camera at the zoom-out limit (420 + star shell 520) and 1220 for the panned case (sky sphere 700
 * + shell 520), and leaves 100 before the 1400 far plane. Every mote stays in front of the sky while
 * the camera is within 1300 - 520 = 780 of the origin.
 */
export const SKY_FOLLOW_RADIUS = 1300

/** Default camera far clip plane. R3F's own default (1000) is too near for the enclosing sky. */
export const UNIVERSE_CANVAS_FAR = 1400
