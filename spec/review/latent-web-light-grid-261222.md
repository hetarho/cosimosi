---
gusta-kind: review
---
# REVIEW latent-web-light-grid-261222
> st:converted@261222 | scope:packages/3d-renderer | at:4fad8ea0 | base:ARCH@10

## summary
Reduce the periodic CPU cost of lighting the latent web while the universe is in motion.

## findings
- F1 [o] P2 `packages/3d-renderer/src/layers/web-light.ts:119–161` queries the spatial map for each cell touched by each light. The dust and hairline layers shade in the same frame and moving inputs can repeat that work every 250 ms. A scout's single exploratory run on Node 26.12.1 used web geometry and 192 synthetic lights. Its combined dust and hairline averages were 3.391 ms for the current traversal and 1.627 ms for a temporary indexed traversal, with zero differing floats. This was one exploratory run with synthetic lights. →T438

## notes
- Freeze code base 4fad8ea0301d6a9863f68781e47eeeb2c2ec328d. Allow only the light grid implementation and its adjacent unit test. Adopt this experiment for the isolated candidate with over three hours and 45 minutes left. Allow up to 100 minutes for implementation, measurement and independent review.
- Prefer a bounded contiguous index that visits the relevant z interval as a range. Reuse the exact light order and accumulation, numeric precision, geometry and shadow mask. Keep the existing spatial-map behavior for unsupported indices and overly large bounds. Use at most 131,072 dense cells per grid and fall back without trying the dense allocation. Keep any test-only oracle in the existing test file or an external measurement harness. The code diff must show no change to upload content, timing, material, quantity of points or lights, package interface, or project settings.
- Measure both passes using the same production-generated web and mobile geometry at the base, with identical Node runtime, fixtures and harness on both revisions. Use one seeded 192-light stress layout (seed 7, x/y in ±80, z in ±16, radius 10–24) and one 24-light layout from the same seed as a lower-cost control. Use at least five paired process runs in alternating order, at least 30 warm-up iterations and 60 measured iterations per case. Time shading separately from grid setup, report median, spread, paired wins and grid setup cost. Record the CPU, sample counts, SHAs and actual fixture and harness fingerprints. Snapshot outputs and compare raw Float32 bytes, including all four ribbon corners.
- Require at least 20% lower median combined shade cost for the web stress case with savings greater than the median absolute deviation of paired gains. The measured mobile and 24-light cases may not regress by more than 10% in median combined shading cost. Report grid construction timing and retained index bytes. Stop on output divergence, unsupported inputs lacking the expected fallback, or an inconclusive measurement. Real device frame rate and GPU cost remain outside this measurement.
- Run the affected unit checks and ARCH-47 gates. Independent review checks the candidate tree, output equality evidence, supported-input boundaries, fallback and gate results before candidate storage.
