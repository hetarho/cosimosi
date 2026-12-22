import { COORDINATE_STRIDE } from '@cosimosi/3d-renderer'
import { VALUES } from '@cosimosi/config'

export interface StarAppearance {
  readonly progress: Map<string, number>
  hydrated: boolean
  ids: readonly string[]
  active: boolean
}

export function createStarAppearance(): StarAppearance {
  return { progress: new Map(), hydrated: false, ids: [], active: false }
}

/** Existing memories hydrate at full size; only births after that commit emerge. */
export function reconcileStarAppearance(
  state: StarAppearance,
  ids: readonly string[],
  targets: ArrayLike<number>,
  scales: Float32Array,
  reducedMotion: boolean,
  birthIds?: ReadonlySet<string>,
): void {
  const alive = new Set(ids)
  for (const id of state.progress.keys()) if (!alive.has(id)) state.progress.delete(id)
  state.ids = ids
  state.active = false
  let birthIndex = 0
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!
    let progress = state.progress.get(id)
    if (reducedMotion || !state.hydrated) progress = 1
    else if (progress === undefined) {
      progress = birthIds && !birthIds.has(id) ? 1 : -Math.min(birthIndex++ * 0.06, 0.18)
    }
    state.progress.set(id, progress)
    state.active ||= progress < 1
    scales[i] = (targets[i] ?? 0) * envelope(progress)
  }
  state.hydrated = true
}

/**
 * How many leading slots of `[0, count)` the layer can draw: slot `i` has a coordinate when
 * `(firstNodeIndex + i) * COORDINATE_STRIDE` and its last component fall inside the buffer — the
 * rule `instance-compose.ts` draws by. A missing buffer counts as length 0.
 */
export function drawableStarSlots(
  bufferLength: number | undefined,
  firstNodeIndex: number,
  count: number,
): number {
  if (count <= 0 || firstNodeIndex < 0) return 0
  // Slot n is drawable while n * STRIDE + 2 < length, so slots [0, ceil((length - 2) / STRIDE)) are.
  const slots = Math.ceil(((bufferLength ?? 0) - 2) / COORDINATE_STRIDE)
  return Math.max(0, Math.min(count, slots - firstNodeIndex))
}

/**
 * Steps each drawable entry's ease. An entry at or beyond `drawableCount` has no coordinate yet, so
 * it waits: its progress and scale hold and it keeps the state active. Returns true only when an
 * entry inside the count was still easing.
 */
export function advanceStarAppearance(
  state: StarAppearance,
  deltaSeconds: number,
  targets: ArrayLike<number>,
  scales: Float32Array,
  paused = false,
  drawableCount = Number.POSITIVE_INFINITY,
): boolean {
  if (!state.active || paused) return false
  const step =
    Math.max(0, Math.min(deltaSeconds, VALUES.rendering.awakenMaxStepS)) /
    VALUES.rendering.awakenDurationS
  let moved = false
  state.active = false
  for (let i = 0; i < state.ids.length; i++) {
    const id = state.ids[i]!
    const before = state.progress.get(id) ?? 1
    if (i >= drawableCount) {
      state.active ||= before < 1
      continue
    }
    moved ||= before < 1
    const progress = Math.min(1, before + step)
    state.progress.set(id, progress)
    state.active ||= progress < 1
    scales[i] = (targets[i] ?? 0) * envelope(progress)
  }
  return moved
}

function envelope(progress: number): number {
  const t = Math.max(0, Math.min(1, progress))
  return t * t * (3 - 2 * t)
}
