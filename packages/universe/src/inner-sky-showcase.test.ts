import { describe, expect, it } from 'vitest'

import { moodColor } from '@cosimosi/emotion'

import { innerSkyDirection, azimuthOf, elevationOf, innerSkyInstances } from './inner-sky.ts'
import { INNER_SKY_SHOWCASE_ROWS, innerSkyShowcaseScene } from './inner-sky-showcase.ts'

// The bench fixture is only useful if it is the wireframes' sixteen memories, each with a gist, laid
// out by the seeded sim the same way on every run, with an inner sky that is actually explorable.

// The wireframes' colour groups (spectrum.html), as the hex families the shipped palette uses.
const GROUP_OF: Record<string, 'gold' | 'sky' | 'pink' | 'violet' | 'mint'> = {
  '강변 산책': 'gold',
  '마지막 수업': 'gold',
  '토요일 아침': 'gold',
  '햇빛 드는 창가': 'gold',
  '새벽 기차': 'sky',
  '여름 바다': 'sky',
  수영장: 'sky',
  '첫 연주': 'pink',
  '늦은 저녁': 'pink',
  '겨울 골목': 'pink',
  '오래된 책방': 'violet',
  '친구의 편지': 'violet',
  '자취 첫날': 'violet',
  '이사 전날': 'violet',
  '빗속의 정류장': 'mint',
  등산길: 'mint',
}
const GROUP_MOODS = {
  gold: ['JOY', 'GRATITUDE'],
  sky: ['SAD', 'TIRED'],
  pink: ['LOVE'],
  violet: ['FEAR', 'EMPTINESS'],
  mint: ['CALM', 'RELIEF'],
} as const

describe('inner sky showcase', () => {
  const scene = innerSkyShowcaseScene()

  it('carries the sixteen wireframe memories, each with a published gist and a quote', () => {
    expect(scene.memories).toHaveLength(16)
    expect(innerSkyInstances(scene.memories)).toHaveLength(16)
    for (const row of INNER_SKY_SHOWCASE_ROWS) {
      expect([4, 7, 10]).toContain(row.twinkleCost)
      expect(row.gistText.length).toBeGreaterThan(0)
    }
  })

  it('gives each memory a mood whose shipped colour sits in its wireframe colour group', () => {
    for (const row of INNER_SKY_SHOWCASE_ROWS) {
      const group = GROUP_OF[row.title]
      expect(group, row.title).toBeDefined()
      expect(GROUP_MOODS[group!] as readonly string[]).toContain(row.mood)
      expect(moodColor(row.mood)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('lays the universe out the same way every run (VIS-16)', () => {
    expect([...innerSkyShowcaseScene().positions]).toEqual([...scene.positions])
  })

  it('spreads the inner sky all the way round, with no two stars on top of each other', () => {
    const direction = new Float32Array(3)
    const points = scene.memories.map((memory) => {
      innerSkyDirection(scene.positions, scene.memoryIndexById[memory.id], [0, 0, 0], direction)
      return [azimuthOf(direction[0]!, direction[1]!), elevationOf(direction[2]!)] as const
    })
    let closest = Number.POSITIVE_INFINITY
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i]!
        const b = points[j]!
        const azimuth = Math.abs(((a[0] - b[0] + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
        closest = Math.min(closest, Math.hypot(azimuth, a[1] - b[1]))
      }
    // Four degrees apart is about 44 px on a desktop inside view.
    expect(closest).toBeGreaterThan((4 * Math.PI) / 180)
    const quarters = new Set(
      points.map(([azimuth]) => Math.floor((azimuth + Math.PI) / (Math.PI / 2))),
    )
    expect(quarters.size).toBe(4)
  })
})
