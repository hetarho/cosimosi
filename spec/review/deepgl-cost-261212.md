---
gusta-kind: review
---
# REVIEW deepgl-cost-261212
> st:converted@261212 | scope:packages/3d-renderer | at:2344ea8f | base:ARCH@8

## summary
A preliminary WebGL2 and WebGPU performance investigation of the additive local gas field. The projected contribution can be zero even when the full sphere is evaluated. Exact output and identical sampling remain required.

## findings
- F1 [x] P3 `packages/3d-renderer/src/layers/ColorField.tsx:95–122`, `shader-art/volume.ts:7–19,31–42,55–56`: The outer fade is zero at facing ≤ 0.32 but the shader still constructs five samples with five noise evaluations each. A continuous disk has a zero-contribution rim covering 10.24% of its area, actual mesh coverage and timing were unknown. ← Only 1 of 12 WebGL2 cases exceeded the observed timing spread.

## notes
- Direct gusta-self-improve delegation for visual quality, graphics performance and related bugs until 23:00 KST. The coordinator checked the proposal against 2344ea8f84edaa0060b5c12263f56e8bf79eb921. Approve measurement only, no repository source edits. Use temporary artifacts under `/tmp/deepgl-field-cost`. Preserve VIS-21/24/30, exact pixel output including alpha on WebGL2 and WebGPU, no changes to precision, settings, drawing order or quality.
- Limit the probe to 15 minutes per command and 30 minutes total. Use a live browser and a frozen view with near, typical and small contributors, 1x and 2x DPR, with and without overlap. Record actual GPU work with readback for completion, identical inputs, hashes, runtime, raw shader evidence, repeatable fixture and script. Isolate warm timing after at least five warmup frames with seven or more interleaved pairs per selected workload, and include paired medians and spread. Stop if any output changes, shader work is not skipped or the gain fails to exceed run-to-run spread. No new implementation until separately approved with named paths and checks.
- /root/throughput tested Chrome 159 on Apple M1 Max. All 72 RGBA16F pairs matched including alpha. Both shaders skipped 10 two-octave and 5 single noise calls on zero contributions. Each timing run used 10 warmups and 12 alternating pairs of 32 renders with completion readback, then repeated in reverse order. WebGL2 median of workload medians was 0 µs saved. At DPR 2, near overlap saved 53.1 µs, typical overlap lost 3.1 µs, small overlap lost 14.1 µs. Eight of twelve WebGPU cases exceeded timing spread. Preserve the common shader, gain is inconsistent. See /tmp/deepgl-field-cost/report.json and fixture.jsx.
