---
gusta-kind: review
---
# REVIEW deepgl-motion-261212
> st:converted@261212 | scope:packages/3d-renderer packages/universe-render | at:7f7197a3 | base:ARCH@8

## summary
Check camera and canvas transitions, the life cycle of latent dust and awakening flares, and the optical profiles of resolved filaments and diffraction stars.

## findings
- F1 [o] P2 `layers/LatentField.tsx:208–218,232–250`: bug: A null buffer leaves a previously populated field visible. A zero count with an empty buffer publishes a visible zero-instance mesh. →T315
- F2 [o] P2 `layers/NavigationRig.tsx:270–283,303,324–332` and `layers/navigation-latch.ts:34–65`: bug: A second focus can start after synchronous ARRIVED but before the next idle frame. An unchanged mode and target leave the latch sent, disabling both arrival and timeout at rest. →T316
- F3 [o] P2 `canvas/UniverseCanvas.tsx:134–151,178–201` and R3F `events-156d8d12.esm.js:15724–15738,15918`: bug: The renderer factory owns the only reads of the backend and clear settings. R3F skips that function for an existing device, so changing the live props can leave the old backend or pixels in place. →T317
- F4 [o] P2 `packages/universe-render/src/AwakenNeuron.tsx:78–119,132–150`: bug: Releasing a slot updates mutable arrays but never schedules the next pending batch. With unchanged inputs a burst of 33 births can leave the last one unclaimed indefinitely. →T318
- F5 [o] P3 `packages/universe-render/src/AwakenNeuron.tsx:68–75,158–166` and `layers/instance-compose.ts:88–100`: An idle pool still supplies a full buffer and positive instance count. Zero-scale instances cost a potential draw and 32 sphere submissions per idle frame. →T319
- F6 [o] P3 `assets/backdrop/backdrop-motes.ts:54–70,130–132,265–270` and `layers/StarField.tsx:103–117`: The diffraction ornament is three crossed flat quads with a uniform response along each arm. It reads as intersecting bars when enlarged. →T320
- F7 [o] P3 `assets/bodies/filament-body.ts:53–58,77–90`: The same polynomial shapes the entire width of a strand and one sinusoid modulates it. There is little optical distinction between the axis of a resolved filament and its surrounding halo. →T321

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on 7f7197a392d4a10340c0c20e9998716fa91ffb6c. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/throughput, 30 minutes. Publish a latent field only with valid live point data, including during reconstruction.
- F2 from /root/throughput, 40 minutes. Recognize a completed glide even if the same destination is requested before the next frame.
- F3 from /root/throughput, 60 minutes. Keep a single live web device across clear changes and give backend selection its own clean lifetime.
- F4 from /root/starlight, 55 minutes. Hand off each distinct eligible birth exactly once across successive passes through the fixed pool.
- F5 from /root/starlight, 40 minutes. Stop submitting empty flare geometry while preserving the active pool and its order.
- F6 from /root/cosmic, 50 minutes. Make Diffraction read as a distant light source with a concentrated centre and slender fading rays.
- F7 from /root/starlight, 55 minutes. Separate a crisp inner fibre from a diffuse corona where the strand is resolved, with stable subpixel motion.
