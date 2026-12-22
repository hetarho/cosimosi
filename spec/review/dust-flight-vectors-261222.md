---
gusta-kind: review
---
# REVIEW dust-flight-vectors-261222
> st:converted@261222 | scope:packages/3d-renderer | at:4fad8ea0 | base:ARCH@10

## summary
Reduce the CPU cost of the existing dust transition on fixed panels and controls.

## findings
- F1 [o] P3 `packages/3d-renderer/src/layers/dust-chrome.ts:1868–1878` recomputes atan2, sin and cos per flying point and per frame, even when the sampled rim normal and the slot's fixed far turn still agree. The previous rim cache already tells the simulation when the geometry is valid. The scout's isolated 6,144-point trig probe measured 0.199 ms per pass and a Float64 read probe took 0.006 ms. These were separate primitives. Actual savings in a complete dust step remain subject to measurement. →T439

## notes
- Allow only the existing dust simulation and adjacent unit tests. Keep the fixed pool, exact direction, retake and hand-off behavior, gather/scatter timing and all visual output. Reuse the existing rim invalidation basis and keep directions in double precision. Populate lazily during eligible flights and reuse at most 96 KiB for a pool of 6,144 points. Keep per-frame allocations and render/upload behavior as before.
- Measure whole `DustChromeSim.step` in isolation from hashing, spies and other workloads. Use the existing worst-screen fixture, 1,280×800 viewport, default capacity, seed 7 and 16 ms ticks. Time the first 600 ms of entry after a 4-second settled 6-control HUD, the first 480 ms of dismissal after 1,600 ms on the full screen, and settled full-screen and HUD controls. Keep the HUD present when closing the panel. Use the same deterministic pointer path across the scene in both revisions. Exercise at least 10 cycles per sample and 7 paired processes in alternating order with at least 3 warm-up cycles. Record base and candidate versions, runtime, CPU, fixture and harness digests, median, p95, paired wins and paired MAD. Verify that the stress fixture actually reaches a flying population, separately from timing.
- Require at least 0.05 ms and 10% lower median cost for worst-screen entry, more than paired noise (MAD), with at least five wins of seven. Dismissal and settled controls may not regress by more than the greater of 0.02 ms or 10% in median or p95. Added retained memory may not exceed 96 KiB per default pool. Stop on divergence or an inconclusive measurement. Results concern simulation step, not display frame rate or GPU time.
- In separate runs, compare every emitted point (including glint and tint), falloff and body buffer and count/readout over open, close, reopening and reuse; use seeds 7 and 190019. Also compare rect changes and resizes, a cue, pointer and no-pointer runs, reduced motion, hand-offs and a points-only host. Preserve the existing steady-state budget test and record the fast and full gates.
