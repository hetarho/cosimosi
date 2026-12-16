import { DUST_LIFT, DUST_SEAT, DUST_SETTLED_CORE_ALPHA } from '@cosimosi/3d-renderer'
import { MAX_SHOWCASE_EMOTIONS, showcaseEmotions } from '@cosimosi/emotion'
import { contrastRatio, dustRegistry, relativeLuminance, tokens } from '@cosimosi/ui'
import { describe, expect, it } from 'vitest'

// The renderer and the design system meet only here (ARCH-54): the seat and lift constants the
// pass exports are judged against the palette the registry hands it and the theme's shadow steps.

type Rgb = readonly [number, number, number]

/** `#rrggbb` → 0..1 channels in the display encoding, which is what the pass blends in. */
const channels = (hex: string): Rgb => {
  const value = parseInt(hex.replace('#', ''), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}
const toHex = (c: Rgb) =>
  `#${c
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
const over = (top: Rgb, alpha: number, ground: Rgb): Rgb =>
  [0, 1, 2].map((i) => alpha * top[i]! + (1 - alpha) * ground[i]!) as unknown as Rgb

/** WCAG 1.4.11: the non-text contrast a control's edge needs. */
const NON_TEXT = 3

describe('dust seam contrast over the brightest sky', () => {
  const palette = dustRegistry.palette()
  const tones: Record<string, string | undefined> = {
    primary: palette.dust[0],
    secondary: palette.secondary,
    tertiary: palette.tertiary,
    neutral: palette.neutral,
    danger: palette.danger,
    warning: palette.warning,
    success: palette.success,
  }
  const sky = showcaseEmotions(MAX_SHOWCASE_EMOTIONS)
    .map((slice) => slice.color)
    .sort((a, b) => relativeLuminance(b) - relativeLuminance(a))[0]!
  const grounds = { sky, black: '#000000' }
  const core = DUST_SETTLED_CORE_ALPHA
  const seat = DUST_SEAT.alpha
  const depth = channels(palette.depth)

  it('seats every role tone so its edge reads 3:1, and its core 3:1 against the seat', () => {
    const rows: string[] = []
    for (const [groundName, groundHex] of Object.entries(grounds)) {
      const ground = channels(groundHex)
      for (const [tone, hex] of Object.entries(tones)) {
        expect(hex, tone).toBeDefined()
        const tint = channels(hex!)
        // The shader's composite: the core over its seat, both over the ground.
        const ring = toHex(over(depth, seat, ground))
        const seated = toHex(over(tint, core, over(depth, seat, ground)))
        const unseated = toHex(over(tint, core, ground))
        const coreOnGround = contrastRatio(seated, groundHex)
        const ringOnGround = contrastRatio(ring, groundHex)
        const coreOnSeat = contrastRatio(seated, ring)
        rows.push(
          `${groundName} ${tone}: unseated ${contrastRatio(unseated, groundHex).toFixed(2)} · ` +
            `seated core ${coreOnGround.toFixed(2)} · ring ${ringOnGround.toFixed(2)} · ` +
            `core/seat ${coreOnSeat.toFixed(2)}`,
        )
        const label = `${groundName} ${tone}`
        expect(Math.max(coreOnGround, ringOnGround), label).toBeGreaterThanOrEqual(NON_TEXT)
        expect(coreOnSeat, label).toBeGreaterThanOrEqual(NON_TEXT)
      }
    }
    console.info(
      `seam contrast (core alpha ${core.toFixed(3)}, seat ${seat}, sky ${sky}):\n${rows.join('\n')}`,
    )
  })

  it('casts the lift the theme shadow tokens describe, step for step', () => {
    for (const step of ['sm', 'md', 'lg'] as const) {
      const token = tokens.shadow[step]
      const geometry = /^0 (\d+)px (\d+)px color-mix\(in oklab, var\(--color-depth\) (\d+)%/.exec(
        token,
      )
      expect(geometry, step).not.toBeNull()
      const [, y, blur, share] = geometry!.map(Number)
      expect(DUST_LIFT[step], step).toEqual({ y, blur, alpha: share! / 100 })
    }
  })
})
