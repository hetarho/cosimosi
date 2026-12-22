---
gusta-kind: review
---
# REVIEW sky-at-infinity-261222
> st:converted@261222 | scope:packages/3d-renderer packages/universe-render apps/web spec/ssot/VIS.md | at:6bd21858 | base:ARCH@10

## summary
Put the outer sky at infinity, as the inner sky already is, so zooming and travelling move the stars against it instead of shrinking it with the scene.

## findings
- F1 [o] P3 `packages/universe-render/src/UniverseSceneLayers.tsx:133–140`: outside, the sky is a fixed sphere of radius 700 at the world origin while the camera ranges from 8 to 420 units out (`packages/universe/src/camera-rig.ts:11–14`). Computed from those numbers at the skin's 55° field of view, the half-angle of sky in frame grows from 27.5° at the centre to about 43.6° at the zoom-out limit, so the painting shrinks about 1.6× with the scene; orbiting 100 units out, the sky turns at about 0.875× the camera's rate and the far motes at about 0.82×, a 6% difference where a sky at infinity gives 18%. Inside, the same component already follows the camera (`followCamera`, radius 14000). ← a sky that scales and swings with the scene reads as a painted ball around a model; a sky that only turns reads as distance →T445

## notes
- Allowed change: a named followed radius in `backdrop-scale.ts` with its exports, the `SkySphere` props of the universe scene and the demo scene outside the inner sky, the nesting guard, the adjacent tests, and the VIS-42 wording (r9, in this branch). `SkySphere` itself, the recipes, the star backdrop, the camera envelope, the far plane and values.yaml stay as they are.
- The followed radius must exceed the farthest a mote can be from the camera, `maxDistance` + the star-backdrop radius (420 + 520 = 940), and stay under `UNIVERSE_CANVAS_FAR` (1400): the sky material is blended whenever its opacity is below one (`SkySphere.tsx:112–115`), so it is drawn after the opaque motes and tests depth, and a nearer followed sphere would paint over them.
- The free hold's pan is unbounded, so the camera can leave the envelope (found in review of the first submission). The followed radius is therefore also at least `SKY_SPHERE_RADIUS` plus the star-backdrop radius (1220): every mote stays in front of the followed sky while the camera is within radius minus 520 of the origin, which is farther than the 700 at which today's sphere loses the camera. Bounding the pan is left as a separate navigation proposal.
- Benches, previews and the empty sky keep the origin-centred `SKY_SPHERE_RADIUS`; their cameras do not travel.
- Preserve VIS-29 (order and depth flags), VIS-36, VIS-37, VIS-40 and the crossing: on the far part of a crossing the outer sky stays followed, on the near part the inner sky takes over as today. Expected side effect, not measured: the sky no longer shifts at the swap, because both sides now read the view direction alone.
- Every worn `BACKGROUND` recipe stops scaling with zoom; the painting stays at the magnification it has at the centre today.
- Evidence is deterministic only: the nesting guard walks the new inequality for both platform profiles and scene tests pin the props. No render was taken. Owner check: on the universe page and `/demo`, zoom from the closest to the farthest view and orbit at the far view: the sky keeps its size, the backdrop stars slide against it, and no star disappears at the far view; then enter and leave the inner sky.
- Risk: medium. A wrong radius hides far motes or clips the sky, which the guard pins but only a look confirms. Rollback is the two host props.
