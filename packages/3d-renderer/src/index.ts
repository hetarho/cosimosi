// @cosimosi/3d-renderer — the cross-platform 3D rendering library. One shared source for
// web and React Native. The entry publishes only what code outside the package imports (ARCH-27):
// the R3F scene layers and the canvas host, the skin table and its seam, the asset-source port with
// the looks that feed it (star, cell-star, filament and gist bodies; the backdrop, sky and
// star-shape catalogues), the scene-framing fit, and the adaptive-DPR sampler. The shader-art
// toolkit stays internal. The ONLY platform fork is the canvas host (UniverseCanvas web here /
// .native sibling) — everything else is shared verbatim.
import './jsx-elements.ts'

// Skins (typed instances) for the one shipped emotion sky.
export { UNIVERSE_SKINS, type SkinKey, type UniverseSkin } from './assets/skins/presets.ts'
export { useSkin, resolveActiveSkin, type SkinContextValue } from './skin-context.ts'
export { SkinProvider } from './SkinProvider.tsx'
export type { VisualBodyKind, VisualBodyRequest, VisualBodySource } from './asset-source.ts'
export { createPrimitiveBodySource, type PrimitiveBodySpec } from './primitive-body-source.ts'
// Concrete visual bodies: the star / cell-star / filament looks, each through the
// asset-source port. Per-instance channel attribute names travel with the body they feed.
export {
  STAR_INSTANCE_TINT,
  STAR_INSTANCE_BRIGHTNESS,
  STAR_INSTANCE_SEED,
} from './assets/bodies/star-body.ts'
export {
  starInstanceChannels,
  type StarInstanceArrays,
} from './assets/bodies/star-instance-channels.ts'
// The star-shape bench: candidate looks for the big star, all on the star body's channel contract.
export {
  DEFAULT_STAR_SHAPE,
  STAR_SHAPES,
  createStarShapeBodySource,
  resolveStarShape,
  type StarShape,
  type StarShapeKey,
  type StarShapeOptions,
} from './assets/bodies/star-shapes.ts'
// The gist-shape catalogue: the looks the gist body can wear — the bench's rows and the one an
// undecorated universe wears — all on the gist body's channel contract.
export {
  DEFAULT_GIST_SHAPE,
  GIST_SHAPES,
  createGistShapeBodySource,
  resolveGistShape,
  type GistShape,
  type GistShapeKey,
} from './assets/bodies/gist-shapes.ts'
export { withAwakenFlareLight } from './assets/bodies/awaken-flare.ts'
export { createCellStarBodySource } from './assets/bodies/cell-star-body.ts'
export { createFilamentBodySource } from './assets/bodies/filament-body.ts'
export { GIST_INSTANCE_TINT, GIST_INSTANCE_DIFFUSE } from './assets/bodies/gist-star-body.ts'
// The inner-star body (one-universe prototype): the gist light, dimmed by its distance from the eye.
export {
  createInnerStarBodySource,
  type InnerStarBodyOptions,
} from './assets/bodies/inner-star-body.ts'
// The backdrop: a MOTE (one particle's form · colour) poured into a FIELD (where they sit, how many,
// how they twinkle), every field mixing the four mote sizes in their declared shares. Two catalogues,
// and every pair of rows is a backdrop.
export {
  BACKDROP_MOTES,
  DEFAULT_BACKDROP_MOTE,
  resolveBackdropMote,
  type BackdropMote,
  type BackdropMoteFormKey,
  type BackdropMoteKey,
} from './assets/backdrop/backdrop-motes.ts'
export { BACKDROP_TRIANGLE_CEILING, backdropTriangleCost } from './assets/backdrop/backdrop-cost.ts'
export {
  BACKDROP_FIELDS,
  DEFAULT_BACKDROP_FIELD,
  resolveBackdropField,
  type BackdropField,
  type BackdropFieldKey,
} from './assets/backdrop/backdrop-fields.ts'
export type { BackdropLifeKey, BackdropToneKey } from './assets/backdrop/backdrop-life.ts'
export {
  BACKDROP_MOTE_SIZE_MIX,
  type BackdropMoteSize,
  type BackdropScatterKey,
} from './assets/backdrop/backdrop-scatter.ts'
export { SKY_SPHERE_RADIUS, UNIVERSE_CANVAS_FAR } from './backdrop-scale.ts'
export {
  STAR_FIELD_PROFILE,
  StarField,
  type StarFieldProfile,
  type StarFieldProps,
} from './layers/StarField.tsx'
export { ColorField, type ColorFieldProps } from './layers/ColorField.tsx'
export { CameraControls, type CameraControlsProps } from './layers/CameraControls.tsx'
export { SceneFraming } from './layers/SceneFraming.tsx'
export { FocusPulse } from './layers/FocusPulse.tsx'
export { fitSceneBoundsPose, type SceneBounds, type FrameInsets } from './layers/scene-framing.ts'
export { SkySphere, type SkySphereProps } from './layers/SkySphere.tsx'
export type { GradientStop } from './assets/sky/emotion-gradient.ts'
export {
  SKY_EFFECTS,
  DEFAULT_SKY_EFFECT,
  resolveSkyEffect,
  type SkyEffect,
  type SkyEffectKey,
} from './assets/sky/sky-effects.ts'
export {
  COORDINATE_STRIDE,
  InstancedNodeLayer,
  type CoordinateBufferRef,
  type InstanceAnimationRevisionRef,
  type InstanceAttributeChannel,
  type InstanceChannels,
  type InstancedNodeLayerProps,
  type InstancePositionMapper,
} from './layers/InstancedNodeLayer.tsx'
export { AdaptiveDprLayer, type AdaptiveDprLayerProps } from './layers/AdaptiveDprLayer.tsx'
export {
  ADAPTIVE_DPR_FLOOR,
  createAdaptiveDprSampler,
  sampleAdaptiveDpr,
  type AdaptiveDprSampler,
  type AdaptiveDprThresholds,
} from './layers/adaptive-dpr.ts'
// The latent web's two generic halves: dust grains and hairline segments, each one draw, lit by the
// same low-rate pass from wherever the caller's lights sit in the live buffer.
export { WebDust, type WebDustPoints, type WebDustProps } from './layers/WebDust.tsx'
export {
  WebHairline,
  type WebHairlineProps,
  type WebHairlineSegments,
} from './layers/WebHairline.tsx'
export { type WebLights } from './layers/web-light.ts'
export { FatLineLayer, type FatLineLayerProps } from './layers/FatLineLayer.tsx'
export {
  NavigationRig,
  type NavigationPose,
  type NavigationPoseMode,
  type NavigationRigProps,
  type PinnedView,
} from './layers/NavigationRig.tsx'
export { FrameTick } from './layers/FrameTick.tsx'
// A camera moved by a caller's per-frame pose, the screen positions of world points for a DOM layer
// over the canvas, a light a camera can fly into, and a group hidden on a per-frame condition.
export {
  DrivenCamera,
  type DrivenCameraPose,
  type DrivenCameraProps,
} from './layers/DrivenCamera.tsx'
export {
  SCREEN_ANCHOR_STRIDE,
  ScreenAnchors,
  type ScreenAnchorsProps,
} from './layers/ScreenAnchors.tsx'
export { HaloSprite, type HaloSpriteProps } from './layers/HaloSprite.tsx'
export { GatedGroup, type GatedGroupProps } from './layers/GatedGroup.tsx'
export { SceneExposure } from './layers/SceneExposure.tsx'
export { SpinGroup, type SpinGroupProps } from './layers/SpinGroup.tsx'
export { PostFX, type BloomParams } from './layers/PostFX.tsx'
// The dust chrome: the screen-space pass that draws the design system's surfaces as points, and
// the port its registry satisfies.
export { DustChromeLayer, type DustChromeLayerProps } from './layers/DustChromeLayer.tsx'
export {
  dustViewportHosts,
  useDustViewportHost,
  type DustViewportHosts,
} from './layers/dust-viewport-hosts.ts'
export {
  DUST_LIFT,
  DUST_SEAT,
  DUST_SETTLED_CORE_ALPHA,
  type DustChromeHost,
  type DustChromeKind,
  type DustChromeMeasure,
  type DustChromePalette,
  type DustChromePhase,
  type DustChromeReadout,
  type DustChromeRect,
  type DustChromeSource,
  type DustChromeSurface,
} from './layers/dust-chrome.ts'
export { UniverseCanvas, type UniverseCanvasProps } from './canvas/UniverseCanvas.tsx'
export type { ToneMappingKey } from './canvas/tone-mapping.ts'
