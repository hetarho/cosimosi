/** A single projection for the canvas, poster and the visible target, in % of the full sky. */
export interface StagedSlot {
  readonly at: readonly [left: number, top: number]
  readonly depth: number
}

export interface StageSize {
  readonly width: number
  readonly height: number
}

// Leave the middle of the sky to the choices. Background memories keep their places until
// one comes forward for recall. Depth puts the rest well behind the subjects.
const EARLIER: readonly StagedSlot[] = [
  { at: [10, 18], depth: 62 },
  { at: [90, 16], depth: 60 },
  { at: [8, 62], depth: 58 },
  { at: [92, 66], depth: 64 },
  { at: [55, 10], depth: 66 },
]

/** Fit three labels across a phone and keep the outer stars within reach on a wide display.
 * The caption starts at 40% (at least 208px high on short displays). Leave space for the
 * lockup above and for three lines below each star. */
export function choiceSlot(size: StageSize, index: number, count: number): StagedSlot {
  const { width, height } = size
  const column = index - (count - 1) / 2
  const stride = count === 2 ? Math.min(width * 0.44, 390) : Math.min(width * 0.32, 254)
  const x = 50 + (column * stride * 100) / width
  const row = count === 3 && index === 1 ? 0.21 : 0.25
  const y = Math.max(106, Math.min(height * row, Math.max(208, height * 0.4) - 102))
  return { at: [x, (y * 100) / height], depth: 46 }
}

export function memorySlot(
  size: StageSize,
  index: number,
  earlierCount: number,
  newCount: number,
  touched: number | null,
  found: number | undefined,
): StagedSlot {
  if (index === touched) return choiceSlot(size, 0, 3)
  if (index === found) return choiceSlot(size, 2, 3)
  if (index < earlierCount) return EARLIER[index % EARLIER.length]
  // The remaining scenes recede to the edges so the linked pair has the stage to itself.
  if (touched !== null) {
    return { at: [index < touched ? 4 : 96, 32 + (index - earlierCount) * 8], depth: 68 }
  }
  return choiceSlot(size, index - earlierCount, newCount)
}

export function percent(slot: StagedSlot) {
  return { left: `${slot.at[0]}%`, top: `${slot.at[1]}%` }
}
