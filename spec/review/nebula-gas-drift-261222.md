---
gusta-kind: review
---
# REVIEW nebula-gas-drift-261222
> st:converted@261222 | scope:packages/3d-renderer packages/universe-render apps/web | at:6bd21858 | base:ARCH@10

## summary
Give the nebula the one finish dimension it lacks: its gas stands frozen while every other ambient layer moves at rest.

## findings
- F1 [o] P3 `packages/3d-renderer/src/layers/ColorField.tsx:149–162`: the kernel's gas envelope is sampled at a fixed world position with no clock input, and neither `ColorField` nor `NebulaField` takes `reducedMotion`. The envelope modulates the outer kernel between 0.13 and 1, so its folds are visible and never change. The web dust breathes per grain (`WebDust.tsx:155–160`), the backdrop twinkles, the stars turn, and the galaxy sky moves at rest (VIS-55); VIS-53 names motion among the terms each artwork is finished on. ← a still gas reads as a painted disc behind moving bodies →T442

## notes
- Allowed change: one host-advanced clock uniform in the kernel material, slow winds on the gas sampling domain, a `reducedMotion` prop on `ColorField` and `NebulaField`, its passing from the universe and demo scenes, and the adjacent unit tests. Stay inside VIS-53: the nebula's own shader only, no new pass, target, draw kind or per-frame allocation, no values.yaml change.
- Preserve VIS-35 and VIS-25: the radial peak stays on the memory, the envelope stays at most one so `nebulaKernelAlpha` remains the exact centre value and the upper bound under the bloom threshold, and the kernels stay additive at renderOrder −2. Colour stays the tint attribute alone (INV-3): the clock reaches the opacity node only. The instance frame gate (VIS-30) keeps skipping matrix uploads at rest; the clock advances regardless.
- Hypothesis: the billows and the finer folds drifting on two different slow winds make the gas evolve instead of scrolling rigidly. `volumeLayers` already accepts per-term samplers, so `shader-art/volume.ts` stays untouched. Speed is a code constant; a fold should take at least 30 s to pass its own width.
- Reduced motion pins the clock to `REDUCED_MOTION_FROZEN_TIME`, like `WebDust`, `StarField` and `SkySphere`.
- Evidence is non-browser by VIS-53: the pure drift function, the node graph and the host clock are pinned in unit tests; no render was taken. Owner check: `/design` → Universe → nebula panel and the universe page at rest for about 30 s (the gas folds move slowly, centres and colours stay); reduced motion on (the gas holds still).
- Risk: low. Speed is taste: too fast boils, too slow is invisible. Rollback is a zero wind.
