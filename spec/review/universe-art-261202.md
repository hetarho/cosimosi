---
gusta-kind: review
---
# REVIEW universe-art-261202
> st:converted@261202 | scope:packages/3d-renderer | at:5480ab4d | base:ARCH@6

## summary
The owner requested a five-hour local art pass on the existing universe concepts. The scouts identified the default scene and contrasting ornament families that can change visually within VIS, DECOR and MKT.

## findings
- F1 [o] P3 `grainient-sky.ts:35–44`: The emission is multiplied after the ceiling and the marbling lacks a structured dark lane. →T268
- F2 [o] P3 `soft-aurora-sky.ts:35–59 and iridescence-sky.ts:49–59`: A pair of symmetric crests and an elevated shimmer floor suppress the voids that give each medium a silhouette. →T269
- F3 [o] P3 `star-shapes.ts:202–247`: Each face has one normal-derived shade, so its broad crown and film have no interior cut at close range. →T270
- F4 [o] P3 `backdrop-scatter.ts:153–176`: Squeezing one plane and scattering four identical arms leaves little longitudinal structure. →T271
- F5 [o] P3 `gist-star-body.ts:33–55 and gist-shapes.ts:146–153`: The halo samples grain after instancing and has a nonzero limb floor. The echo reduces amplitude at a fixed ring width. →T272
- F6 [o] P3 `prismatic-burst-sky.ts:66,93–104`: The front angle and radial pass both suppress the entering view. The measured baseline has only 2.12% of pixels at maximum sRGB channel 24/255 or above, including stars. →T275
- F7 [o] P3 `lightfall-sky.ts:58–65`: The meridional sawtooth resets at the same latitude through the width of a shaft, producing broad horizontal steps. →T276
- F8 [o] P3 `evil-eye-sky.ts:51–69,105–108 and sky-domain.ts:68–71`: Isotropic waves swamp the small slit and an ungated tangent projection folds the backside onto the same eye. →T277
- F9 [o] P2 `StarField.tsx:71–76,123–140,163`: bug: Empty → Milky Way leaves the selected mesh hidden with count zero despite populated matrices. Going directly from Even produces 6,240 visible instances on the same camera. →T278
- F10 [o] P3 `backdrop-motes.ts:77–81,187–193 and StarField.tsx:84–93`: The largest default motes are flat grey shapes up to 9 × 7 display pixels on the five-feeling sky. Uniform material response removes the optical distinction between their centre and edge. →T279
- F11 [o] P3 `star-body.ts:106–116`: The seeded orb has broad relief in its surface geometry, but the material gives its interior a faint high-frequency shimmer at nearly even value. →T280
- F12 [o] P3 `ferrofluid-sky.ts:43–59`: Three views show a cloud with faint outlines. →T281
- F13 [o] P3 `floating-lines-sky.ts:31–43,53–68 and sky-domain.ts:56–62`: The common near-vertical tangent turns most bundles into a screen of parallel poles. →T282
- F14 [o] P3 `plasma-wave-sky.ts:60–75`: The lone coil can leave the opening almost empty and many coils add their broad halos to a pale wash. →T283
- F15 [o] P2 `spec/work/skyart.json`: the generated work snapshot fails the repository Prettier gate on a clean integration commit. New arrays written by GUSTA use its own JSON serialization. →T284
- F16 [o] P3 `ColorField.tsx:94–115`: the radial feather and compressed gas density produce round beads around the facets in a real four-memory scene. Give the outer gas directional variation while keeping the brightest point on its memory. →T285
- F17 [o] P3 `AwakenNeuron.tsx:54–57`: five simultaneous white-gold flares form flat discs over the ends of the links in the first demo launch. Concentrate the light at each core and let its edge soften into the surrounding sky. →T286

## notes
- Direct gusta-self-improve delegation on 261202. The coordinator checked the cited source at 5480ab4d after read-only proposals from sky, objects and gallery. The observe log was empty. No new domain rule is required.
- Each task fixes its paths, preservation conditions and measurements. Allow 45–60 minutes per implementation in parallel within the session budget, with further time for render inspection and independent review. Keep an isolated commit per concept for rollback.
- Review reduced-motion and live scenes at the same viewport, camera, palette, seed and developed time where possible. Observe frame timing on the same backend. Preserve interaction, emotion projection, layer order, instance counts and motion preferences.
- The existing poster finding in review/landing-tutorial-ux-261109 F18 belongs to this pass because the revised default sky reaches /login and /about. The original finding owns the poster task.
- Keep filament and cell-star meanings. Inspect the remaining sky families against a rendered contact sheet before widening any recipe work.
- The gallery scout captured the twelve default-angle skies on the 5480ab4d renderer, using Chrome on Apple Metal. Based on those frames and their source, adopt F6–F8 within the same overall time budget. Each is limited to a named shader, with identical palette and camera checks and an independent review.
- The gallery scout reproduced the Empty selection defect on the physical Metal adapter. The empty and broken Milky Way frames match byte-for-byte; direct selection produces a populated image. Adopt F9 to enable the ornament to be seen, F10 for the neutral default motes, and F11 for the orb. Preserve the VIS-43 primitive and the VIS-31 memory channels; the small real-render scenes are the visual measurement.
- At one, five and thirteen moods with front and oblique views, adopt F12–F14. Keep the print grain of Grainstorm, dye marbling of Liquid Ether and dotted rings of Pixel Blast: all three read distinctly at those angles. The remaining body registries retain their existing character.
- The poster worker reproduced F15 on 2db31d41 and the coordinator confirmed it on the clean 35acd878 descendant. Follow the established treatment of generator-owned outputs. Validate snapshot JSON remains readable, all source formatting stays checked and the producer can write a fresh snapshot without breaking a subsequent task.
- At bb62f0eb, the actual two-launch demo showed four glow kernels with 22–29 pixel projected radii. The full, isolated and removed-layer frames in the ambient-scout evidence identify the round edge; the isolated thirteen-memory scene shows it across colours and views. Adopt a material-only change under VIS-35 within 45 minutes of art iteration. Keep the neutral ambient layers as drawn. Compare the same seed, camera, palette, strength and backend before and after.
- The gallery scout captured the first and second real demo launches at intermediate frames on the original renderer and integrated art. The peak crop and raw pixel measurements in gallery-beta-birth identify the uniform disc from the generic sphere source. Adopt a narrowly scoped optical treatment for the awaken flare under VIS-34 and preserve the existing choreography. Allow 35 minutes of implementation and render testing, plus independent review.
