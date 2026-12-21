---
gusta-kind: review
---
# REVIEW deepgl-flare-261212
> st:converted@261212 | scope:packages/3d-renderer | at:6069e59d | base:ARCH@8

## summary
Correct the flare queue before completing the independent background occlusion fix. The web host pause changes since the T322 parent do not modify the flare source or the queue.

## findings
- F1 [o] P2 `assets/bodies/awaken-flare.ts:18–23` and Three `common/RenderList.js:312–323`: bug: The flare uses additive blending but stays in the opaque queue ahead of the sky. In the T322 trial this removed a nearer flare on both backends, changing RGB 254/247/236 to 91/109/166. A farther flare correctly stayed occluded. →T330

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 6069e59d508e0e6c69beb675ff7271610eb49ffc. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/starlight, 35 minutes. Keep the white-gold flare above the background and preserve depth against solid bodies.
