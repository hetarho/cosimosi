# REVIEW deepgl-cost-261212
> st:open@261212 | scope:packages/3d-renderer | at:2344ea8f | base:ARCH@8

## summary
A preliminary WebGL2 and WebGPU performance investigation of the additive local gas field. The projected contribution can be zero even when the full sphere is evaluated. Exact output and identical sampling remain required.

## findings
- F1 [?] P3 `packages/3d-renderer/src/layers/ColorField.tsx:95–122`, `shader-art/volume.ts:7–19,31–42,55–56`: The outer fade is zero at facing ≤ 0.32 but the shader still constructs five samples with five noise evaluations each. A continuous disk has a zero-contribution rim covering 10.24% of its area, actual mesh coverage and timing are unknown.

## notes
- Direct gusta-self-improve delegation for visual quality, graphics performance and related bugs until 23:00 KST. The coordinator checked the proposal against 2344ea8f84edaa0060b5c12263f56e8bf79eb921. Approve measurement only, no repository source edits. Use temporary artifacts under `/tmp/deepgl-field-cost`. Preserve VIS-21/24/30, exact pixel output including alpha on WebGL2 and WebGPU, no changes to precision, settings, drawing order or quality.
- Limit the probe to 15 minutes per command and 30 minutes total. Use a live browser and a frozen view with near, typical and small contributors, 1x and 2x DPR, with and without overlap. Record actual GPU work with readback for completion, identical inputs, hashes, runtime, raw shader evidence, repeatable fixture and script. Isolate warm timing after at least five warmup frames with seven or more interleaved pairs per selected workload, and include paired medians and spread. Stop if any output changes, shader work is not skipped or the gain fails to exceed run-to-run spread. No new implementation until separately approved with named paths and checks.
