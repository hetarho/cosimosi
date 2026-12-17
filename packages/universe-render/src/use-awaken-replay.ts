import { useEffect, useState } from 'react'

import { useAwakenRegistryStore } from '@cosimosi/universe'
import { createAwakenRegistryStore, createLatentConsumedStore } from '@cosimosi/universe/showcase'

const noAnchors = () => []

/** A preview runs the same flare pool against its own web, picks and claims (VIS-51). */
export function useAwakenReplay() {
  const [marks] = useState(() => ({
    registry: createAwakenRegistryStore(),
    field: createLatentConsumedStore(),
  }))
  const consumed = marks.field((state) => state.consumed)
  const [newNeuronIds, setIds] = useState<readonly string[]>([])

  // Drop queued flares on account reset, even if the preview stays mounted.
  useEffect(
    () =>
      useAwakenRegistryStore.subscribe(({ claimed }) => {
        if (claimed.size) return
        marks.registry.getState().reset()
        marks.field.getState().reset()
        setIds([])
      }),
    [marks],
  )

  function replay() {
    setIds((ids) => [...ids, `showcase-awaken-${ids.length}`])
  }

  return { replay, consumed, flare: { newNeuronIds, resolveAnchors: noAnchors, marks } }
}
