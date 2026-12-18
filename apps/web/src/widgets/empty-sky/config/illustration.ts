import type { Mood } from '@cosimosi/emotion'

/**
 * The empty sky's authored ramp — invented moods in invented proportions, never anyone's data.
 *
 * Presentation content, like a theme table: it is here rather than in the tuning values because
 * there is no right answer to converge on. What it has to be is *representative* — a spread of
 * ordinary feelings in unequal amounts, so the empty sky reads as a lived-in one rather than a
 * gradient someone picked.
 *
 * Eight of them rather than a handful, because a feeling's weight buys it AREA in the ramp: the more
 * feelings the ramp carries, the more distinct places the sky is divided into, and the more of the
 * palette drifts past a visitor who only stays a moment.
 *
 * The mix is chosen for the BRAND, not for a story: the moods whose canonical colours sit nearest
 * the design system's primary (lavender, hue 298 — FEAR's violet, EMPTINESS's violet-grey, STRESS's
 * magenta, SAD's blue) carry most of the ramp, and the ones nearest the secondary (chartreuse, hue
 * 122 — RELIEF's spring green, CALM's teal) are the accent. The public surfaces' sky is the
 * product's own palette wearing the product's own material. Mood names never render here — only
 * their colours do.
 */
export const EMPTY_SKY_MOODS = [
  'FEAR',
  'EMPTINESS',
  'STRESS',
  'SAD',
  'RELIEF',
  'CALM',
  'LOVE',
  'TIRED',
] as const satisfies readonly Mood[]

/**
 * The weight each mood holds in the ramp: the primary-adjacent violets lead (12 of 20 shares), the
 * secondary-adjacent greens answer them (4 of 20), and rose and dusty blue keep the wash from
 * reading as a two-colour gradient. None is tiny — a feeling given a sliver of the ramp is a colour
 * the fold smears away before anyone can name it.
 */
export const EMPTY_SKY_WEIGHTS: Readonly<Record<(typeof EMPTY_SKY_MOODS)[number], number>> = {
  FEAR: 5,
  EMPTINESS: 4,
  STRESS: 2,
  SAD: 1,
  RELIEF: 2,
  CALM: 2,
  LOVE: 2,
  TIRED: 2,
}

/**
 * The public pace: how much faster than the product's own sky this one runs, the sky's seconds
 * uniform multiplied.
 *
 * The product's pace is tuned for a place you live in, where the sky moving is something you notice
 * over a session. A public surface has one: a visitor is here for a few seconds, and at 1x the wash
 * is a still image to them. The public pace is the ONLY thing the public surfaces accelerate (this
 * rate and the latent web's twinkle pace below, two halves of one pace), and it accelerates a
 * drift, not a mechanic: nothing about a memory, a strength or a decay is read from either number.
 */
export const EMPTY_SKY_RATE = 2.5

/**
 * The other half of the public pace: how fast the latent web's dust sparks, as a multiple of the
 * product's own twinkle clock. The web's grains never move (the tissue is one seeded, static
 * placement), so its whole life at the door is the twinkle; at 1x it reads as a still print to a
 * visitor who stays a few seconds, at this multiple the sparks are visibly running while each grain
 * still breathes rather than flickers. The universe never wears it.
 */
export const EMPTY_SKY_DUST_TWINKLE_RATE = 3

/**
 * The floors the public pace is held to, so a later change cannot quietly slow the door back to a
 * still image. Each is checked against the pace above by `illustration.test.ts`.
 *
 * - `washTurn`: radians per real second the wash turns past the frame centre (the default sky's own
 *   spin, times `EMPTY_SKY_RATE`, times the sine between its axis and the view). At the floor a
 *   wash feature crosses a tenth of a 55 degree frame in under two seconds: seen at once, read over.
 * - `dustTwinkle`: the least multiple of the product's twinkle clock, so the fastest grains of the
 *   web spark more than once a second at the door.
 *
 * `washTurnCeiling` keeps the wash slow enough to read over: past it the sky starts to pan.
 */
export const EMPTY_SKY_PACE_FLOOR = {
  washTurn: 0.06,
  washTurnCeiling: 0.2,
  dustTwinkle: 2.5,
} as const

// The palette guide needs its authored mood territories even when the personal default changes.
export const EMPTY_SKY_EFFECT = 'grainient'
