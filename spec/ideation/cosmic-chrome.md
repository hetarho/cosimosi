# IDEATION cosmic-chrome
> st:open@261214 | stage:2 | replace the CSS glass chrome with a material that belongs to the universe, drawn by the renderer where that pays

## vision
- problem: the chrome's CSS glass (tint, backdrop blur, white rim, liquid-glass buttons) reads as dated glassmorphism; over a smooth emotion-gradient sky the blur changes almost nothing, so what is left is a translucent grey box with a white edge
- the owner's request (261214): "지금 ui가 글라스모피즘을 흉내내려한 css라서 오히려 2010년대처럼 올드해보인다. webGL이나 최신 기술을 사용해서 우주에 걸맞는 ui를 갖추고싶어", with four directions to look at side by side
- core value: chrome and scene read as one product, because the chrome's material is made of what the universe is made of (occlusion, sky light, dust) instead of a pane laid over it
- carried lesson (UI-43, the WebGL glass experiment of 260722): refraction and blur do not read over this sky, so no direction here refracts or blurs the scene

## explored
- [o] drop the see-through-pane premise: a surface is an opaque body, a cloud or a field of points, never glass ← every direction shown shares it and the owner kept three of them
- [o] the renderer may draw chrome material; UI-43 is withdrawn whole ← the owner chose this over narrowing the ban to refracting or blurring glass (the recommendation) and over keeping chrome CSS-only
- [x] chart: no surface at all, hairlines, ticks and type set on the sky, the sky dimmed behind text, a leader line tethering the panel to its star ← not kept by the owner at the stage-2 pick; no reason given
- [?] one material for every surface, or a mix by role (a reading surface against ambient chrome)
- [?] what a renderer-drawn material becomes on mobile (RN): the same pass, or a static stand-in

## shape
- flow: sketch(four static directions) → pick(eclipse|nebula|dust) → prototype on the real renderer → one material → UI update → tasks
- v1: the chrome floating over the universe (Dialog, Sheet, Button, Tooltip, Toast, SegmentedControl, the write entry) / not: content pages on opaque surfaces, public pages, the look of the 3D scene itself

## views
- [o] eclipse: a surface is an opaque dark body; the only light on it is the sky behind, wrapping its rim and bleeding as a corona; no blur, no translucency; the committing action is the light itself → cosmic-chrome/eclipse.html
- [o] nebula: a surface is a cloud of dark dust gathered behind the words, with no edge, corner or rim, fraying into the sky and drifting slowly; one full-screen pass would draw every cloud from the chrome's rects → cosmic-chrome/nebula.html
- [o] dust: a surface is drawn by points instead of an edge, thickest along its boundary; it gathers from scattered motes on open and scatters back on close → cosmic-chrome/dust.html
- [x] chart: hairlines and type straight on the sky, no surface ← not kept by the owner at the stage-2 pick

## prototype
- -

## domains
- [o] UI: the material model (UI-42), glass as a CSS-only material (UI-43, withdrawn), the button skin (UI-44), overlays being glass (UI-50), the scene-stays-visible commitment (UI-1), the contrast floor and the forced-colors border of a surface (UI-7), the `specular` and `depth` roles (UI-33)
- [?] VIS: a pass that draws chrome material inside the scene, or a sky-light probe the chrome reads; its place in the layer order and its frame budget
- [?] ARCH: the seam through which chrome rects reach the renderer and sky samples reach the DOM, with `three` staying inside `@cosimosi/3d-renderer`

## open
- which of eclipse, nebula and dust (or which mix) survives the real renderer: legibility against the brightest state the sky can reach, motion, frame cost on a phone
- whether withdrawing UI-43 reopens refracting glass or only admits renderer-drawn material that is not glass
- what a renderer-drawn surface falls back to under `forced-colors`, `prefers-reduced-motion` and a lost GPU device
- how much of the sky a surface may cover: eclipse hides it completely and nebula covers the widest area, against UI-1's promise that the scene stays visible
- the mobile counterpart
