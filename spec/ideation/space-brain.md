# IDEATION space-brain
> st:ready@261217 | stage:3 | make the universe read as a brain floating in vast space: replace the grey latent points with ambience worth looking at, and rethink the two depth layers

## vision
- problem: the grey latent points beside the big stars read as low quality. They are one tint and one size, spread evenly, unlit by the stars next to them, and up close each is a flat disc the same size as every other
- the owner's request (261215): "별을 띄우는 모션이나 별, 배경 말고 기본 우주먼지 파티클 등의 퀄리티를 올려서 진짜 우주에 있는 듯한 기분을 들게 해줘. 의미 없는 우주 별은 오히려 괜찮은데 지금 큰 별들 옆에 떠 있는 회색 잔잔한 별들이 오히려 굉장히 퀄리티가 낮아 보이네. 차라리 없애도 되고 여러 가지 시도를 해봐. 우주를 더 광활하고 멋지게 보이면서 또 별들의 집합이 뇌의 시냅스처럼 보이는 연출을 해야 해, 우주에 뇌가 떠 있는 것처럼 보이도록. 지금 1, 2층으로 나눠져 있는 것도 완전히 새롭게 생각해도 되니까 4개의 안 정도로 일단 스케치부터 해보자."
- core value: the space around the memories is made of the same thing the product is about, so the whole universe reads as one brain at any distance, and nothing in it looks like filler
- terms as read from UL-25: "회색 잔잔한 별들" = `latent-star`; "1, 2층" = the depth layers (hippocampus lens, neocortex layer); "의미 없는 우주 별" = the star backdrop (`BackdropMote` poured into `BackdropField`)

## explored
- [o] leave the `star` body, the sky backdrop and the launch motion as they are ← the owner excluded them
- [o] the far star backdrop may stay as it is ← the owner called it fine
- [o] web: gather the latent points into an unlit web of fibre and knots that runs to the edge of the frame; the memories are its lit region; the two layers stay and the web bridges the gap in place of `BandFog`
- [x] nebula: the dust takes the shape of a brain (folded cortical shell, long fissure, cerebellum, a stem thinning into a trail), lit by the stars and gists near it; the neocortex layer becomes a dome over the lens and a gist rises to the dome straight above its memory ← the owner chose B after comparing the two demos
- [x] deep: remove the latent field; build space from darkness, a far backdrop with a real magnitude and colour-temperature spread, and a few out-of-focus foreground motes; the brain shows only in the synapse lines, drawn as curved, branching dendrites with boutons; a single thread ties a memory to its gist ← not kept by the owner at the stage-2 pick; no reason given
- [x] tract: the dust flows along streamlines (in along the lens, up the middle, out across the upper layer, down the outside, fed by a stem from below); the grain of the flow reads as a fibre bundle and gists ride the canopy ← not kept by the owner at the stage-2 pick; no reason given
- [o] dust lit by its neighbours (a mote takes the emotion colour of the stars and gists near it): used in both kept directions; VIS-7 calls the latent field one grey tint with no emotion
- [x] a: nebula on the real renderer: a seeded brain-shaped dust field and a haze, lit from the live memories and gists, with gists sitting on the cortical dome and `BandFog` removed; merged with main f05fe035 and its named gaps closed at 8421d6b3 (glints bounded under the bloom threshold, dust escorting each memory, an awaken pool that never runs dry); the variant names VIS-7, VIS-9, VIS-48 and CONSOL-6 as the decisions it changes → ab/space-brain/a ← the owner chose B after comparing the two demos
- [o] b: latent web on the real renderer: a seeded web of dust strands, knots and hairlines running past the lens, lit near the memories, the two layers kept and `BandFog` removed; merged with main f05fe035 and its named gaps closed at 454e6a4d (an awaken pool that reuses spent knots, a woken knot going dark at the handoff, hairline ends fading); the variant names VIS-7, VIS-9, VIS-29 and VIS-34 as the decisions it changes → ab/space-brain/b

## shape
- flow: sketch(four still directions) → pick(web|nebula) → prototype on the real renderer → one look → VIS and UL update → tasks
- v1: the latent field, what fills the gap between the two stores, and the shape of the upper layer / not: the `star` body, the sky backdrop, the launch motion, layout by `@cosimosi/force-sim`

## views
- [o] nebula: the dust is the brain: a folded cortical shell with the long fissure, a cerebellum and a stem thinning into a trail, lit by the stars and gists near it; the neocortex layer is a dome over the lens and a gist sits on the dome above its memory; the recommended direction → space-brain/nebula.html
- [o] web: the latent points are strung along an unlit web of fibre with knots of light where strands meet, running past the frame; the memories are its lit region and the web bridges the two layers → space-brain/web.html
- [x] deep: no latent field, a darker space with a magnitude spread in the far backdrop and out-of-focus foreground motes, synapse lines drawn as branching dendrites ← not kept by the owner at the stage-2 pick
- [x] tract: dust flowing along streamlines from a stem up into a canopy ← not kept by the owner at the stage-2 pick

## prototype
- [o] b: faint curved strands and knots carry dust through both layers and brighten near memories and gists → sketch/space-brain
- [x] a: a folded brain shell and cortical dome ← the owner saw little change in A and chose the visible curves in B

## domains
- [o] VIS: the latent field (VIS-7), its awaken (VIS-34), the two-store depth and `BandFog` (VIS-9), the lens band (VIS-15), the layer order (VIS-29), one owner per visual channel (VIS-31), the backdrop nesting and arrival camera (VIS-42, VIS-48)
- [x] CONSOL: the cortical dome would move gists and change their rise ← the chosen web preserves both layers
- [o] UL: any new rendering noun enters UL-25 before code uses it

## open
- which of nebula and web, or which mix, survives the real renderer: the stills are hand-made SVG approximations (stand-in colours, sky and star bodies; "now" is the spec's structure redrawn, not a screenshot) and cannot show motion, frame cost, or how the look holds while the camera moves
- how literal the brain silhouette may be before it reads as kitsch, and whether a fixed silhouette that no stored fact explains is acceptable under VIS-31
- whether an unlit strand of the web can sit beside a real `filament` without being read as a synapse
- what a first-day universe with two or three memories looks like in each direction (the latent field exists to fill that emptiness)
- whether the dust in the cortical dome counts as latent neurons or as plain decoration
- the mobile instance budget for each kept direction
- whether deep's curved, branching synapse lines are wanted on top of the kept direction: deep itself was not kept and the question was not put separately
- the owner chose B on 261217 and allowed details from A. Both share the effect of nearby memories lighting the dust. Keep the web silhouette and both layers.
- the UL-25 rows the kept variant needs before its code lands: a proposes `brain-dust`, `brain-haze` and `cortical-dome`; b proposes `latent-web`
- what becomes of `latent_star_*` and `gist_rise_layer_fog` in `values.yaml`, which neither variant reads
