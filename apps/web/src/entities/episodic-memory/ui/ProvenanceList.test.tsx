import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'

import type { ProvenanceEntry } from '@cosimosi/memory'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { ProvenanceList } from './ProvenanceList.tsx'

const entries: ProvenanceEntry[] = [
  { kind: 'created', source: 'original', universeTime: '2026-06-01' },
  { kind: 'reconsolidated', source: 'user', universeTime: '2026-06-20' },
]

// A4 [R8a][D1]: the 변천사 list renders each entry with kind + source labels, in the order the read
// returns; distortion is NOT separately flagged. The mobile fork asserts the same in its own test.
describe('ProvenanceList', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
  })

  it('renders time-ordered entries with kind and source labels', () => {
    const html = renderToString(
      createElement(ProvenanceList, { entries, status: 'success', onRetry: () => undefined }),
    )
    expect(html).toContain(m.star_provenance_kind_created())
    expect(html).toContain(m.star_provenance_source_original())
    expect(html).toContain('2026-06-01')
    expect(html).toContain(m.star_provenance_kind_reconsolidated())
    expect(html).toContain(m.star_provenance_source_user())
    expect(html).toContain('2026-06-20')
    // The created baseline appears before the later reconsolidation (the read's order is preserved).
    expect(html.indexOf('2026-06-01')).toBeLessThan(html.indexOf('2026-06-20'))
  })

  it('renders no entry text even when an entry object still carries one', () => {
    const leaky = [
      { kind: 'created', source: 'original', universeTime: '2026-06-01', text: 'leaked words' },
    ] as unknown as ProvenanceEntry[]
    const html = renderToString(
      createElement(ProvenanceList, {
        entries: leaky,
        status: 'success',
        onRetry: () => undefined,
      }),
    )
    expect(html).not.toContain('leaked words')
  })

  it('shows the empty note when the history has no entries', () => {
    const html = renderToString(
      createElement(ProvenanceList, {
        entries: [],
        status: 'success',
        onRetry: () => undefined,
      }),
    )
    expect(html).toContain(m.star_provenance_empty())
  })

  it('shows the loading note while the read is in flight', () => {
    const html = renderToString(
      createElement(ProvenanceList, {
        entries: [],
        status: 'loading',
        onRetry: () => undefined,
      }),
    )
    expect(html).toContain(m.star_provenance_loading())
  })

  it('renders transport failure as retryable error, never as empty history', () => {
    const html = renderToString(
      createElement(ProvenanceList, {
        entries: [],
        status: 'error',
        onRetry: () => undefined,
      }),
    )

    expect(html).toContain(m.star_provenance_error())
    expect(html).toContain(m.common_retry())
    expect(html).not.toContain(m.star_provenance_empty())
  })

  it('distinguishes an in-flight retry from an initial load and an error', () => {
    const html = renderToString(
      createElement(ProvenanceList, {
        entries: [],
        status: 'retrying',
        onRetry: () => undefined,
      }),
    )

    expect(html).toContain(m.star_provenance_retrying())
    expect(html).not.toContain(m.star_provenance_error())
    expect(html).not.toContain(m.star_provenance_empty())
  })
})
