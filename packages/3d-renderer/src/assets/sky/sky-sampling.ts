import { skySampleDirections, type SkyAnchor } from './sky-domain.ts'

// The measurements a sky recipe is finished against (VIS-53), taken on plain numbers over a fixed set
// of sphere directions instead of on a rendered frame. A recipe's pure profile maps a direction and a
// time to the colour it paints; these functions read a sample of that profile.

export type SkyRgb = readonly [number, number, number]

/** A recipe's colour at a direction and a sky time, on plain numbers. */
export type SkyProfile = (dir: SkyAnchor, seconds: number) => SkyRgb

/** The fixed direction set every recipe is measured over. */
export const SKY_SAMPLE_DIRECTIONS: readonly SkyAnchor[] = skySampleDirections(4096)

/** Relative luminance of an sRGB-coded colour, read as the sky's own output (Rec. 709 weights). */
export function skyLuminance([r, g, b]: SkyRgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Hue angle in [0, 1) and chroma of a colour; chroma 0 has no hue. */
export function skyHue([r, g, b]: SkyRgb): { hue: number; chroma: number } {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const chroma = max - min
  if (chroma <= 1e-9) return { hue: 0, chroma: 0 }
  let h: number
  if (max === r) h = ((g - b) / chroma) % 6
  else if (max === g) h = (b - r) / chroma + 2
  else h = (r - g) / chroma + 4
  return { hue: (((h / 6) % 1) + 1) % 1, chroma }
}

/** Sample a profile over a direction set at one time. */
export function sampleSky(
  profile: SkyProfile,
  seconds = 0,
  dirs: readonly SkyAnchor[] = SKY_SAMPLE_DIRECTIONS,
): SkyRgb[] {
  return dirs.map((dir) => profile(dir, seconds))
}

/** Share of directions whose light rises over the night by more than `threshold` (luminance). */
export function skyCoverage(colors: readonly SkyRgb[], threshold = 0.02): number {
  if (colors.length === 0) return 0
  return colors.filter((c) => skyLuminance(c) > threshold).length / colors.length
}

/** The brightest channel anywhere in the sample — what the headroom ceiling bounds. */
export function skyPeak(colors: readonly SkyRgb[]): number {
  let peak = 0
  for (const c of colors) peak = Math.max(peak, c[0], c[1], c[2])
  return peak
}

/**
 * How widely the lit sky spreads around the hue circle: one minus the chroma-weighted mean resultant
 * length of the hue angles, in [0, 1]. 0 is a single hue everywhere; higher values mean several
 * feelings are actually seen.
 */
export function skyHueSpread(colors: readonly SkyRgb[]): number {
  let x = 0
  let y = 0
  let total = 0
  for (const c of colors) {
    const { hue, chroma } = skyHue(c)
    if (chroma <= 0) continue
    x += Math.cos(hue * 2 * Math.PI) * chroma
    y += Math.sin(hue * 2 * Math.PI) * chroma
    total += chroma
  }
  if (total <= 0) return 0
  return 1 - Math.hypot(x, y) / total
}

/** Luminance per direction, rescaled to [0, 1] by its own peak — the structure a recipe draws,
 *  independent of how bright it draws it. */
export function skyStructure(colors: readonly SkyRgb[]): number[] {
  const luma = colors.map(skyLuminance)
  const peak = Math.max(...luma, 1e-9)
  return luma.map((value) => value / peak)
}

/**
 * How different two recipes look over the same directions: one minus the Pearson correlation of their
 * structures, in [0, 2]. 0 is the same pattern at any brightness; 1 is unrelated patterns.
 */
export function skyDistinctness(a: readonly SkyRgb[], b: readonly SkyRgb[]): number {
  const sa = skyStructure(a)
  const sb = skyStructure(b)
  const n = Math.min(sa.length, sb.length)
  if (n === 0) return 0
  const mean = (s: number[]) => s.slice(0, n).reduce((sum, v) => sum + v, 0) / n
  const ma = mean(sa)
  const mb = mean(sb)
  let cov = 0
  let va = 0
  let vb = 0
  for (let i = 0; i < n; i++) {
    const da = sa[i] - ma
    const db = sb[i] - mb
    cov += da * db
    va += da * da
    vb += db * db
  }
  if (va <= 1e-12 || vb <= 1e-12) return va <= 1e-12 && vb <= 1e-12 ? 0 : 1
  return 1 - cov / Math.sqrt(va * vb)
}

/** Mean absolute change of the structure between two samples of one recipe — its motion over the
 *  interval between them. */
export function skyMotion(before: readonly SkyRgb[], after: readonly SkyRgb[]): number {
  const n = Math.min(before.length, after.length)
  if (n === 0) return 0
  let sum = 0
  for (let i = 0; i < n; i++) sum += Math.abs(skyLuminance(after[i]) - skyLuminance(before[i]))
  return sum / n
}
