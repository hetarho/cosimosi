import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// The import direction of this package (VIS-20, VIS-21): a generic core (shader-art toolkit, layers,
// canvas host, asset-source port, skin seam, tuning) sits under the concrete looks in `assets/`
// (bodies, sky, backdrop, skins). The looks depend on the core; the core reaches a look only where
// this file says so. So the package could be lifted out as a library, and a look added or swapped
// without the core noticing.
//
// The walk reads the real source tree, so there is no second copy of the module graph to drift: every
// non-test `.ts`/`.tsx` file under `src`, each relative import resolved to a file under `src`.
// A type-only import counts as an edge. It names the other file as surely as a value import does, and
// moving it would be the same decision.

const SRC = fileURLToPath(new URL('.', import.meta.url))
const posix = (path: string) => path.split(sep).join('/')

const isTest = (name: string) => /\.test\.tsx?$/.test(name)

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) && !isTest(entry.name) ? [path] : []
  })
}

const files = sourceFiles(SRC)
  .map((path) => posix(relative(SRC, path)))
  .sort()
const known = new Set(files)

/** `from` and `to` are `src`-relative; a bare package import is not part of the tree. */
function resolveImport(from: string, specifier: string): string | undefined {
  if (!specifier.startsWith('.')) return undefined
  const base = posix(join(dirname(from), specifier))
  // A native texture asset is a leaf, with no TypeScript dependency edges.
  if (base.endsWith('.webp') && existsSync(resolve(SRC, base))) return undefined
  const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
    (c) => known.has(c),
  )
  if (hit === undefined)
    throw new Error(`${from} imports ${specifier}, which is no source file under src`)
  return hit
}

const graph = new Map<string, readonly string[]>(
  files.map((file) => {
    const source = readFileSync(resolve(SRC, file), 'utf8')
    const targets = ts
      .preProcessFile(source, true, true)
      .importedFiles.map(({ fileName }) => resolveImport(file, fileName))
      .filter((target): target is string => target !== undefined)
    return [file, [...new Set(targets)].sort()]
  }),
)

const edges = [...graph].flatMap(([from, targets]) => targets.map((to) => ({ from, to })))
const inDir = (file: string, dir: string) => file.startsWith(`${dir}/`)
const edgeKey = ({ from, to }: { from: string; to: string }) => `${from} -> ${to}`

/** Every import cycle the tree holds, each as `a -> b -> a`. */
function findCycles(): string[] {
  const done = new Set<string>()
  const stack: string[] = []
  const cycles: string[] = []
  const visit = (file: string) => {
    const at = stack.indexOf(file)
    if (at !== -1) {
      cycles.push([...stack.slice(at), file].join(' -> '))
      return
    }
    if (done.has(file)) return
    stack.push(file)
    for (const target of graph.get(file) ?? []) visit(target)
    stack.pop()
    done.add(file)
  }
  for (const file of files) visit(file)
  return cycles
}

