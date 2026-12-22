---
gusta-kind: review
---
# REVIEW galaxy-arrival-frame-261222
> st:converted@261222 | scope:packages/3d-renderer | at:6bd21858 | base:ARCH@10

## summary
Turn the galaxy painting so the view the universe opens on holds its nebula instead of its dark cap.

## findings
- F1 [o] P3 `packages/3d-renderer/src/assets/sky/galaxy-sky.ts:14–17`: the painting's latitude is read from the direction's y, so its poles lie on the world's ±y axis, and the universe opens looking almost straight at one. The pinned hold, the default on every load (VIS-46), seats the camera 90 units out at 12° elevation looking along `(0, 0.978, -0.208)`, painting latitude 78°; the free hold opens from `[0, -80, 42]` at latitude 62° (`packages/universe/src/camera-rig.ts:25`). Measured on the decoded `flight-sky.webp` (4096×2048, Rec. 709 linear luminance, painting only, 64×64 rays, 55° vertical field of view): the painting's mean luminance by latitude is 0.024–0.045 within ±25° of its equator and 0.002–0.006 beyond ±45°; the pinned opening frame averages 0.004 at 16:9 against a brightest pinned frame of 0.027 a third of a turn away. ← the richest part of the default sky (VIS-55) is outside the first frame every visitor sees →T446

## notes
- Allowed change: one constant rotation of the direction the galaxy recipe reads, in the node and its CPU profile alike, with one new sampled test file. No other recipe, no uniform, texture, pass or values.yaml change; `SkySphere`, the skin and the camera stay as they are.
- Measured the same way for a turn about the world x axis that lowers the opening frame's latitude by 45° (centre at painting latitude 33° in the pinned hold): pinned opening at 16:9, whole frame 0.012, lower half 0.018 (from 0.004), central 20° cone 0.007; at 9:19.5, 0.013, 0.020 and 0.007; the free hold's opening frame, 0.015, 0.021 and 0.020. At 50° the pinned lower half reaches 0.020 and the free hold's centre sits on the band (cone 0.033). Over one pinned turn at 50° the twelve frames run from 0.006 to 0.032, so the turn still passes through open night.
- Preserve VIS-36, VIS-37 (the lookup still reads the surface direction), VIS-38's galaxy exception, VIS-55 (same painting, drift, clouds, headroom 0.68 and opacity 0.88, toned behind the web) and the sampled bands of `sky-effects.test.ts`, which measure the whole sphere and so should not move.
- The same recipe surrounds the inner sky (CONSOL-23), which turns with it. The viewer looks around freely there, so no composition is fixed inside.
- This departs from the orientation of the kept B study; selecting this candidate is the owner's decision on that. Owner check: reload the universe page and `/demo` (the nebula sits low in the opening frame and the stars at the centre stay legible), make one slow full turn in the pinned hold, switch to the free hold and reload, then look around inside the inner sky.
- Evidence is non-browser by VIS-53. No render was taken. Risk: medium, a brighter backdrop behind stars and filaments in the opening frame. Rollback is one constant.
