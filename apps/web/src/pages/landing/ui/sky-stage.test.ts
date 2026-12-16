import { describe, expect, it } from 'vitest'

import { choiceSlot } from './sky-stage.ts'

describe('the sky stage', () => {
  it.each([
    [320, 568],
    [360, 640],
    [390, 844],
    [568, 320],
    [812, 375],
    [768, 1024],
    [1280, 720],
    [2560, 1440],
  ])('fits the sky targets between header and caption at %i × %i', (width, height) => {
    // The CSS target includes the light, name and optional mood. Allow three lines underneath.
    const targetWidth = Math.min(width * 0.31, 224)
    const light = Math.max(48, Math.min(64, Math.min(width, height) * 0.07))
    const lineHeight = Math.max(14, Math.min(18, 0.013 * width)) * 1.45
    const caption = Math.max(208, height * 0.4)
    for (const count of [2, 3]) {
      let lastRight = 0
      for (let i = 0; i < count; i++) {
        const { at } = choiceSlot({ width, height }, i, count)
        const x = (at[0] / 100) * width
        const y = (at[1] / 100) * height
        expect(x - targetWidth / 2).toBeGreaterThan(lastRight)
        lastRight = x + targetWidth / 2
        expect(lastRight).toBeLessThan(width)
        expect(y - light / 2).toBeGreaterThan(64)
        expect(y + light / 2 + lineHeight * 3).toBeLessThan(caption)
      }
    }
  })
})
