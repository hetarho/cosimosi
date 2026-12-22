---
gusta-kind: review
---
# REVIEW starlight-temperature-261222
> st:converted@261222 | scope:packages/3d-renderer | at:6bd21858 | base:ARCH@10

## summary
Give the default star backdrop the hue spread a real star field has, inside the limits that keep it reading as starlight.

## findings
- F1 [o] P3 `packages/3d-renderer/src/assets/backdrop/backdrop-life.ts:160`: the `starlight` tone returns the single colour `0xcfe0ff` for every mote, so the undecorated backdrop (2,600 motes on web, 1,000 on mobile) has a hue spread of exactly zero. Per-mote hashes already exist in the same file (`moteHash`, `:47–49`) and `spectrum` draws a hue from one. ← a field of identical dots reads as printed, and colour harmony and hue spread are terms VIS-53 finishes each artwork on →T444

## notes
- Allowed change: the `starlight` tone graph, its CPU mirror and the adjacent tests. Stay inside VIS-53 and VIS-43: the backdrop's own shader only, the same catalogue rows, keys, sizes, counts, life graphs and triangle cost, no values.yaml change. Every mote that wears `starlight` changes with it.
- The spread runs along one warm-to-cool axis only (amber-white to blue-white), never toward green or magenta, with most motes left at the present cool white. Saturation stays well under `spectrum`'s 0.38 so the field stays light with a cast, and VIS-10 holds: no memory colour is touched and the emotion ramp stays the only saturated hue in frame.
- The field's mean luminance and its brightest mote stay where they are, so the bloom pass sees the same light. The temperature draw is independent of the twinkle phase and rate draws and of the size deal.
- The comment at `backdrop-life.ts:158–159` says `starlight` leaves the sky as the only source of hue. It predates the galaxy default (VIS-55), whose painting already carries gold and blue; the owner decides by selecting this candidate whether a near-white spread is welcome.
- Evidence is non-browser by VIS-53: the CPU mirror is sampled over both platform counts and the before and after values are recorded. Owner check: `/design` → Universe and Backdrop groups, then the universe page: the motes read as stars of slightly different warmth, none coloured.
- Risk: low. Rollback is the one-line builder.
