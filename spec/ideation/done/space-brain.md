# IDEATION space-brain
> st:converted@261217 | stage:3 | make the universe read as a brain floating in vast space: replace the grey latent points with ambience worth looking at, and rethink the two depth layers

## vision
- problem: the grey latent points beside the big stars read as low quality. They are one tint and one size, spread evenly, unlit by the stars next to them, and up close each is a flat disc the same size as every other
- the owner's request (261215): "별을 띄우는 모션이나 별, 배경 말고 기본 우주먼지 파티클 등의 퀄리티를 올려서 진짜 우주에 있는 듯한 기분을 들게 해줘. 의미 없는 우주 별은 오히려 괜찮은데 지금 큰 별들 옆에 떠 있는 회색 잔잔한 별들이 오히려 굉장히 퀄리티가 낮아 보이네. 차라리 없애도 되고 여러 가지 시도를 해봐. 우주를 더 광활하고 멋지게 보이면서 또 별들의 집합이 뇌의 시냅스처럼 보이는 연출을 해야 해, 우주에 뇌가 떠 있는 것처럼 보이도록. 지금 1, 2층으로 나눠져 있는 것도 완전히 새롭게 생각해도 되니까 4개의 안 정도로 일단 스케치부터 해보자."
- core value: the space around the memories is made of the same thing the product is about, so the whole universe reads as one brain at any distance, and nothing in it looks like filler
- terms as read from UL-25: "회색 잔잔한 별들" = `latent-star`; "1, 2층" = the depth layers (hippocampus lens, neocortex layer); "의미 없는 우주 별" = the star backdrop (`BackdropMote` poured into `BackdropField`)

## explored
- [o] leave the `star` body, the sky backdrop and the launch motion as they are ← the owner excluded them
- [o] the far star backdrop may stay as it is ← the owner called it fine
- [o] web: the dormant field becomes curved strands and knots reaching past the lens. Sparse strands bridge the two layers. Only lens knots can awaken, and the hairlines fade into knots without joining graph nodes →VIS-7 →VIS-9 →VIS-31 →VIS-34
- [x] nebula: the dust takes the shape of a brain (folded cortical shell, long fissure, cerebellum, a stem thinning into a trail), lit by the stars and gists near it; the neocortex layer becomes a dome over the lens and a gist rises to the dome straight above its memory ← the owner chose B after comparing the two demos
- [x] deep: remove the latent field; build space from darkness, a far backdrop with a real magnitude and colour-temperature spread, and a few out-of-focus foreground motes; the brain shows only in the synapse lines, drawn as curved, branching dendrites with boutons; a single thread ties a memory to its gist ← not kept by the owner at the stage-2 pick; no reason given
- [x] tract: the dust flows along streamlines (in along the lens, up the middle, out across the upper layer, down the outside, fed by a stem from below); the grain of the flow reads as a fibre bundle and gists ride the canopy ← not kept by the owner at the stage-2 pick; no reason given
- [o] A and B share local lighting. Nearby memories and risen gists tint the dust, with a bound on overlapping lights. With no memories the web is cool and dim →VIS-54
- [x] a: nebula on the real renderer: a seeded brain-shaped dust field and a haze, lit from the live memories and gists, with gists sitting on the cortical dome and `BandFog` removed; merged with main f05fe035 and its named gaps closed at 8421d6b3 (glints bounded under the bloom threshold, dust escorting each memory, an awaken pool that never runs dry); the variant names VIS-7, VIS-9, VIS-48 and CONSOL-6 as the decisions it changes → ab/space-brain/a ← the owner chose B after comparing the two demos
- [o] b: latent web on the real renderer: a seeded web of dust strands, knots and hairlines running past the lens, lit near the memories, the two layers kept and `BandFog` removed; merged with main f05fe035 and its named gaps closed at 454e6a4d (an awaken pool that reuses spent knots, a woken knot going dark at the handoff, hairline ends fading); the variant names VIS-7, VIS-9, VIS-29 and VIS-34 as the decisions it changes → ab/space-brain/b
- [o] mobile uses fewer grains and hairline segments and a shorter reach, keeping the same lens knots. Platform profiles and a light limit replace the point and fog settings, with the lens radius kept →VIS-28 →VIS-54
- [x] adding deep’s branching lines to the web ← the selected look preserves the synapse filaments and gives the web its own fainter strands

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
- [o] VIS: seeded web, wake pool, layer order, illumination, mobile budgets and the existing lens, backdrop nesting and camera VIS-4 VIS-7 VIS-9 VIS-15 VIS-28 VIS-29 VIS-31 VIS-34 VIS-42 VIS-44 VIS-48 VIS-53 VIS-54 →VIS
- [x] CONSOL: moving gists onto a cortical dome ← the selected web keeps their height and rise
- [o] CONSOL: only the atmosphere between the stores changes CONSOL-5 CONSOL-17 CONSOL-18 →CONSOL
- [o] UL: `latent-web` for the whole field and `latent-star` for a lens knot UL-7 UL-25 →UL
- [o] ENC: spent knots can wake again when the fresh pool has run out ENC-12 →ENC
- [o] MOOD: nearby light uses the current palette MOOD-3 →MOOD
- [o] PROD: first-run universe with no memories PROD-7 →PROD
- [o] MKT: public sky uses the same unlit web MKT-20 →MKT

## open
- -
