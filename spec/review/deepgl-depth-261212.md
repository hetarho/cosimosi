---
gusta-kind: review
---
# REVIEW deepgl-depth-261212
> st:converted@261212 | scope:packages/3d-renderer | at:92de395a | base:ARCH@8

## summary
Follow up the real WebGL2 layer trace and two repeated computations in the default background. The WebGL2 probe used the same renderer tree as this revision.

## findings
- F1 [o] P2 `layers/ColorField.tsx:90–93,228`, `layers/LatentField.tsx:129–134,278` and Three `common/Renderer.js:1749–1755`: bug: Three draws opaque stars before the transparent background queue despite the negative orders. In a real WebGL2 draw on 7f7197a3 the blue cell centre went from RGB 91/109/166 to 179/122/178 under gas and dust behind it, then back on removal. The blend precedes bloom. →T322
- F2 [o] P3 `assets/backdrop/backdrop-motes.ts:77–89`, `backdrop-catalogue.test.ts:89–98` and `layers/StarField.tsx:90–117`: The non-indexed unlit default mote repeats 12 positions across 60 vertices. With 2600 instances the default draw carries 156000 position references but only 31200 distinct instance and position pairs. →T323
- F3 [o] P3 `assets/sky/sky-emotion.ts:128–165`: With one stop the influence is divided by itself and the only colour is multiplied by this ratio. Calculating angular falloff for a constant share can leave unnecessary transcendental work in a full-screen shader. →T324

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 92de395a23371b1005b8c863f5e74fb05c0fcba1. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/throughput, 60 minutes. Keep the opaque stellar surface intact against emissive backgrounds while preserving real depth and translucent foreground effects.
- F2 from /root/cosmic, 50 minutes. Reuse the existing grain’s exact positions inside the render layer without changing its authored geometry or the catalogue.
- F3 from /root/cosmic, 45 minutes. Build the single-emotion field from unit share and the existing sole colour while preserving geometric queries.
- F3 experiment at 18929f4f, attempt 61050935. The shortcut removed nine self-ratios but 11 of 108 WebGPU pairs changed by one channel step across 104 pixels. WebGL2 matched all 108. The original share can round to either side of one on WebGPU. Reject the shortcut, retain the original denominator and finish only the sampling coverage and evidence on the released todo. See `/tmp/deepgl-T324/final-compare.json`, `ratio.json` and `rejected.patch`.
