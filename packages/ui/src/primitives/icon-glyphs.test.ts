import { expect, it } from 'vitest'
import { ICON_STROKE_WIDTH, iconGlyphs } from './icon-glyphs.ts'

const innerSkyGlyphs = {
  moveForward: iconGlyphs.moveForward,
  moveBack: iconGlyphs.moveBack,
  moveLeft: iconGlyphs.moveLeft,
  moveRight: iconGlyphs.moveRight,
  moveUp: iconGlyphs.moveUp,
  moveDown: iconGlyphs.moveDown,
  previousStar: iconGlyphs.previousStar,
  nextStar: iconGlyphs.nextStar,
  arrival: iconGlyphs.arrival,
  innerSky: iconGlyphs.innerSky,
  leaveInnerSky: iconGlyphs.leaveInnerSky,
}

const arity = { M: 2, L: 2, C: 6, Z: 0 }

function parsePath(path: string) {
  const tokens = path
    .replace(/[MLCZ]/g, ' $& ')
    .trim()
    .split(/\s+/)
  const segments = []
  let hasOpenSubpath = false
  for (let i = 0; i < tokens.length;) {
    const command = tokens[i++]
    if (!Object.hasOwn(arity, command)) throw new Error('Unexpected path command: ' + command)
    const size = arity[command as keyof typeof arity]
    const coordinates = tokens.slice(i, i + size)
    expect(coordinates).toHaveLength(size)
    for (const coordinate of coordinates) expect(coordinate).toMatch(/^-?\d+(?:\.\d+)?$/)
    if (command !== 'M') expect(hasOpenSubpath).toBe(true)
    hasOpenSubpath = command !== 'Z'
    segments.push({ command, points: coordinates.map(Number) })
    i += size
  }
  expect(segments.some(({ command }) => command === 'L' || command === 'C')).toBe(true)
  return segments
}

it.each(Object.entries(innerSkyGlyphs))(
  '%s keeps its rounded stroke inside the grid margin',
  (_, glyph) => {
    const margin = 1.5 + ICON_STROKE_WIDTH / 2
    // Cubic curves stay inside the convex hull of their endpoints and control points.
    for (const { points } of parsePath(glyph.path)) {
      for (const point of points) {
        expect(point).toBeGreaterThanOrEqual(margin)
        expect(point).toBeLessThanOrEqual(24 - margin)
      }
    }
    expect(glyph).not.toHaveProperty('filled')
  },
)

it('gives each inner-sky glyph a distinct path in the catalog', () => {
  const paths = Object.values(iconGlyphs).map(({ path }) => path)
  for (const { path } of Object.values(innerSkyGlyphs)) {
    expect(paths.filter((candidate) => candidate === path)).toHaveLength(1)
  }
})

it.each([
  ['moveLeft', 'moveRight'],
  ['previousStar', 'nextStar'],
] as const)('%s mirrors %s about x = 12', (left, right) => {
  const reflected = parsePath(iconGlyphs[left].path).map(({ command, points }) => ({
    command,
    points: points.map((point, index) => (index % 2 === 0 ? 24 - point : point)),
  }))
  expect(parsePath(iconGlyphs[right].path)).toEqual(reflected)
})
