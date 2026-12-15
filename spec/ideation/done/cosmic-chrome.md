# IDEATION cosmic-chrome
> st:converted@261215 | stage:3 | replace the CSS glass chrome with a material that belongs to the universe, drawn by the renderer where that pays

## vision
- problem: the chrome's CSS glass (tint, backdrop blur, white rim, liquid-glass buttons) reads as dated glassmorphism; over a smooth emotion-gradient sky the blur changes almost nothing, so what is left is a translucent grey box with a white edge
- the owner's request (261214): "지금 ui가 글라스모피즘을 흉내내려한 css라서 오히려 2010년대처럼 올드해보인다. webGL이나 최신 기술을 사용해서 우주에 걸맞는 ui를 갖추고싶어", with four directions to look at side by side
- core value: chrome and scene read as one product, because the chrome's material is made of what the universe is made of (occlusion, sky light, dust) instead of a pane laid over it
- carried lesson (UI-43, the WebGL glass experiment of 260722): refraction and blur do not read over this sky, so no direction here refracts or blurs the scene

## explored
- [o] drop the see-through-pane premise: a surface is an opaque body, a cloud or a field of points, never glass ← every direction shown shares it and the owner kept three of them
- [o] the renderer may draw chrome material; UI-43 is withdrawn whole ← the owner chose this over narrowing the ban to refracting or blurring glass (the recommendation) and over keeping chrome CSS-only
- [x] chart: no surface at all, hairlines, ticks and type set on the sky, the sky dimmed behind text, a leader line tethering the panel to its star ← not kept by the owner at the stage-2 pick; no reason given
- [o] one material in three densities by role: a reading surface (panel, popover), a control (field, button, toast, tooltip) and a cue ← the owner kept variant c (dust) alone at stage 3 →UI-65
- [x] eclipse past the stage-2 pick: an opaque dark body lit only by the sky behind it ← the owner dropped it at stage 3 (261215), leaving nebula and dust to be developed; no reason given
- [o] nebula at stage 3: reading surfaces (Card, Dialog) and controls (Button and the like) get separate treatments instead of one cloud for everything; the card is liked as it stands and needs detail only ← the owner on the running prototype (261215): "카드나 모달 등의 디자인과 ui디자인을 좀 구분해서 해줬으면 좋겠어", and controls should be "우주에 어울리는 버튼"
- [o] nebula at stage 3: a surface is lit from behind, so its dark face reads over a bright sky and its boundary still reads over a dark one, the way a bright CSS shadow would ← the owner (261215): a plain black fill over a dark sky "디자인이 없는 것처럼 보이더라고"
- [o] nebula at stage 3: the drawn cloud must stay locked to its Dialog and controls; it is often out of place against them ← the owner (261215)
- [o] dust at stage 3: the concept fits the product; what is left is the choreography's correctness, since a surface often shows up already settled, then scatters and gathers again ← the owner (261215)
- [o] dust at stage 3: motes travel between surfaces, so when acting on one control brings up another, the first one's motes move to the next instead of each scattering and gathering alone ← the owner asked for it if it proves feasible (261215); it runs on the variant c prototype, where the tour highlight crosses the same way, ← adopted with variant c →UI-65
- [o] nebula at stage 3, second look: a glossy capsule with a highlight and a rim still reads as dated; `contained` takes the soft borderless wash the `text` button shows on hover, like a gradient ← the owner on the reworked prototype (261215): "여전히 올드한데 차라리 text버튼에 호버했을떄를 기본 container버튼으로 하면 어떨까 그라디언트처럼"
- [o] nebula at stage 3, second look: no strong borders; the boundary is carried by the light behind a surface and not by a drawn line ← the owner (261215): "테두리가 강하게 있지 않게"
- [x] nebula at stage 3, second look: the light around a surface wavers slowly ← the owner asked for an undulating animation if it proves feasible (261215): "가능하면 일렁거리는 애니매이션도"; it ran on the variant b prototype; nebula was not picked, variant c (dust) was adopted alone
- [o] dust at stage 3, second look: fields and the controls like them must read as fields in a still frame; drawn by sparse points alone they are hard to see ← the owner (261215): "인풋이나 이런게 잘 안보이네"
- [o] dust at stage 3, second look: the tour's control highlight (`SequenceSpotlight`, ONB-2) is drawn with dust instead of a border ← the owner (261215): "tutorial에서 border로 강조표시하는것도 입자로 하이라이팅 해줘"
- [o] dust at stage 3, third look: a `contained` control has no filled face; inside its ring of dust a solid slab reads as a plate set into the material ← the owner on the round-3 prototype (261215), over a capture of the dialog's `contained` button: "bg를 없애줘"
- [o] dust at stage 3, third look: every ordinary button is of the same material as the surfaces and fields, or takes another treatment that is beautiful beside them; the tour highlight stays as it is ← the owner (261215): "강조표시는 강조대로 하고 일반 버튼들도 파티클 ui랑 잘 맞춰줘 아니면 다른 방식으로 아름답게 하던가"
- [o] nebula at stage 3, third look: the waver is far too slight to see; it should shimmer the way heat haze does ← the owner on the round-3 prototype (261215): "더 일렁이게해줘 아지랑이처럼 지금은 너무 적어"
- [o] on mobile (RN) the material is neither drawn nor imitated: native keeps its current primitives until a mobile decision is made →UI-65

