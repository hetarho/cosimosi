---
gusta-kind: review
---
# REVIEW deepgl-dust-261212
> st:converted@261212 | scope:packages/3d-renderer apps/web/public/landing-hero.png | at:fab87daf | base:ARCH@8

## summary
The real demo comparison revealed a faceted grey point in front of the sky on both versions. Isolate the layer first and keep the public fallback aligned with the running empty sky.

## findings
- F1 [o] P2 `layers/LatentField.tsx:115–119,127–135,153–155`, `assets/bodies/view-facing.ts:1–7` and `/tmp/deepgl-composed/detail/after-near.png`: bug: Each diffuse mote is shaded against the screen z axis even away from the centre of a perspective camera. At (955,175) in the desktop close-up the grey foreground point has a hard hexagonal outline that persists under a change to Milky Way and Diffraction. Check the isolation and address the actual silhouette rather than increasing tessellation. →T339

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on fab87daf822b9b58e29e04858501c81c5688d895. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/cosmic, 60 minutes. Keep grey latent points soft and centred where their polygonal edges become visible in a close or off-axis view.
