import { VALUES } from '@cosimosi/config'
import { colorToOkLch, type Color } from '@cosimosi/emotion'

// The five families of light a viewer can remember a star by — gold, sky, pink, violet and mint —
// as a reading of the colour a star ALREADY wears. A family is never a channel: nothing is painted
// with it, no star changes colour to join one, and the anchors below are only the hues each family
// is measured from. Because the reading runs on the worn colour (`moodColor`, the one palette seam),
// a viewer who picks their own mood colours sees the families follow them.
//
// Prototype vocabulary (one-universe, variant c): `hue-family` needs a UL-25 row before it ships.

/** Each family's anchor hue, taken from the one-universe spectrum wireframe. Measured, never drawn. */
export const HUE_FAMILIES = [
  { key: 'gold', anchor: '#ffc584' },
  { key: 'sky', anchor: '#8bdfff' },
  { key: 'pink', anchor: '#ff9bb6' },
  { key: 'violet', anchor: '#bda1ff' },
  { key: 'mint', anchor: '#87f4d1' },
] as const satisfies readonly { readonly key: string; readonly anchor: Color }[]

export type HueFamilyKey = (typeof HUE_FAMILIES)[number]['key']

const ANCHOR_HUES: readonly number[] = HUE_FAMILIES.map((family) => colorToOkLch(family.anchor).h)

/** Circular distance between two hue angles, in degrees. */
function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/**
 * The family a worn colour belongs to: the nearest anchor by OkLCH hue. A colour too close to grey
 * to have a hue (the palette's own near-neutral bound) belongs to none, and is reached only through
 * "all stars".
 */
export function hueFamilyOf(color: Color): HueFamilyKey | null {
  const { c, h } = colorToOkLch(color)
  if (!Number.isFinite(h) || c <= VALUES.palette.nearNeutralChromaMax) return null
  let best = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < ANCHOR_HUES.length; i++) {
    const distance = hueDistance(h, ANCHOR_HUES[i] ?? 0)
    if (distance < bestDistance) {
      bestDistance = distance
      best = i
    }
  }
  return HUE_FAMILIES[best]?.key ?? null
}
