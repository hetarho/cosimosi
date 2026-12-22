---
gusta-kind: review
---
# REVIEW arrival-light-261222
> st:converted@261222 | scope:packages/universe-render | at:6bd21858 | base:ARCH@10

## summary
Let the universe's light come up on arrival instead of cutting in at full brightness.

## findings
- F1 [o] P3 `packages/universe-render/src/SpotlightDim.tsx:27–88`: the only `SceneExposure` writer starts its level at 1 and nothing else eases the first frames (`packages/3d-renderer/src/canvas/UniverseCanvas.tsx:133–134,230–241` switches the frame loop from `never` straight to `always` once the renderer is ready), so every mount of a universe surface, cold or returning from another route, presents the fully lit sky over the flat page ground in one frame. ← a cut from a flat ground to a lit sky reads as a page finishing loading; light rising from dark through the exposure path reads as eyes adjusting to the night, and it also covers bodies whose pipelines finish compiling a few frames apart →T443

## notes
- Allowed change: a pure arrival-gain step, its ownership at the top of `UniverseSceneLayers` so the inner and outer branches share it, its product with the spotlight dim inside `SpotlightDim`, and the adjacent unit tests. No renderer lifecycle, canvas host, material, DOM or values.yaml change: the rise reuses `rendering.spotlight_fade_lambda`. No SSOT text changes: VIS-25 already sends every scene-wide dim through `SceneExposure`, and the unit tests carry the once-per-mount rule.
- Preserve VIS-25 (one exposure path, hues held, the host's exposure restored on unmount, nothing written while the level has not moved), VIS-50 (the spotlight dim, its hold clock and its reduced-motion rule; a spotlight armed on arrival composes as dim × gain), VIS-36 (nothing behind the canvas), VIS-23/26/27 (shared layer, so both platforms). Input stays live from the first frame.
- The gain starts at 0 and settles exactly at 1, once per mount of the layers. Returning from the inner sky remounts `SpotlightDim` and must not replay it. A long first frame must not swallow the rise, so each frame advances it by at most 1/30 s; under 30 frames a second it runs proportionally longer, by design. Reduced motion starts fully lit (UI-10 allows the opacity change, but an arrival held in the dark adds nothing for that viewer).
- The dust chrome is drawn after tone mapping (VIS-52), so it is expected to gather at full light while the scene rises; the worker confirms that in `DustChromeLayer.tsx` and records it.
- Evidence is deterministic only: no render was taken. Owner check: hard reload of the universe page; leave to another route and come back; a diary jump to a star (the spotlight dim still plays); enter and leave the inner sky (no second rise); OS reduced motion on (lit at once).
- Risk: low to medium. With an exponential rise at 3.4/s the frame is under 30% light for about 0.1 s and 95% at about 0.9 s; the first frame is black against the dark page ground, which may read as a faint dip. Rollback is removing one multiplication. `/demo` composes its own scene and is not covered.
