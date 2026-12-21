import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  INNER_SKY_CROSSING,
  createFlight,
  cross,
  flyTo,
  innerSkyLayout,
  nextStar,
  published,
  reconcileFlight,
  starsAt,
  stopFlight,
  useAdvanceAnnouncementStore,
  useAdvanceSweepStore,
  useEpisodicMemoryStore,
  useInnerSkyTargetStore,
  type SkyFlight,
  type FlightPhase,
} from '@cosimosi/universe'
import { gistStarInstances } from '@cosimosi/universe/scene'
import type { SceneAssembly } from './use-scene-assembly.ts'

export type InnerSkyVisit = ReturnType<typeof useInnerSky>

// CONSOL-22: the eye is on the near part of the crossing once its distance to the centre is within
// the handoff; only then does the inner sky replace the outside universe.
export const nearCentre = (flight: SkyFlight) =>
  Math.hypot(flight.eye.x, flight.eye.y, flight.eye.z) <= INNER_SKY_CROSSING.handoff

// No quote operation is issued here. The host opens its existing confirmation sheet
// only after a deliberate selection has finished travelling.
export function useInnerSky(
  {
    bridge,
    nodeIndex,
    paletteVersion,
  }: Pick<SceneAssembly, 'bridge' | 'nodeIndex' | 'paletteVersion'>,
  fov: number,
  reducedMotion: boolean,
  onVisit?: (inside: boolean) => void,
) {
  const ids = useEpisodicMemoryStore((s) => s.ids)
  const byId = useEpisodicMemoryStore((s) => s.byId)
  const memories = useMemo(() => {
    const rows: EpisodicMemory[] = []
    if (nodeIndex)
      for (const id of ids) {
        const m = byId[id]
        if (m && nodeIndex.episodicMemories[id] !== undefined) rows.push(m)
      }
    return rows
  }, [ids, byId, nodeIndex])
  const instances = useMemo(() => {
    void paletteVersion
    return gistStarInstances(memories)
  }, [memories, paletteVersion])
  const live = useMemo(() => new Set(memories.filter(published).map((m) => m.id)), [memories])
  const [flight, setFlight] = useState<SkyFlight | null>(null)
  // An announced or sweeping advance (TIME-19) plays outside: no visit begins or survives it.
  const announced = useAdvanceAnnouncementStore((s) => s.pending !== null)
  const sweeping = useAdvanceSweepStore((s) => s.sampledTime !== null)
  const advancing = announced || sweeping
  const inside = !!flight
  useEffect(() => {
    onVisit?.(inside)
    return () => onVisit?.(false)
  }, [onVisit, inside])
  const [phase, setPhase] = useState<FlightPhase>('outside')
  const [near, setNear] = useState(false)
  const [focus, setFocus] = useState(-1)
  const [hovered, setHovered] = useState(-1)
  const hoveredRef = useRef(-1)
  const [quote, setQuote] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const enter = useCallback(() => {
    if (flight || advancing || !live.size || !nodeIndex) return
    const map = innerSkyLayout(memories, {
      current: bridge.coordinates.current,
      index: nodeIndex.episodicMemories,
    })
    pending.current = null
    setFocus(-1)
    hoveredRef.current = -1
    setHovered(-1)
    const visit = createFlight(map, fov, reducedMotion)
    cross(visit, true)
    setPhase(visit.phase)
    // A reduced-motion cut has already landed at the arrival, so it has no far part.
    setNear(nearCentre(visit))
    setFlight(visit)
  }, [flight, advancing, live, nodeIndex, memories, bridge, fov, reducedMotion])
  const leave = useCallback(() => {
    if (!flight || quote || flight.phase === 'leaving') return
    pending.current = null
    // A visit that ends drops star detail's gist request, or the request would enter again.
    useInnerSkyTargetStore.getState().clear()
    cross(flight, false)
    setPhase(flight.phase)
    setFocus(-1)
    if (flight.phase === 'outside') {
      setNear(false)
      setFlight(null)
    }
  }, [flight, quote])
  const close = useCallback(() => {
    setQuote(null)
    if (flight) flight.paused = false
  }, [flight])
  useEffect(() => {
    if (!flight) return
    flight.reduced = reducedMotion
    flight.paused = quote !== null
    if (pending.current && !live.has(pending.current)) pending.current = null
    reconcileFlight(flight, live)
  }, [flight, quote, live, reducedMotion])
  const frame = useCallback(() => {
    if (!flight) return
    if (flight.phase !== phase) setPhase(flight.phase)
    if (flight.focus !== focus) setFocus(flight.focus)
    const closeIn = flight.phase !== 'outside' && nearCentre(flight)
    if (closeIn !== near) setNear(closeIn)
    if (flight.phase === 'outside') setFlight(null)
    // The pending quote is always the star the viewer last chose: input that cancels the leg drops
    // the focus, and the choice with it, in the frame that sees it.
    if (pending.current && flight.map.ids[flight.focus] !== pending.current) pending.current = null
    if (pending.current && !flight.leg) {
      const id = pending.current
      pending.current = null
      if (flight.map.ids[flight.focus] === id && live.has(id)) {
        stopFlight(flight)
        flight.paused = true
        setQuote(id)
      }
    }
    // RECALL-23, CONSOL-25: a gist request waiting while the eye crossed in is served here, once
    // inside with no quote open: it selects that memory's gist star, so this travel opens its quote.
    const target = useInnerSkyTargetStore.getState().memoryId
    if (target && flight.phase === 'inside' && !quote) {
      useInnerSkyTargetStore.getState().clear()
      const i = flight.map.ids.indexOf(target)
      if (i >= 0 && flight.map.active[i] && live.has(target)) {
        pending.current = target
        if (flight.focus !== i) flyTo(flight, i)
        setFocus(i)
      }
    }
  }, [flight, phase, focus, near, live, quote])
  const select = useCallback(
    (i: number) => {
      if (!flight || flight.phase !== 'inside' || !flight.map.active[i] || quote) return
      pending.current = flight.map.ids[i]
      if (flight.focus !== i) flyTo(flight, i)
      setFocus(i)
    },
    [flight, quote],
  )
  function travel(direction: 1 | -1 | 0) {
    if (!flight || flight.phase !== 'inside' || quote) return
    pending.current = null
    if (direction === 0) flyTo(flight, -1)
    else nextStar(flight, direction)
    setFocus(flight.focus)
  }
  // RECALL-23, CONSOL-25: star detail's gist action arrives as a request naming a memory. Outside,
  // it enters through the same `enter` the glow and the inner-sky control use, as a callback once
  // the commit that sees the request has settled; inside, `frame` selects that memory's gist star,
  // so the existing travel opens its quote. A request for no live gist is dropped once the read is
  // known, and one made before the read lands waits for it. Nothing here issues an RPC.
  const target = useInnerSkyTargetStore((s) => s.memoryId)
  useEffect(() => {
    if (!target || !nodeIndex) return
    if (advancing || !live.has(target)) return useInnerSkyTargetStore.getState().clear()
    if (flight) return
    let current = true
    queueMicrotask(() => {
      if (current) enter()
    })
    return () => {
      current = false
    }
  }, [target, nodeIndex, advancing, live, flight, enter])
  const pick = useCallback(
    (x: number, y: number) => {
      if (flight) select(starsAt(flight, x, y))
    },
    [flight, select],
  )
  // CONSOL-24: hit testing runs only on pointer input, never per frame. The state moves only when
  // the star under the pointer changes.
  const hover = useCallback(
    (x: number, y: number) => {
      const i = flight && flight.phase === 'inside' && !quote ? starsAt(flight, x, y) : -1
      if (i !== hoveredRef.current) {
        hoveredRef.current = i
        setHovered(i)
      }
      return i
    },
    [flight, quote],
  )
  const selected = flight?.map.ids[focus]
  const hoveredId =
    flight && hovered >= 0 && flight.map.active[hovered] ? flight.map.ids[hovered] : undefined
  const count = useMemo(
    () => (flight ? flight.map.ids.filter((id) => live.has(id)).length : live.size),
    [flight, live],
  )
  // Hold positions until departure. Membership and permission to display a
  // quote always follow the live read, including when the render loop is paused.
  if (flight && count === 0) {
    setFlight(null)
    setPhase('outside')
    setNear(false)
  }
  // CONSOL-26, TIME-19: a launch committed while inside ends the visit by a direct cut, in the
  // commit that sees its announcement, so its acceleration and reveal play outside.
  if (flight && advancing) {
    setQuote(null)
    setFlight(null)
    setPhase('outside')
    setNear(false)
    setFocus(-1)
  }
  if (quote && !live.has(quote)) setQuote(null)
  if (selected && !live.has(selected)) setFocus(-1)
  return {
    flight,
    phase,
    // False with no flight; flips once per direction at the handoff distance (CONSOL-22).
    near: !!flight && near,
    focus,
    selected: selected ? byId[selected]?.name : undefined,
    hovered: hoveredId && live.has(hoveredId) ? byId[hoveredId]?.name : undefined,
    quote: quote && live.has(quote) ? quote : null,
    memories,
    instances,
    count,
    enter,
    leave,
    frame,
    close,
    pick,
    hover,
    select,
    travel,
  }
}
