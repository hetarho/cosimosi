---
gusta-kind: review
---
# REVIEW lowsky-rim-261216
> st:converted@261216 | scope:packages/3d-renderer | at:b6e2340b | base:ARCH@9

## summary
Reduce the CPU cost of drawing live controls on the login and diary screens.

## findings
- F1 [o] P2 `layers/dust-chrome.ts:1631–1708` samples the same rim every frame even while its geometry and point distribution are unchanged. A 360-frame login capture attributed 48 of 2,735 CPU profile samples directly to sampleRim and 234 more to composePoints. The simulation alone cost about 0.41 ms at rest, 0.46 ms on hover and 0.76 ms for a full writing scene. →T385

## notes
- Allow only reuse of stable geometry and invariant calculations inside the simulation and adjacent tests. Keep all per-frame motion and pointer work. Estimate 2 minutes for timing. Reserve 30 minutes for verification and landing. About 82 minutes remain at selection.
- On b6e2340be175c12ded2e606ca9dcb3a1f532f8ee pin Linux Node 26.12.1 to CPU 4 on an i7-10700. Use the unbundled production simulation, default capacity and seed 7, 1280×800 and 16 ms ticks. Exercise eight login controls at rest (3,651), label hover with moving pointer (3,818), the T364 writing scene with cue and toast (6,144), a resizing and moving login, and the six-button HUD (702). No DOM, renderer, GPU or assertion about real FPS. SHA-256 prefixes for the external simulation script, fixture data and comparison runner are ec593c675cb30db4, 0838d1239b119647 and dfab7c734e82a6c6.
- Alternate order over nine paired processes. Time step only, 250 warmup then 700 sampled frames per case. Report median process p50 and p95, spread and memory. Require ≥10% lower p50 for idle login, hover and writing separately, at least seven wins of nine each and savings exceeding the median absolute deviation of the paired savings. Stop on errors, an inconclusive result or >10% p50 or p95 regression in any case. Do not add over 256 KiB of retained typed arrays at default capacity.
- Verify output separately by SHA-256 for every frame over 1,253 ticks for each of seeds 7 and 190019 and seed 321881 with points only. Hash the full point, falloff, glint, tint and body arrays, counts, tint version and all surface readouts and allotments. Require byte identity including arrivals, changes to size, position, radii, label, pointer and control states, hand-offs, cues, mixed motion settings, 250 ms gaps, removal and reuse. Do not reduce animation, precision or simulation frequency.
