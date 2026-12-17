// @cosimosi/universe-render — the R3F bindings for the universe scene: the instanced star /
// cell-star / filament layers, the nebula color field, the latent web, and the awaken
// choreography. Each reads the read-model stores + channel projections from @cosimosi/universe and
// renders through @cosimosi/3d-renderer primitives — the one place domain and visual vocabularies
// meet (§3.4). No DOM / RN primitive here, so both apps consume it verbatim (no *.native fork).
export { StarLayer, type StarLayerProps } from './StarLayer.tsx'
export { UniverseFraming } from './UniverseFraming.tsx'
export { CellStarLayer, type CellStarLayerProps } from './CellStarLayer.tsx'
export { FilamentLayer, type FilamentLayerProps } from './FilamentLayer.tsx'
export { LatentWebLayer, type LatentWebLayerProps } from './LatentWebLayer.tsx'
export { NebulaField, type NebulaFieldProps } from './NebulaField.tsx'
export { AwakenNeuron, type AwakenNeuronProps } from './AwakenNeuron.tsx'
export { useAwakenReplay } from './use-awaken-replay.ts'
export { GistStarLayer, type GistRiseEvent, type GistStarLayerProps } from './GistStarLayer.tsx'
export { MoodStarLayer, type MoodStarLayerProps } from './MoodStarLayer.tsx'
export { InnerSkyLayer, type InnerSkyLayerProps } from './InnerSkyLayer.tsx'
export { GistGlowLayer, type GistGlowLayerProps } from './GistGlowLayer.tsx'
export { StarPreview, StarPreviewActivity, type StarPreviewProps } from './StarPreview.tsx'
export { memoryStarChannels } from './memory-star-channels.ts'
export { SpotlightDim } from './SpotlightDim.tsx'
export {
  UNIVERSE_BACKDROP,
  UniverseSceneLayers,
  type UniverseBackdropProfile,
  type UniverseSceneLayersProps,
} from './UniverseSceneLayers.tsx'
export {
  useSceneAssembly,
  type SceneAssembly,
  type SceneAssemblyInputs,
} from './use-scene-assembly.ts'
export {
  useUniverseScene,
  type UniverseNavigationActorRef,
  type UniverseSceneOptions,
  type UniverseSceneState,
} from './use-universe-scene.ts'
