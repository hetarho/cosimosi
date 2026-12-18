import { describe, expect, it } from 'vitest'

import { flightGroups, flightMemories } from './flight-memories.ts'

describe('flight bench memories', () => {
  it('fits the layout in consecutive groups with a shared pair of cues and varied details', () => {
    expect(flightGroups).toHaveLength(12)
    expect(new Set(flightGroups).size).toBe(12)
    expect(flightMemories).toHaveLength(384)
    for (const group of flightGroups.keys()) {
      const stars = flightMemories.slice(group * 32, (group + 1) * 32)
      expect(stars.every((star) => star.group === group)).toBe(true)
      expect(new Set(stars.map((star) => star.cues.slice(0, 2).join('/'))).size).toBe(1)
      expect(new Set(stars.map((star) => star.cues[2])).size).toBeGreaterThanOrEqual(8)
      expect(new Set(stars.map((star) => star.hue))).toEqual(new Set([0, 1, 2, 3, 4]))
      expect(stars.filter((star) => star.hue === group % 5).length).toBeGreaterThanOrEqual(23)
    }
  })

  it('has distinct readable titles and complete Korean gists for every selectable star', () => {
    expect(new Set(flightMemories.map((star) => star.title)).size).toBe(384)
    expect(new Set(flightMemories.map((star) => star.gist)).size).toBe(384)
    for (const star of flightMemories) {
      expect(star.title).toMatch(/^[가-힣 ]{1,10}$/u)
      expect(star.gist).toMatch(/^[가-힣 ,]+[.]$/u)
      expect([4, 7, 10]).toContain(star.price)
      expect(new Set(star.cues).size).toBe(3)
    }
  })

  it('preserves the original sixteen quotes and colour families across the two variants', () => {
    const originals = [
      ['강변 산책', 7, 0],
      ['새벽 기차', 10, 1],
      ['오래된 책방', 4, 3],
      ['첫 연주', 7, 2],
      ['빗속의 정류장', 4, 4],
      ['친구의 편지', 7, 3],
      ['늦은 저녁', 10, 2],
      ['마지막 수업', 4, 0],
      ['여름 바다', 7, 1],
      ['토요일 아침', 4, 0],
      ['등산길', 10, 4],
      ['자취 첫날', 7, 3],
      ['겨울 골목', 4, 2],
      ['햇빛 드는 창가', 10, 0],
      ['수영장', 7, 1],
      ['이사 전날', 4, 3],
    ] as const
    for (const [title, price, hue] of originals) {
      expect(flightMemories.find((star) => star.title === title)).toMatchObject({ price, hue })
    }
    expect(flightMemories[0]).toMatchObject({
      title: '강변 산책',
      gist: '엄마와 나란히 걸으면 말이 없어도 마음이 편해진다.',
    })
  })
})
