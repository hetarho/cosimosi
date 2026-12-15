import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import * as renderer from '@cosimosi/3d-renderer'
import { defaultThemeKey, themes } from '@cosimosi/ui'

// `?raw`: the copy is judged as written, comments included.
import copySource from '../lib/showcase-copy.ts?raw'
import { SHOWCASE_SECTION_IDS } from '../lib/showcase-sections.ts'
import { DesignShowcasePage } from './DesignShowcasePage.tsx'

/**
 * The showcase's job is coverage: a review can only catch what is on the page. These pin the two
 * ways it silently stops covering things — a sidebar entry pointing at a section nobody renders,
 * and a page that has stopped reading the theme registry and started restating it.
 */
describe('design showcase', () => {
  const html = renderToString(createElement(DesignShowcasePage))

  it('renders every section its sidebar links to', () => {
    const missing = SHOWCASE_SECTION_IDS.filter((id) => !html.includes(`id="${id}"`))
    expect(missing).toEqual([])
  })

  it('mounts all fourteen previews parked until their own boxes report visibility', () => {
    // Server rendering runs no effects, so a supported observer has yet to report a single box.
    vi.stubGlobal('IntersectionObserver', class {})
    const canvas = vi.spyOn(renderer, 'UniverseCanvas')
    try {
      renderToString(createElement(DesignShowcasePage))
      expect(canvas.mock.calls).toHaveLength(14)
      for (const [props] of canvas.mock.calls) expect(props.active).toBe(false)
    } finally {
      canvas.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('shows the dust specimens in both forms in the Primitives, States and Patterns panels', () => {
    // One canvas-form and one css-form column per panel: primitives, the states row, the patterns row.
    expect(html.match(/data-dust-form="canvas"/g)).toHaveLength(3)
    expect(html.match(/data-dust-form="css"/g)).toHaveLength(3)
  })

  it('carries no glass vocabulary in the review copy', () => {
    expect(copySource).not.toMatch(/glass/i)
  })

  it('names the active theme from the registry rather than a literal', () => {
    expect(html).toContain(themes[defaultThemeKey].label)
    expect(html).toContain(themes[defaultThemeKey].blurb)
  })

  it('shows every colour role of the active theme, so a new role cannot go unreviewed', () => {
    const roles = Object.keys(themes[defaultThemeKey].palette)
    const unshown = roles.filter((role) => !html.includes(`var(--color-${role})`))
    expect(unshown).toEqual([])
  })
})
