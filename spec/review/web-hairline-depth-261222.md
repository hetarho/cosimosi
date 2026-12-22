---
gusta-kind: review
---
# REVIEW web-hairline-depth-261222
> st:converted@261222 | scope:packages/3d-renderer | at:6bd21858 | base:ARCH@10

## summary
Let the latent web's hairlines lose light with depth by the dust's own law, so far strands sink under the grains instead of outshining them.

## findings
- F1 [o] P3 `packages/3d-renderer/src/layers/WebHairline.tsx:96–109`: a hairline holds a 0.65-pixel half-width at any distance and its colour has no distance term, so its light per pixel is constant in depth, while a dust grain drawn at its pixel floor gives back the area it borrowed (`packages/3d-renderer/src/layers/WebDust.tsx:147–153`, `(size / drawn)²`). Computed for a viewport 1000 physical pixels tall at 55°: the smallest grain (0.1) reaches its floor 64 units out and its centre light falls to the unlit hairline's centre light (0.55 × base) near 160 units; beyond that the line outshines the dust it must stay under (VIS-31: hairlines "stay fainter than the dust"), by about 2.5 times at 253 units and 20 times at 720, the farthest a strand can be from the camera (zoom-out limit 420 plus web reach 300). ← a far web drawn as bright as a near one reads as a flat wire mesh; strands that thin their light by the dust's law give the web depth and keep the line-to-dust balance that was tuned up close →T447

## notes
- Allowed change: one distance factor on the hairline colour in the web's own shader, its CPU mirror and the adjacent test. No SSOT or values.yaml change: VIS-31 already states the rule this restores at depth.
- The factor is the square of the borrowed half-width share, which is the dust's law in one dimension less, with one constant for the half-width up to which a strand keeps its full light. The constant puts the knee 100 world units out on a viewport 1000 physical pixels tall and it scales with pixel density as the dust's floor does: about 253 units on a screen 2532 pixels tall. Beyond the knee the line-to-dust ratio is the same at every distance and on every screen (about 0.4 of the smallest grain's centre light).
- Expected look, not rendered: on a dense screen the arrival view is unchanged; on a 1000-pixel viewport strands farther than 100 units thin to 44% at 150, 25% at 200 and 6% at 420.
- Preserve VIS-7, VIS-30 (draw order, no depth, no picks), VIS-31, VIS-54 (the factor is at most 1, so the bound under the bloom threshold holds) and VIS-28 (same source on native).
- Evidence is deterministic only: no render was taken. Owner check: `/design` → Universe and the product universe in a desktop window, at the arrival view, at the zoom-out limit and flying through the lens: near strands stay crisp and far strands melt into the dust.
- Risk: medium. On a low-density desktop viewport the far half of the web at the arrival framing becomes dimmer than the look seen so far. The constant is the one dial; rollback is removing one multiplication.
