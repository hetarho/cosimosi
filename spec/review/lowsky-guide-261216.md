---
gusta-kind: review
---
# REVIEW lowsky-guide-261216
> st:converted@261216 | scope:apps/web/src/widgets/empty-sky packages/3d-renderer | at:b6e2340b | base:ARCH@9

## summary
Avoid a long pause when a visitor moves between steps in the illustrated guide.

## findings
- F1 [o] P2 `layers/SkySphere.tsx:245–267`, `assets/sky/sky-emotion.ts:118–151` and `apps/web/src/pages/landing/model/experience.ts:324` change the shader program as shares and counts change. A native WebGPU diagnostic took 1.1–1.6 seconds to draw several transitions, even at six stops throughout. In a control without the sky the slowest transition took 112 ms. Identical replays generated 21 new pipelines and 42 shader modules after initial draw. →T386

## notes
- Allow an explicit opt-in for changing Grainient palettes on the staged public sky. Move bounded palette data into uniforms updated on commit, keeping overflow and ordinary hosts on the original path. No other effects, copy or controls change. Target removal of sky recompiles during transitions. About 58 minutes remain at selection. Budget four minutes for measurement and at least 26 minutes for gates and integration.
- Compare b6e2340be175c12ded2e606ca9dcb3a1f532f8ee to the candidate on RTX 2080 Ti with D3D12 32.0.16.1088, Node v24.22.1, webgpu 0.6.2 and Three r185. Render the real Korean experience facts, drawing, layers, sky, stars and PostFX offscreen at 1280×720, DPR 1, deterministic 60 Hz and seed 190019. Drive each of the three days from choose to born, linked at scene zero, recalled, then back through linked and born to choose. No browser, DOM, overlay, layout or presentation. SHA-256 prefixes for the temporary scene, harness, packer, paired driver and base bundle are bf0d6ef71ae355a8, 138eb773cd71525b, c18a20f7da120131, e1c939bf43d91302 and 2cc4606e1e016d89. The base ignores the opt-in prop.
- Five pairs of fresh processes in alternating order. Time each transition from submitting the next view until the first draw completes on the GPU. Record initial draw separately. Advance 23 more frames at each stage. Readbacks are outside timed sections. Require ≥50% faster median sum for the 18 transitions, exceeding median absolute deviation of paired savings, ≥4/5 wins, ≥50% lower pooled p95 first-frame time across transitions, and fewer pipeline creations. Stop if median initial or settled frame cost worsens >15%, if inconclusive or on errors.
- Compare first and last frame of every stage (38 pairs per run) in RGBA16F and final BGRA8, plus visible counts and authored stops. Require identical results or quantify only compiler rounding for mathematically equivalent operations with ≤1 final byte per channel, <0.1% changed pixels, maximum absolute scene deviation 0.002 and no non-finite output. The coordinator will confirm the outcome again on the selected tree during integration. Preserve timing, facing, the real ramp, all shares and every light contribution.
