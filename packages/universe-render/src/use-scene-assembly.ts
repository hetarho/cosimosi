import { useCallback, useEffect, useMemo } from 'react'

import { usePaletteVersion } from '@cosimosi/emotion/react'
import {
  createForceSimNodeIndex,
  type ForceSimGraph,
  type ForceSimNodeIndex,
} from '@cosimosi/force-sim'
import type { UniverseSnapshot } from '@cosimosi/memory'
import {
  buildUniverseGraph,
  createUniverseSimBridge,
  generateLatentWeb,
  universeEmotionSlices,
  universeLatentWebParams,
  type LatentWeb,
  type LatentWebDetail,
  type SimWorkerSpawner,
  type UniverseSimBridge,
} from '@cosimosi/universe/scene'

import { spacedBridge } from './space-stars.ts'

export interface SceneAssemblyInputs {
  readonly separateStars?: boolean
  /** The universe to lay out — the product's GetUniverse read, or a sandbox's own fixtures. */
  readonly universe: UniverseSnapshot | null
  /**
   * The web app returns a module-Worker spawner; React Native has no standard Worker primitive and
   * returns null, which runs the sim inline on the JS thread behind the same bridge seam.
   */
  readonly simSpawner: SimWorkerSpawner | null
  /** How finely the latent web is strung and how far it runs — the MVP native scene takes less. */
  readonly latentWebDetail: LatentWebDetail
}

export interface SceneAssembly {
  readonly bridge: UniverseSimBridge
  readonly graph: ForceSimGraph | null
  readonly nodeIndex: ForceSimNodeIndex | null
  /** Memories share the star layer's buffer slots starting here; neurons occupy [0, neuronCount). */
  readonly neuronCount: number
  /** The latent web: the tissue behind the bodies, and (its lens knots) the awaken pool. */
  readonly latentWeb: LatentWeb
  readonly paletteVersion: number
  readonly skyStops: ReturnType<typeof universeEmotionSlices>
  readonly pump: (dt: number) => void
}

/**
 * The scene's assembly from its inputs alone: the graph and its node index, the sim bridge laying it
 * out, the sky's emotion stops and the latent web. Whoever mounts a universe — the product canvas
 * or the demo's sandbox — assembles it here, so a change to how a scene is put together lands in one
 * place. Navigation, selection and decoration are the product binding's (`useUniverseScene`).
 */
export function useSceneAssembly({
  universe,
  simSpawner,
  latentWebDetail,
  separateStars,
}: SceneAssemblyInputs): SceneAssembly {
  const graph = useMemo(() => (universe ? buildUniverseGraph(universe) : null), [universe])
  const nodeIndex = useMemo(() => (graph ? createForceSimNodeIndex(graph) : null), [graph])

  const bridge = useMemo(() => {
    const source = createUniverseSimBridge(simSpawner)
    return separateStars ? spacedBridge(source) : source
  }, [simSpawner, separateStars])
  useEffect(() => () => bridge.dispose(), [bridge])
  useEffect(() => {
    if (graph) bridge.start(graph)
  }, [bridge, graph])
  const pump = useCallback((dt: number) => bridge.pump(dt), [bridge])

  // Color-bearing layers read this revision as a projection input, keeping their motion and GPU
  // resources mounted while moodColor starts reading the selected palette.
  const paletteVersion = usePaletteVersion()

  const memories = universe?.memories
  const skyStops = useMemo(() => {
    // The version is a genuine input: moodColor reads the module-level palette it stamps.
    void paletteVersion
    // Every feeling the universe holds goes to the sky. The emotion axis divides the sphere by
    // weight, so more feelings means smaller territories, never a muddier wash.
    return memories ? universeEmotionSlices(memories) : []
  }, [memories, paletteVersion])

  // The latent web is built once from the shared seed (web↔native agree on the seed, not on the
  // detail) and is NOT a sim node — decorative, static, never attracting real nodes [E7a][I5]. The
  // build is a few tens of milliseconds, here at mount and never on the render path.
  const latentWeb = useMemo(
    () => generateLatentWeb(universeLatentWebParams(latentWebDetail)),
    [latentWebDetail],
  )

  return {
    bridge,
    graph,
    nodeIndex,
    neuronCount: graph?.neurons.length ?? 0,
    latentWeb,
    paletteVersion,
    skyStops,
    pump,
  }
}
