---
gusta-kind: review
---
# REVIEW deepgl-phase-261212
> st:converted@261212 | scope:packages/3d-renderer packages/universe-render | at:56000fa5 | base:ARCH@8

## summary
Verify continuity of the default Facet body when the light changes. The body should slow with memory age, and a temporary spotlight should brighten the colour without changing the body's own motion. Measure the symptom independently of camera travel.

## findings
- F1 [?] P2 `packages/3d-renderer/src/shader-art/motion.ts:57–66`, `assets/bodies/star-shapes.ts:114–124,239–245,266–271`: The cumulative clock is multiplied by the current life-dependent speed. During the first demo month sweep a CALM star with seed 10009 can move from 0.569 to 0.441 brightness. Analytically the y term would move backwards by about 26.5° after 60 seconds, compared with forward movement at constant brightness. Observe real transforms.
- F2 [?] P2 `packages/universe-render/src/StarLayer.tsx:60–78` and the Facet stage above: The brightness lift supplied for colour also enters starLife. Below full life the temporary light may change the held star's motion against VIS-50.

## notes
- Direct gusta-self-improve delegation for WebGL immersion, optimization and related defects until 23:00 KST. /root/cosmic observed source and dates in /tmp/deepgl-T334/head/demo-WebGL2-no-preference-1/. The coordinator checked the cited implementation at 56000fa5aa704eca19b0a07d78a3726cd655cbe4. Approve measurement only, no code, spec or runtime policy changes.
- F1 and F2 share one 35 minute probe, 15 minutes per command. Use /tmp/deepgl-phase for fixed snapshots on WebGL2 and WebGPU, scripts, environment, hashes, timestamps and per-frame measurements. In the local demo use at least one actual month advance. Compare 0, 60 and 180 seconds of elapsed animation before the same transition. Check the seed, real brightness, geometry and lighting relative to a non-accelerating control under the same camera. Record wall time versus simulated input explicitly. One render per animation frame for post comparisons. F2 uses an isolated star and a real spotlight in a local fixture with matched camera and time, including dim, fully bright and reduced motion. Never access a real account.
- Preserve VIS-2/5/21/30–33/50, TIME-20, one body draw, palette, actual brightness and seed, motion policy, picking, channel count and clean frame cost. Assess whether a limited local repair is possible without changing a public contract, overloading colour, per-frame uploads or visible resets. Do not infer a change from a scalar alone. Any solution requiring a new channel or broader ownership change stays for human review.
- F1 and F2 confirmed on both APIs. In the real demo after 60 seconds, all 24 date changes reversed the Facet y term, by a net 27.42° on WebGL2 and 27.11° on WebGPU. A fixed camera at 180 seconds changed the y term by −93.77° compared with +9.13° at constant brightness. In the 44% spotlight case 1,096 and 1,705 silhouette pixels changed at the two edges of the hold. See /tmp/deepgl-phase/README.md, live.log and f1-analysis.log and f2-analysis.log.
- Defer both for the package interface decision. A single illuminated scalar cannot distinguish 15% with fourfold light from unlit 60%, or recover past rates. The narrow option is an opt-in scene factory exposed from both platform entries, carrying drawn and unlifted brightness with a per-identity continuity offset, in place of the one scalar for Facet in StarLayer. It would add 8 bytes per allocated instance and require a clock bridge synchronized with shader time. Preserve the existing scalar callers, real seed and ID across reordering, other shapes, reduced motion and clean frames. Do not encode history in tint, geometry or a seed.