// The edges from a file outside `assets/` into `assets/` that stay by design. Each group says why it
// stays. The list is exact in both directions: an edge missing from it fails, and so does an entry
// whose edge is gone, so it can only change on purpose and in review.
const CORE_TO_LOOK: ReadonlyArray<{ from: string; to: readonly string[] }> = [
  {
    // The star field is the backdrop's renderer: it draws the dust the catalogue describes, and
    // `field-geometry` builds each mote form's geometry from that catalogue.
    from: 'layers/StarField.tsx',
    to: [
      'assets/backdrop/backdrop-fields.ts',
      'assets/backdrop/backdrop-life.ts',
      'assets/backdrop/backdrop-motes.ts',
      'assets/backdrop/backdrop-scatter.ts',
    ],
  },
  {
    from: 'layers/field-geometry.ts',
    to: ['assets/backdrop/backdrop-motes.ts'],
  },
  {
    // The sky sphere hosts whichever sky effect the catalogue resolves, and reads its anchors and
    // gradient texture. The catalogue and the sphere move together.
    from: 'layers/SkySphere.tsx',
    to: [
      'assets/sky/emotion-gradient.ts',
      'assets/sky/galaxy-texture.ts',
      'assets/sky/sky-domain.ts',
      'assets/sky/sky-effects.ts',
      'assets/sky/sky-emotion.ts',
      'assets/sky/sky-node.ts',
    ],
  },
  {
    // The canvas host's fallback field of view is the active skin's own, derived rather than typed
    // out, so it reads the skin table directly.
    from: 'canvas/canvas-defaults.ts',
    to: ['assets/skins/presets.ts'],
  },
  {
    // The skin seam is the one typed door to the skins: the context carries a skin, the provider
    // picks the key.
    from: 'skin-context.ts',
    to: ['assets/skins/presets.ts'],
  },
  {
    // The provider is the seam's other half.
    from: 'SkinProvider.tsx',
    to: ['assets/skins/presets.ts'],
  },
  {
    // The web entry is the package's public surface, so it re-exports the looks by name. The native
    // entry re-exports the web entry and reaches no look itself.
    from: 'index.ts',
    to: [
      'assets/backdrop/backdrop-cost.ts',
      'assets/backdrop/backdrop-fields.ts',
      'assets/backdrop/backdrop-life.ts',
      'assets/backdrop/backdrop-motes.ts',
      'assets/backdrop/backdrop-scatter.ts',
      'assets/bodies/awaken-flare.ts',
      'assets/bodies/cell-star-body.ts',
      'assets/bodies/filament-body.ts',
      'assets/bodies/gist-shapes.ts',
      'assets/bodies/gist-star-body.ts',
      'assets/bodies/star-body.ts',
      'assets/bodies/star-instance-channels.ts',
      'assets/bodies/star-shapes.ts',
      'assets/sky/emotion-gradient.ts',
      'assets/sky/sky-effects.ts',
      'assets/skins/presets.ts',
    ],
  },
]

const listed = CORE_TO_LOOK.flatMap(({ from, to }) =>
  to.map((target) => edgeKey({ from, to: target })),
)
const coreToLook = edges
  .filter(({ from, to }) => !inDir(from, 'assets') && inDir(to, 'assets'))
  .map(edgeKey)

describe('renderer layering', () => {
  it('reads the real tree: every layer is present and the walk found imports', () => {
    for (const dir of ['shader-art', 'layers', 'canvas', 'assets']) {
      expect(files.filter((file) => inDir(file, dir)).length, dir).toBeGreaterThan(0)
    }
    for (const file of [
      'index.ts',
      'tsl.ts',
      'tuning.ts',
      'shader-art/view-facing.ts',
      'layers/solid-star.ts',
      'layers/ribbon-contract.ts',
    ]) {
      expect(known.has(file), file).toBe(true)
    }
    expect(edges.length).toBeGreaterThan(0)
  })

  it('has no import cycle', () => {
    expect(findCycles()).toEqual([])
  })

  it('keeps shader-art importing only tsl.ts and itself', () => {
    const stray = edges
      .filter(({ from }) => inDir(from, 'shader-art'))
      .filter(({ to }) => to !== 'tsl.ts' && !inDir(to, 'shader-art'))
      .map(edgeKey)
    expect(stray).toEqual([])
  })

  it('keeps canvas and layers from importing each other', () => {
    const crossing = edges
      .filter(
        ({ from, to }) =>
          (inDir(from, 'canvas') && inDir(to, 'layers')) ||
          (inDir(from, 'layers') && inDir(to, 'canvas')),
      )
      .map(edgeKey)
    expect(crossing).toEqual([])
  })

  it('lets a file outside assets/ import assets/ only along the allowlist', () => {
    expect(
      coreToLook.filter((edge) => !listed.includes(edge)),
      'a core file imports a look: move the contract to the core side, or name the edge above and say why it stays',
    ).toEqual([])
  })

  it('holds no allowlist entry whose edge is gone', () => {
    expect(
      listed.filter((edge) => !coreToLook.includes(edge)),
      'stale allowlist entry: delete it',
    ).toEqual([])
    expect(new Set(listed).size, 'an edge is listed twice').toBe(listed.length)
  })
})
