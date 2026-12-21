---
gusta-kind: review
---
# REVIEW deepgl-falloff-261212
> st:converted@261212 | scope:packages/3d-renderer | at:2ec18443 | base:ARCH@8

## summary
Check filament ends at real launch sizes. Also track the first-frame cost on the diagnostics page. The cold-entry scout by /root/throughput on ea855600 found 1541 ms of 1970 ms spent waiting on bloom shader links in one run, with no new links on revisit. See /tmp/deepgl-cold/attribution.json. Keep the shared rendering policy and the offscreen savings.

## findings
- F1 [o] P3 `layers/FatLineLayer.tsx:217–239` and `packages/universe/src/filament-channels.ts:24–35`: The maximum half-width 0.35 exceeds a cell radius of 0.26. A flat cut of about 8 pixels on each side of the cell is visible from distance 8 on the 1080×720, DPR 1 near-view fixture. →T332
- F2 [?] P3 `/design WebGL2 cold entry`: Synchronous shader links can stall first exposure of two previews for up to 1.97 s on the observed machine. Defer broader prewarming or changing the shared post pipeline.

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 2ec18443fc65cf3f9bd47492b0d72b358ece049a. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/starlight, 50 minutes. Ease only the exposed glow at the ends of a wide filament, without detaching it from a cell.
