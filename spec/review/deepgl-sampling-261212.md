---
gusta-kind: review
---
# REVIEW deepgl-sampling-261212
> st:converted@261212 | scope:packages/3d-renderer | at:2770ce3e | base:ARCH@8

## summary
A one-pixel pan exposes temporal aliasing in distant connections. The endpoint and fibre controls remain separate. Repeat this check after T332 and protect T313 transfer limits.

## findings
- F1 [o] P2 `layers/FatLineLayer.tsx:212–236`, `assets/bodies/filament-body.ts:75–100` and `/tmp/deepgl-T332/offset-evidence.json:182–201,398–417`: bug: With the real weakest filament at distance 90 and FOV 55, a 0.307 px projected half-width misses every pixel centre at 8 of 17 positions during a 1 px pan. Both WebGL2 and WebGPU lose the entire connection, with peak RGB differences from the empty control ranging from 0 to 60. The existing fragment smoothness cannot recover a missing fragment. →T334

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 2770ce3eef00b32ea659c5a9275231b71e466fac. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/starlight, 60 minutes. Antialias only unresolved parts of the built-in filament body. Integrate the original light over the pixel to stabilize the drawn signal without promoting a weak synapse to a stronger one.
