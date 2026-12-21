---
gusta-kind: review
---
# REVIEW lowsky-gradient-261216
> st:converted@261216 | scope:packages/3d-renderer | at:b6e2340b | base:ARCH@9

## summary
The live public sky restored by T383 exposes a high per-pixel cost at full device resolution. Determine whether repeated integer work can be removed without changing the picture.

## findings
- F1 [o] P2 `assets/sky/grainient-sky.ts:35,55`, `shader-art/volume.ts:9–12,31–41` and `assets/sky/sky-noise.ts:51–54,70–96` evaluate the same gradient lattice for a warp and five depth samples. The 26 Perlin evaluations need eight corner gradients each. A 3840×2160 offscreen profile with hover gave 10.29 ms summed GPU time, including 9.77 ms in the scene pass. The diagnostic control omitting the sky took 0.52 ms. →T384

## notes
- Allow a bounded, exact cache for the default sky gradient indices, its TSL plumbing, ownership and tests. Aim to remove repeated hashing within the scene pass. Leave the other recipes and product behavior alone. About 113 minutes remained at selection. Reserve at least 30 for independent review, checks and integration. Estimate 6 minutes for the paired runs.
- Use b6e2340be175c12ded2e606ca9dcb3a1f532f8ee and the same production R3F scene in separate Node v24.22.1 processes on one RTX 2080 Ti (D3D12 32.0.16.1088, Dawn webgpu 0.6.2, Three r185). Drive the node frame and Fiber at fixed 60 Hz with the authored eight-stop public ramp, seed 190019, 1,800 latent stars, PostFX, eight synthetic login surfaces and 3,651 idle or 3,818 hover slots. The logical viewport is 1920×1080. Compare idle DPR 1 and label hover DPR 2. No browser, layout, presentation or actual user FPS. SHA-256 prefixes for the external fixture, GPU driver script and bundler script are 06b203c4233fd8de, ecd0783907527ee2 and 91156618168f1a31. Base bundle 4747b941f2858e93.
- Alternate order over seven paired cold starts per case. Separate first frame and mount, then after 24 warmup frames time 60 frames in five batches with GPU queue fences. Record summed render-pass timestamps per frame, elapsed per frame through queue completion, median, p95 and paired spread. Exclude readback. Require ≥10% lower median summed GPU time at both sizes, greater than the median absolute deviation of the paired savings, with at least six of seven wins each. Require faster median elapsed at DPR 2, no >10% median cold or DPR 1 elapsed regression and no >10% p95 GPU regression. Stop on errors, a quality loss or an inconclusive result.
- Compare hashes of the full RGBA16F scene and BGRA8 output every 12 measured frames. Require matching output or quantify any compiler rounding across all mismatches. Allow only mathematically equivalent evaluation with final maximum one byte per channel, less than 0.1% changed pixels, scene maximum absolute deviation 0.002 and no non-finite channel. Check a one-stop frozen and a turned 13-stop moving scene at 1280×720 as well. Keep motion, all 26 noise calls, exposure, full resolution, order, transparency, post chain, stars and dust intact.
