import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { useAwakenRegistryStore, useLatentConsumedStore } from '@cosimosi/universe'

/**
 * Replays the awakening flare for a showcase preview. It owns the pick/claim bookkeeping of the
 * AwakenNeuron handshake (awaken-pending.ts): each replay births a fresh neuron id, and teardown
 * hands back only the claims and consumed motes this preview made.
 */
export function useAwakenReplay() {
  const owner = useId()
  const serial = useRef(0)
  const [newNeuronIds, setIds] = useState<readonly string[]>([])
  const pick = useRef<{ ids: ReadonlySet<string>; before: ReadonlySet<number> | null } | null>(null)

  // AwakenNeuron resolves anchors, consumes the selected motes and claims the batch synchronously.
  // No anchors means a random first neuron. Track only this pick, even if the pool deferred it.
  const resolveAnchors = useCallback((ids: ReadonlySet<string>) => {
    pick.current = { ids, before: useLatentConsumedStore.getState().consumed }
    return []
  }, [])

  useEffect(() => {
    const points = new Set<number>()
    const claims = new Set<string>()
    const stopField = useLatentConsumedStore.subscribe(({ consumed }, previous) => {
      if (!consumed.size) {
        points.clear()
        pick.current = null
      } else if (pick.current?.before) {
        // A nested launch can notify first. Its previous set ends exactly at our pick.
        const before = pick.current.before
        const after = previous.consumed === before ? consumed : previous.consumed
        for (const point of after) if (!before.has(point)) points.add(point)
        pick.current.before = null
      }
    })
    const stopRegistry = useAwakenRegistryStore.subscribe(({ claimed }, previous) => {
      if (!claimed.size) {
        claims.clear()
        pick.current = null
        setIds([])
      } else if (pick.current) {
        for (const id of pick.current.ids) {
          if (claimed.has(id) && !previous.claimed.has(id)) {
            claims.add(id)
            pick.current = null
          }
        }
      }
    })
    return () => {
      stopRegistry()
      // A reset or another launch may have changed both stores while the preview was open.
      if (claims.size) {
        const claimed = new Set(useAwakenRegistryStore.getState().claimed)
        for (const id of claims) claimed.delete(id)
        useAwakenRegistryStore.setState({ claimed })
      }
      stopField()
      if (points.size) {
        const consumed = new Set(useLatentConsumedStore.getState().consumed)
        for (const point of points) consumed.delete(point)
        useLatentConsumedStore.setState({ consumed })
      }
    }
  }, [])

  function replay() {
    const { claimed } = useAwakenRegistryStore.getState()
    let id: string
    do {
      id = `showcase-awaken-${owner}-${serial.current++}`
    } while (claimed.has(id))
    setIds((ids) => [...ids, id])
  }

  return { replay, flare: { newNeuronIds, resolveAnchors } }
}
