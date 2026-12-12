# REVIEW deepgl-ramp-261212
> st:open@261212 | scope:packages/3d-renderer | at:1ad8a5a6 | base:ARCH@8

## summary
A narrow emotion must retain its own colour under VIS-38. Check whether the finite palette texture silently removes a small territory's hue from the live sky.

## findings
- F1 [?] P2 `assets/sky/emotion-gradient.ts:23,85–108,127–137`, `sky-emotion.ts:131–133,172–178`, `lightfall-sky.ts:27–31`, `packages/universe/src/universe-emotion-slices.ts:15–24`, `packages/emotion/src/slices.ts:24–31`: For normalized shares of 0.998, 0.001, 0.001 the final two centres lie beyond the last texel centre. Both sample the clamped edge even if their colours differ. The actual product projection drops zero weights but retains small positive values. The current 97/3 example uses red twice.

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. /root/throughput reported the above, and the coordinator checked the source at 1ad8a5a67ebad12718ffd994932340e9ea3fa0f0. Unqualified paths relative to packages/3d-renderer/src. The prior landing framing finding concerns camera orientation only. Catalogue compile checks are already covered under T310 and T324 and do not test this case.
- Approve only a read-only diagnostic, up to 25 minutes and 15 minutes per command. Use a local synthetic memory distribution through the production projection, an isolated sky and real recipe on WebGL2 and WebGPU. Use two different final moods, identical preceding colours, weights, time and camera with a balanced positive control and single-colour references. Verify the submitted ramp, actual colour lookups and whether any pixels in Lightfall respond to changing the last mood. Include a 13-emotion case. Save raw data, inputs, scripts, matched images and revision under /tmp/deepgl-ramp. Avoid concurrent timed workloads. No dependency, policy, public interface, format, precision, colour or production changes. Stop before any repair for separate review.
