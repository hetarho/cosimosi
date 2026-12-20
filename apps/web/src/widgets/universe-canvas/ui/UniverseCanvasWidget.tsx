import { useMemo, useState, type ComponentType } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  ADAPTIVE_DPR_FLOOR,
  DustChromeLayer,
  SkinProvider,
  UniverseCanvas,
  resolveActiveSkin,
  useDustViewportHost,
  useSkin,
} from '@cosimosi/3d-renderer'
import { useObservabilityFacade } from '@cosimosi/observability/react'
import { dustRegistry, useDustHostAnnouncement, useReducedMotion } from '@cosimosi/ui'
import { UNIVERSE_ARRIVAL_CAMERA_POSITION } from '@cosimosi/universe/scene'
import {
  UNIVERSE_BACKDROP,
  UniverseSceneLayers,
  useUniverseScene,
  useInnerSky,
  type InnerSkyVisit,
  type UniverseNavigationActorRef,
} from '@cosimosi/universe-render'

import { useDocumentVisible } from '../../../shared/lib/document-visibility.ts'
import { diagnosticsSurfaceFlag } from '../../../shared/config/index.ts'
import { createSimWorkerSpawner } from '../lib/sim-worker-spawner.ts'
import { PERF_HUD_AVAILABLE, UniversePerfHud } from './UniversePerfHud.tsx'

// The web shell around the shared universe scene. Everything the scene needs is computed by
// `useUniverseScene` — out here, because React context does not cross the R3F reconciler — and this
// file holds only what is genuinely web: the DOM canvas host and the module-Worker sim spawner.
interface CanvasProps {
  panorama?: boolean
  navigationActorRef?: UniverseNavigationActorRef
  onVisit?: (inside: boolean) => void
  Overlay?: ComponentType<{ visit: InnerSkyVisit }>
  Quote?: ComponentType<{ episodicMemoryId: string; onClose: () => void }>
}
function UniverseCanvasHost({
  navigationActorRef,
  onVisit,
  Overlay,
  Quote,
  panorama,
}: CanvasProps) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  // The renderer below starts asynchronously, and this canvas will draw the page's chrome: say so
  // before the first paint, so the chrome waits for its gather instead of painting whole in CSS
  // and being taken over a moment later.
  const visible = useDocumentVisible()
  useDustHostAnnouncement(visible)
  useDustViewportHost()
  const observability = useObservabilityFacade()
  // Memoized because the bridge is keyed on this identity: a fresh spawner per render would rebuild
  // the sim on every render.
  const simSpawner = useMemo(() => createSimWorkerSpawner(), [])
  const scene = useUniverseScene({
    simSpawner,
    separateStars: panorama,
    latentWebDetail: UNIVERSE_BACKDROP.web.latentWeb,
    navigationActorRef,
  })
  // Read out here, not in the HUD: the flag lives in app context, and React context does not cross
  // the R3F reconciler.
  const perfHudEnabled =
    PERF_HUD_AVAILABLE && (observability.getFeatureFlag(diagnosticsSurfaceFlag) ?? false)

  // The shell's half of the adaptive-DPR bridge, identical to mobile's. It has to live out here:
  // R3F re-runs `configure` on every `<Canvas>` render and resets the store whenever `viewport.dpr`
  // disagrees with what this prop resolves to, so a `setDpr` from inside the scene would be undone
  // by the next host re-render. Only a closed sustained-fps window lands here (§3.2).
  const visit = useInnerSky(scene, skin.camera.fov, reducedMotion, onVisit, panorama)
  const [pixelRatioCap, setPixelRatioCap] = useState<number>(VALUES.rendering.maxPixelRatio)
  // One stable array identity per cap: an inline `[1, max]` is a new object every render, and both
  // hosts key effects on this prop.
  const dpr = useMemo<[number, number]>(() => [ADAPTIVE_DPR_FLOOR, pixelRatioCap], [pixelRatioCap])

  return (
    <div className="relative h-full w-full">
      <UniverseCanvas
        active={visible}
        dpr={dpr}
        fov={skin.camera.fov}
        clearColor={skin.sky.night}
        cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
      >
        {/* The chrome's dust — the design system's registry meets the renderer here, at the web
            boundary. The scene's PostFX stays the last layer; this one draws after it, over the
            composed frame, by its own frame priority. The same canvas draws the inner sky
            and its quote sheet, so it keeps the dust layer through the crossing. */}
        <DustChromeLayer source={dustRegistry} reducedMotion={reducedMotion} />
        <UniverseSceneLayers
          visit={visit}
          onEnterInnerSky={visit.enter}
          scene={scene}
          bloom={skin.bloom}
          backdrop={UNIVERSE_BACKDROP.web}
          reducedMotion={reducedMotion}
          onPixelRatio={setPixelRatioCap}
        />
        {perfHudEnabled && <UniversePerfHud />}
      </UniverseCanvas>
      {Overlay && <Overlay visit={visit} />}
      {Quote && visit.quote && (
        <Quote key={visit.quote} episodicMemoryId={visit.quote} onClose={visit.close} />
      )}
    </div>
  )
}

export function UniverseCanvasWidget({
  panorama,
  navigationActorRef,
  onVisit,
  Overlay,
  Quote,
}: CanvasProps = {}) {
  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <UniverseCanvasHost
        panorama={panorama}
        navigationActorRef={navigationActorRef}
        onVisit={onVisit}
        Overlay={Overlay}
        Quote={Quote}
      />
    </SkinProvider>
  )
}
