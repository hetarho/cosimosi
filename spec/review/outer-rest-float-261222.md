---
gusta-kind: review
---
# REVIEW outer-rest-float-261222
> st:converted@261222 | scope:packages/3d-renderer packages/universe packages/universe-render | at:6bd21858 | base:ARCH@10

## summary
Let the outer universe drift at rest the way the inner sky already does, so depth reads as parallax while the viewer only looks.

## findings
- F1 [o] P3 `packages/3d-renderer/src/layers/NavigationRig.tsx:292–308`: at rest the rig only calls `controls.update()` (free) or `stepPinnedView` (pinned), so once the control damping has run out the outer camera is exactly still, and on native it never moves at all. The inner sky floats at rest (`packages/universe/src/inner-sky.ts:297–336`, CONSOL-24: "it should feel like floating through space"), so leaving it lands on a frozen view. A still camera gives stars, web, backdrop and sky no relative motion, which is the one depth cue a 3D scene has without stereo. ← the frame loop already runs continuously (VIS-24); a view translation costs no GPU time →T441

## notes
- Allowed change: a pure rest-float reducer beside the rig, its wiring into `NavigationRig`, a `restFloat` block of camera-rig constants, one `reducedMotion` prop passed from `UniverseSceneLayers`, and the adjacent unit tests. No shader, layer, store, machine or values.yaml change. VIS-0 keeps camera feel a code constant, so no SSOT text changes; UI-10 already removes parallax under reduced motion.
- The float is a translation along the camera's own right and up. It never rolls or turns the camera, never moves the look target, the pinned centre or the pinned home pose (VIS-46), and never becomes state (VIS-17). Controls, the pinned step, the glide goal and the arrival latch (VIS-45) read the pose without the float.
- Bound: the offset length stays within `min(amplitude, maxAngle × distance from the camera to the look target)`, the inner sky's rule with the look distance in place of the nearest star. Any camera change, a glide, an unsettled pinned frame, a suspended rig and reduced motion take the float away; it returns only after the view has been still.
- Expected effect, not measured: at the opening pose (radius 90) a body at the look distance moves at most about 0.34° (about 6 px on a 1000 px tall view) over 7–10 s, nearer bodies more, the backdrop and the sky under a pixel. No render was taken in this run; the owner judges the feel by hand.
- Owner check: on the universe page in both holds, leave the pointer still for about three seconds, then drag, zoom and release; select a star and wait; enter and leave the inner sky; repeat with the OS reduced-motion setting on (no float). The same on mobile.
- Risk: medium. The remove-then-apply discipline must hold across the inner-sky crossing and across control handlers that move the camera between frames. Rollback is removing the rig wiring; the reducer has no other consumer.
