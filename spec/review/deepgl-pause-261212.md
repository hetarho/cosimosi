---
gusta-kind: review
---
# REVIEW deepgl-pause-261212
> st:converted@261212 | scope:packages/3d-renderer | at:35e2c8af | base:ARCH@8

## summary
Reproduce the paused-root timing defect independently of the design preview trial before accepting that optimization.

## findings
- F1 [o] P2 `canvas/UniverseCanvas.tsx:134–137,178–183` and R3F `events-156d8d12.esm.js:15818–15825,16152–16168,16191–16199`: bug: A queued invalidation survives the switch to never. The automatic loop hands a browser timestamp in milliseconds to manual time in seconds. In the isolated design trial the three newly parked canvases recorded extra frame deltas from 4596.9 to 24462.8 seconds. →T327

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 35e2c8afe13bd3ddba3c203db3bdc7a8ca154a6f. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/cosmic, 50 minutes. Ensure web pause drops queued automatic work before it can advance a hidden scene.
