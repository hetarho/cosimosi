import { useAwakenRegistryStore, useLatentConsumedStore } from '@cosimosi/universe'
import { pickAwakenSeeds, type AwakenAnchor, type LatentField } from '@cosimosi/universe/scene'

const liveMarks = { registry: useAwakenRegistryStore, field: useLatentConsumedStore }
export type AwakenMarks = typeof liveMarks

/** One pool's unattempted births, in launch order. The registry owns completed work across mounts. */
export function createAwakenPending(marks: AwakenMarks = liveMarks) {
  // Keep the original launch alongside each id: its siblings must stay out of the anchor set
  // even when another announcement replaces the props before a slot opens.
  const pending = new Map<string, readonly string[]>()
  let generation = 0
  let filling = false
  let nextFill: (() => void) | null = null

  function clear() {
    generation++
    pending.clear()
    nextFill = null
  }

  function watchReset(stopFlares: () => void) {
    const reset = () => {
      clear()
      stopFlares()
    }
    const stopRegistry = marks.registry.subscribe(({ claimed }) => {
      if (claimed.size === 0) reset()
    })
    const stopField = marks.field.subscribe(({ consumed }) => {
      if (consumed.size === 0) reset()
    })
    return () => {
      stopRegistry()
      stopField()
      clear()
    }
  }

  function enqueue(ids: readonly string[]) {
    if (ids.length === 0) return
    const { claimed } = marks.registry.getState()
    for (const id of ids) {
      if (!claimed.has(id) && !pending.has(id)) pending.set(id, ids)
    }
  }

  // A synchronous store listener may announce more births while the selected slots still
  // look free. Finish installing this batch, then let the latest render check availability.
  function requestFill(fill: () => void) {
    if (!pending.size) return
    nextFill = fill
    if (filling) return
    filling = true
    try {
      while (nextFill) {
        const run = nextFill
        nextFill = null
        run()
      }
    } finally {
      filling = false
    }
  }

  function take(
    limit: number,
    field: LatentField,
    resolveAnchors: (excludeIds: ReadonlySet<string>) => readonly AwakenAnchor[],
  ) {
    if (!pending.size || limit <= 0) return
    const registry = marks.registry.getState()
    const batch: string[] = []
    // Later births still waiting for their first slot are not anchor candidates either.
    const launches = new Set(pending.values())
    for (const id of pending.keys()) {
      pending.delete(id)
      if (registry.claimed.has(id)) continue
      batch.push(id)
      if (batch.length === limit) break
    }
    if (!batch.length) return

    const owner = generation
    const exclude = new Set<string>()
    for (const launch of launches) for (const id of launch) exclude.add(id)
    const anchors = resolveAnchors(exclude)
    if (owner !== generation) return
    const { consumed, consume } = marks.field.getState()
    const picks = pickAwakenSeeds({
      positions: field.positions,
      count: field.count,
      consumed,
      anchors,
      births: batch.length,
      random: Math.random,
    })
    // Spent knots are reusable. Even an empty field claims the batch once.
    // A store listener can reset the account or unmount the pool during handoff.
    if (picks.length) consume(picks)
    if (owner !== generation) return
    registry.claim(batch)
    if (owner === generation && picks.length) return { batch, picks }
  }

  return { watchReset, enqueue, requestFill, take }
}
