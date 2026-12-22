---
gusta-kind: review
---
# REVIEW star-birth-start-261222
> st:converted@261222 | scope:packages/universe-render | at:6bd21858 | base:ARCH@10

## summary
Start a new star's birth ease on the first frame it can be drawn, so it grows from nothing instead of appearing part-grown or whole.

## findings
- F1 [o] P3 `packages/universe-render/src/star-appearance.ts:42–62`: `advanceStarAppearance` advances every entry's ease from the frame the memory enters the store, while `packages/3d-renderer/src/layers/instance-compose.ts:79–83` draws a zero matrix until the coordinate buffer holds the star's slot, and on a same-day launch nothing pauses the ease in between (`StarLayer.tsx:118–124`). With `rendering.awaken_duration_s` 1.1 the envelope is already at 0.57 of the star's size 0.6 s in and at full size from 1.1 s, so a star whose coordinate arrives then appears part-grown or pops whole. How long the coordinate takes in production was not measured. ← the birth of a star is the moment the product is built around; it should always be seen from its first frame →T448

## notes
- Allowed change: the birth reducer skips entries whose slot has no coordinate yet, the layer tells it how many slots are drawable, and the adjacent unit test. No SSOT or values.yaml change: the ease, its duration, its stagger and its step clamp stay as they are.
- A waiting entry holds its progress and writes nothing, so a star whose coordinate never arrives costs no recompose. Hydrated memories, reduced motion and `arrivalPaused` behave as before (VIS-3, VIS-30).
- Evidence is deterministic only: no render was taken. Owner check: write a second diary entry on the same universe day and watch its star: it grows from nothing; then repeat on a slow connection.
- Risk: low. The change only delays when an ease starts. Rollback is passing "all slots drawable".