## shape
- flow: sketch(four static directions) → pick(nebula|dust) → prototype on the real renderer → one material → UI update → tasks
- v1: the chrome floating over the universe (Dialog, Sheet, Button, Tooltip, Toast, SegmentedControl, the write entry) / not: content pages on opaque surfaces, public pages, the look of the 3D scene itself

## views
- [x] nebula: a surface is a cloud of dark dust gathered behind the words, with no edge, corner or rim, fraying into the sky and drifting slowly; one full-screen pass would draw every cloud from the chrome's rects ← not picked at stage 3, variant c (dust) adopted alone; sketch at `git show 1195d3cb:spec/ideation/cosmic-chrome/nebula.html`
- [o] dust: a surface is drawn by points instead of an edge, thickest along its boundary; it gathers from scattered motes on open and scatters back on close; adopted as variant c, approved commit 1195d3cb (`ab/cosmic-chrome/c`, `sketch/cosmic-chrome`); mapped to UI-65 → cosmic-chrome/dust.html
- [x] chart: hairlines and type straight on the sky, no surface ← not kept by the owner at the stage-2 pick
- [x] eclipse: a surface is an opaque dark body; the only light on it is the sky behind, wrapping its rim and bleeding as a corona; no blur, no translucency; the committing action is the light itself ← kept at the stage-2 pick, then dropped by the owner at stage 3 (261215); no reason given, and its wireframe is removed

## prototype
- [o] c: dust on the real renderer (WebGPURenderer, TSL), approved at 1195d3cb and adopted whole (T360) → sketch/cosmic-chrome

## domains
- [o] UI: the material model (UI-42), glass as a CSS-only material (UI-43, withdrawn), the button skin (UI-44), overlays being glass (UI-50), the scene-stays-visible commitment (UI-1), the contrast floor and the forced-colors border of a surface (UI-7), the `specular` and `depth` roles (UI-33, unchanged) UI-1 UI-7 UI-42 UI-43 UI-44 UI-47 UI-49 UI-50 UI-65 UI-66 UI-67 →UI
- [o] VIS: a screen-space pass over the composed frame, its place after `PostFX` and its point budget VIS-29 VIS-52 →VIS
- [o] ARCH: the seam through which chrome rects reach the renderer, with `three` staying inside `@cosimosi/3d-renderer` ARCH-54 →ARCH

## open
- -
