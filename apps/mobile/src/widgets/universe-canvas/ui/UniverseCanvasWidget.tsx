import { GistExplorer } from '../../../features/explore-gists/index.ts'
import { useMemo, useState, type ComponentType } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  ADAPTIVE_DPR_FLOOR,
  SkinProvider,
  UniverseCanvas,
  resolveActiveSkin,
  useSkin,
} from '@cosimosi/3d-renderer'
import { useReducedMotion } from '@cosimosi/ui'
import { UNIVERSE_ARRIVAL_CAMERA_POSITION } from '@cosimosi/universe/scene'
import {
  UNIVERSE_BACKDROP,
  UniverseSceneLayers,
  useUniverseScene,
  useInnerSky,
  type UniverseNavigationActorRef,
} from '@cosimosi/universe-render'

import { createSimWorkerSpawner } from '../lib/sim-worker-spawner.ts'

// The native shell around the shared universe scene — the mirror of the web widget. What forks here
// is the MVP fidelity budget (a coarser latent web, a lower-resolution color field) and the sim
// spawner, which returns null so the bridge runs the sim inline on the JS thread.
interface CanvasProps {
  navigationActorRef?: UniverseNavigationActorRef
  onVisit?: (inside: boolean) => void
  Quote?: ComponentType<{ episodicMemoryId: string; onClose: () => void }>
}
function UniverseCanvasHost({ navigationActorRef, onVisit, Quote }: CanvasProps) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const simSpawner = useMemo(() => createSimWorkerSpawner(), [])
  const scene = useUniverseScene({
    simSpawner,
    latentWebDetail: UNIVERSE_BACKDROP.mobile.latentWeb,
    navigationActorRef,
  })

  // The native half of the adaptive-DPR bridge. The host owns the backing store through this prop,
  // so a step from inside the scene has to come back out here and re-enter as a prop — writing the
  // R3F store directly from the scene would be undone by the host's next live-config pass. Only a
  // closed sustained-fps window lands here; per-frame samples never leave the layer's ref (§3.2).
  const visit = useInnerSky(scene, skin.camera.fov, reducedMotion, onVisit)
  const [pixelRatioCap, setPixelRatioCap] = useState<number>(VALUES.rendering.maxPixelRatio)
  // A fresh array literal would re-run the host's live-config effect on every render; this one
  // changes identity exactly when the cap moves.
  const dpr = useMemo<[number, number]>(() => [ADAPTIVE_DPR_FLOOR, pixelRatioCap], [pixelRatioCap])

  return (
    <>
      <UniverseCanvas
        dpr={dpr}
        fov={skin.camera.fov}
        clearColor={skin.sky.night}
        cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
      >
        <UniverseSceneLayers
          visit={visit}
          onEnterInnerSky={visit.enter}
          scene={scene}
          bloom={skin.bloom}
          backdrop={UNIVERSE_BACKDROP.mobile}
          reducedMotion={reducedMotion}
          nebulaResolution={VALUES.nebula.fieldResolutionMobile}
          onPixelRatio={setPixelRatioCap}
        />
      </UniverseCanvas>
      <GistExplorer visit={visit} />
      {Quote && visit.quote && (
        <Quote key={visit.quote} episodicMemoryId={visit.quote} onClose={visit.close} />
      )}
    </>
  )
}

export function UniverseCanvasWidget({ navigationActorRef, onVisit, Quote }: CanvasProps = {}) {
  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <UniverseCanvasHost navigationActorRef={navigationActorRef} onVisit={onVisit} Quote={Quote} />
    </SkinProvider>
  )
}
