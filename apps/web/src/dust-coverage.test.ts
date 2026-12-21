import { describe, expect, it } from 'vitest'

// UI-66 guard: no interactive element in the web app draws a border, ring or shadow of its own, and
// no element is a translucent pane (a rounded block on a see-through ground). A surface with a
// boundary wears the dust material through a `@cosimosi/ui` primitive; a stroke an app slice adds
// beside the primitive's seam, or a pane standing in for a panel, reads as two kinds of thing.
// ARCH-43: the scanner is proven to fire on a fixture in this same file, and the allowlist is proven
// to spare only what it names.
//
// `?raw` rather than `node:fs`: this app is typed for the browser, and the scan reads through the same
// bundler that resolves the tree.
const SOURCES = import.meta.glob(
  ['./**/*.tsx', '!./**/*.test.tsx', '!./**/.probe-*/**', '!./**/__boundary_probe_*/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

const INTERACTIVE_TAGS = new Set(['button', 'input', 'select', 'textarea'])
const INTERACTIVE_ROLE = /\brole\s*=\s*(?:"|'|\{\s*['"])(?:button|dialog|menu)\b/

// A utility that draws a boundary: `border`, `border-t`, `border-border`, `ring-2`, `shadow-md`, with
// any variant prefix. Group 1 is the variant chain, group 2 the utility.
const BOUNDARY_UTILITY =
  /(?<![\w-])((?:[\w[\]&:>*=.-]+:)*)(border(?:-[\w[\]#./%-]+)?|ring(?:-[\w[\]#./%-]+)?|shadow(?:-(?:sm|md|lg|xl|2xl|inner))?)(?![\w[\]-])/g

// A translucent ground: `bg-bg/40`, `bg-surface/80`, with any variant prefix. A rounded element
// wearing one is a pane floating over what is behind it.
const TRANSLUCENT_GROUND = /(?<![\w-])(?:[\w[\]&:>*=.-]+:)*bg-[a-z][\w-]*\/\d+(?![\w[\]-])/g
const ROUNDED = /(?<![\w-])(?:[\w[\]&:>*=.-]+:)*rounded(?:-[\w[\]./%-]+)?(?![\w[\]-])/
// Spared by rule (UI-66): a blurred dark vignette has no edge and is no pane, and an element that
// takes no pointer events is a mask over the scene, not a surface the viewer reads.
const SPARED_PANE =
  /(?<![\w-])(?:[\w[\]&:>*=.-]+:)*(?:blur(?:-[\w[\]./%-]+)?|pointer-events-none)(?![\w[\]-])/

// UI-66 exceptions the scanner understands without an allowlist line: the transparent border every
// control keeps for forced-colors (UI-44), the keyboard focus ring (UI-9), and a ring offset.
const isStructuralException = (variants: string, utility: string): boolean => {
  if (utility === 'border-transparent' || utility.startsWith('ring-offset')) return true
  if (/(^|:)(focus|focus-visible|focus-within):/.test(variants)) return utility.startsWith('ring')
  if (variants === '' && utility === 'ring-focus-ring') return true
  return false
}

// One reasoned exception: a violation is spared when its file matches and its opening tag contains
// `tag`. `reason` names the UI-66 exception or the task that still owns the surface.
interface Exception {
  readonly file: string
  readonly tag: string
  readonly reason: string
}

// Controls the dust material has no primitive for, or that no dust task owns. Each entry names its
// element by a fragment of its opening tag; one that stops matching fails the liveness test below, so
// a fixed surface must leave the list in the same change.
const EXCEPTIONS: readonly Exception[] = [
  {
    file: 'features/change-mood-colors/ui/MoodColorPicker.tsx',
    tag: 'className={SLIDER}',
    reason:
      'a native range input: the platform draws it, no primitive owns it, and its track IS the colour preview',
  },
  {
    file: 'pages/test/ui/ui-test-panel.tsx',
    tag: 'onClick={() => onPick(n)}',
    reason:
      '/test is platform wiring (UI-59) and sits outside every dust task inventory; finding raised',
  },
  {
    file: 'pages/test/ui/ui-test-panel.tsx',
    tag: 'onClick={() => onAdd(mood)}',
    reason:
      '/test is platform wiring (UI-59) and sits outside every dust task inventory; finding raised',
  },
  {
    file: 'pages/test/ui/ui-test-panel.tsx',
    tag: 'onClick={() => onSelect(entry.key)}',
    reason:
      '/test is platform wiring (UI-59) and sits outside every dust task inventory; finding raised',
  },
]

interface Violation {
  readonly file: string
  readonly line: number
  readonly tag: string
  readonly utilities: readonly string[]
}

// The opening tag starting at `start` (the `<`), through its closing `>`, honouring braces and quotes
// so an arrow `=>` or a comparison inside an attribute never ends it early.
const openingTag = (source: string, start: number): string => {
  let depth = 0
  let quote: string | null = null
  for (let i = start + 1; i < source.length; i++) {
    const c = source[i]!
    if (quote) {
      if (c === '\\' && quote !== '`') i++
      else if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0 && source[i - 1] !== '=') return source.slice(start, i + 1)
  }
  return source.slice(start)
}

// The expression of every `className={…}` in an opening tag, braces balanced so a template literal's
// `${…}` never ends it early.
const classNameExpressions = (tag: string): string[] => {
  const found: string[] = []
  for (const open of tag.matchAll(/className\s*=\s*\{/g)) {
    let depth = 1
    let i = open.index + open[0].length
    const from = i
    for (; i < tag.length && depth > 0; i++) {
      if (tag[i] === '{') depth++
      else if (tag[i] === '}') depth--
    }
    found.push(tag.slice(from, i - 1))
  }
  return found
}

// The text of each `const NAME = …;` an opening tag's `className` expression names, whether it is the
// whole expression (`className={BOX}`) or joined into one (`className={BOX + ' px-2'}`,
// `` className={`${BOX} px-2`} ``), so a class string kept beside the component is judged where it
// is worn.
const constantsReferenced = (source: string, tag: string): string => {
  const names = new Set(
    classNameExpressions(tag).flatMap((expression) =>
      [...expression.replace(/'[^']*'|"[^"]*"/g, ' ').matchAll(/[A-Za-z_]\w*/g)].map((m) => m[0]),
    ),
  )
  return [...names]
    .map((name) => {
      const at = source.search(new RegExp(`const\\s+${name}\\b`))
      if (at < 0) return ''
      const end = source.indexOf('\n\n', at)
      return source.slice(at, end < 0 ? undefined : end)
    })
    .join('\n')
}

const scanSource = (file: string, source: string): Violation[] => {
  const found: Violation[] = []
  for (const open of source.matchAll(/<([A-Za-z][A-Za-z0-9]*)(?=[\s/>])/g)) {
    const tag = openingTag(source, open.index)
    const interactive = INTERACTIVE_TAGS.has(open[1]!) || INTERACTIVE_ROLE.test(tag)
    // Comments inside the tag describe the control; only its class strings draw it.
    const worn = `${tag}\n${constantsReferenced(source, tag)}`
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/[^\n]*/g, '$1')
    const line = source.slice(0, open.index).split('\n').length
    // A pane: rounded and translucent, interactive or not, unless it is a vignette or a mask.
    if (ROUNDED.test(worn) && !SPARED_PANE.test(worn)) {
      const grounds = [...worn.matchAll(TRANSLUCENT_GROUND)].map((m) => m[0])
      if (grounds.length > 0) found.push({ file, line, tag, utilities: grounds })
    }
    if (!interactive) continue
    // A bare width (`border`, `border-2`, `border-t`) beside `border-transparent` is the forced-colors
    // seam, not a drawn edge.
    const seamOnly = /(?<![\w:-])border-transparent(?![\w-])/.test(worn)
    const utilities: string[] = []
    for (const m of worn.matchAll(BOUNDARY_UTILITY)) {
      const [, variants = '', utility = ''] = m
      if (isStructuralException(variants, utility)) continue
      if (seamOnly && variants === '' && /^border(-[trblxyse])?(-\d+)?$/.test(utility)) continue
      utilities.push(`${variants}${utility}`)
    }
    if (utilities.length === 0) continue
    found.push({ file, line, tag, utilities })
  }
  return found
}

const unspared = (violations: readonly Violation[], exceptions: readonly Exception[]) =>
  violations.filter(
    (v) => !exceptions.some((e) => v.file.endsWith(e.file) && v.tag.includes(e.tag)),
  )

const scanTree = (): Violation[] =>
  Object.entries(SOURCES).flatMap(([file, source]) => scanSource(file, source))

describe('dust coverage guard (UI-66)', () => {
  it('scans the whole web source tree', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100)
  })

  it('finds no interactive element with its own border, ring or shadow outside the exceptions', () => {
    const offenders = unspared(scanTree(), EXCEPTIONS).map(
      (v) => `${v.file}:${v.line} ${v.utilities.join(' ')}`,
    )
    expect(offenders).toEqual([])
  })

  it('keeps every exception live: each names a violation that still exists', () => {
    const violations = scanTree()
    const stale = EXCEPTIONS.filter(
      (e) => !violations.some((v) => v.file.endsWith(e.file) && v.tag.includes(e.tag)),
    ).map((e) => `${e.file} :: ${e.tag}`)
    expect(stale).toEqual([])
  })

  // The negative probe (ARCH-43): the rule fires on a fixture, and an allowlist line spares only the
  // element it names.
  describe('negative probe', () => {
    const fixture = (cls: string, tag = 'button') =>
      `export const X = () => <div><${tag} className="${cls}" /></div>\n`

    it.each([
      ['a bordered button', fixture('rounded border border-border px-2')],
      ['a ringed input', fixture('ring-2 ring-primary', 'input')],
      ['a shadowed select', fixture('shadow-md', 'select')],
      ['a bordered textarea', fixture('border-t', 'textarea')],
      ['a bordered role=button', '<div role="button" className="border border-border" />'],
      ['a bordered role=dialog', '<div role="dialog" className="shadow-lg" />'],
      ['a bordered role=menu', "<ul role='menu' className='border' />"],
      ['a variant-prefixed border', fixture('hover:border-text')],
      ['a translucent rounded pane', '<div className="rounded-xl bg-bg/40 p-6" />'],
      [
        'a variant-prefixed translucent pane',
        '<section className="sm:rounded-lg dark:bg-surface/80" />',
      ],
      ['a translucent pane on a primitive', '<Card className="rounded-xl bg-bg/40" />'],
      ['a conditional class string', "<button className={on ? 'border-primary' : 'text-text'} />"],
      [
        'a class held in a module constant',
        "const BOX = 'rounded border border-border'\n\nexport const X = () => <input className={BOX} />",
      ],
      [
        'the old pill constant joined into className',
        "const pill =\n  'flex items-center justify-center gap-2 rounded-full bg-bg/70 text-text backdrop-blur-md'\n\nexport const X = () => <button className={pill + ' px-4 py-2'} />",
      ],
      [
        'a pane built from a constant inside a template literal',
        "const PANE = 'rounded-xl bg-bg/70'\n\nexport const X = () => <div className={`${PANE} p-4`} />",
      ],
    ])('fires on %s', (_name, source) => {
      expect(scanSource('probe.tsx', source).length).toBeGreaterThan(0)
    })

    it.each([
      ['the forced-colors transparent border', fixture('border border-transparent px-2')],
      [
        'the focus ring',
        fixture('focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring'),
      ],
      ['a ring offset', fixture('focus-visible:ring-offset-2')],
      ['a non-interactive element', '<div className="rounded-xl border border-border p-4" />'],
      ['a primitive element', '<Card className="border border-border" />'],
      ['a blurred vignette', '<div className="rounded-full bg-bg/35 blur-3xl" />'],
      [
        'a mask that takes no pointer',
        '<div className="pointer-events-none rounded-lg bg-bg/65" />',
      ],
      ['an opaque rounded ground', '<div className="rounded-xl bg-surface p-4" />'],
      ['a translucent ground with no rounding', '<div className="bg-bg/20" />'],
      ['a plain borderless control', fixture('rounded-md px-2 py-1 text-sm hover:bg-surface')],
    ])('stays quiet on %s', (_name, source) => {
      expect(scanSource('probe.tsx', source)).toEqual([])
    })

    it('spares only the element an exception names', () => {
      const violations = scanSource(
        'a/B.tsx',
        '<div><button className="border" data-id="kept" /><button className="shadow-md" /></div>',
      )
      expect(violations).toHaveLength(2)
      const spared = unspared(violations, [
        { file: 'a/B.tsx', tag: 'data-id="kept"', reason: 'probe' },
      ])
      expect(spared).toHaveLength(1)
      expect(spared[0]!.utilities).toEqual(['shadow-md'])
      expect(
        unspared(violations, [{ file: 'other/B.tsx', tag: 'data-id="kept"', reason: 'probe' }]),
      ).toHaveLength(2)
    })

    it('spares a constant-built pane only through an exception that names its element', () => {
      const source =
        "const PANE = 'rounded-xl bg-bg/70'\n\nexport const X = () => <div data-id=\"kept\" className={PANE + ' p-4'} />"
      const violations = scanSource('a/B.tsx', source)
      expect(violations).toHaveLength(1)
      expect(
        unspared(violations, [{ file: 'a/B.tsx', tag: 'data-id="kept"', reason: 'probe' }]),
      ).toEqual([])
      expect(
        unspared(violations, [{ file: 'a/B.tsx', tag: 'data-id="other"', reason: 'probe' }]),
      ).toHaveLength(1)
    })

    it('ends an opening tag at its own closing bracket, not at an arrow function', () => {
      const [v] = scanSource(
        'probe.tsx',
        '<button onClick={() => go()} className="border" />\n<span className="border-b" />',
      )
      expect(v!.tag).toContain('className="border"')
      expect(v!.utilities).toEqual(['border'])
    })
  })
})
