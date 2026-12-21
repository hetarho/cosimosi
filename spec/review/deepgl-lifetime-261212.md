---
gusta-kind: review
---
# REVIEW deepgl-lifetime-261212
> st:converted@261212 | scope:packages/3d-renderer | at:56000fa5 | base:ARCH@8

## summary
The public route probe found disposed renderer wrappers retained by Three’s output pass. Isolate a teardown-only fix for the owned output. Device release succeeded, so this is not evidence that the contexts remained live.

## findings
- F1 [o] P2 `canvas/UniverseCanvas.tsx:242–249`, Three 0.185.1 `renderers/common/Renderer.js:1438–1470,1817–1848,2533–2554`, `QuadMesh.js:37,60` and `RenderObject.js:337–347,958–961`: bug: Disposing a renderer frees its device, but the intermediate target does not emit the colour texture disposal event that would release the output material. Its RenderObject remains reachable through the shared QuadGeometry disposal listener. At 56000fa5 three public sky teardowns accumulate 1, 2, 3 such listeners on both APIs, even with zero scene roots. Ten route cycles leave 34 of 64 JS renderers on WebGL2 and 42 on WebGPU. See /tmp/deepgl-routes/owner-{gl,gpu}/log.json and retain-{gl,gpu}/reduced.json. →T337

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 56000fa5aa704eca19b0a07d78a3726cd655cbe4. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/throughput and /root/starlight, 60 minutes. Remove the output material retention path when an initialized web canvas closes, while keeping renderer ownership and live rendering unchanged.
