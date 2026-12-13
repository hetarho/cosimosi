#!/usr/bin/env node
import { join } from 'node:path'

import { fail, ok, repoRoot, section } from './lib.mjs'
import { runBoundaryProbe } from './probe-boundary.mjs'
import { createProbeWorkspace, createWorkspaceLinter } from './probe-workspace.mjs'

await runBoundaryProbe({
  name: 'web',
  config: 'eslint.config.js',
  // web's boundary coverage rides `lint` → `lint:boundaries` over the whole src tree.
  ordinaryScan: [
    ['lint', 'lint:boundaries'],
    ['lint:boundaries', 'eslint "src/**/*.{ts,tsx}" --max-warnings=0'],
  ],
})

await runRendererSeamProbe()

// The renderer seam (VIS-20): no app file imports three or R3F, and none reaches a package's source
// by a relative path. `no-restricted-imports` options are REPLACED per matching file in a flat
// config, so the bans are restated in several blocks — a ban that survives in one block says nothing
// about the others. This plants the same five violations in a file of every block, and the same
// legitimate imports in two, and checks each import line by line.
async function runRendererSeamProbe() {
  const appRoot = join(repoRoot, 'apps/web')
  const workspace = createProbeWorkspace(appRoot)

  // One file per config block, each holding every violation on its own line.
  const offenders = [
    'src/shared/probe-seam/lib/seam-offender.ts', // the general product block
    'src/shared/probe-seam/lib/seam-offender.test.ts', // tests carry the bans too
    'src/features/probe-seam/ui/seam-offender.ts', // features/entities, which add the sequence ban
    'src/entities/probe-seam/model/seam-offender.ts',
    'src/features/skip-sequence/ui/seam-offender.ts', // exempt from the sequence ban only
    'src/pages/landing/ui/seam-offender.ts', // the public-page closure
    'src/widgets/empty-sky/ui/seam-offender.ts',
    'src/pages/demo/ui/seam-offender.ts', // the demo closure
    'src/shared/i18n/seam-offender.ts', // exempt from the i18n ban only
    'src/shared/lib/locale-storage.ts',
  ]
  const allowed = [
    'src/shared/probe-seam/lib/seam-allowed.ts',
    'src/pages/demo/ui/seam-allowed.ts',
    'src/shared/i18n/seam-allowed.ts',
  ]
  const violations = [
    "import { Vector3 } from 'three'",
    "import { WebGPURenderer } from 'three/webgpu'",
    "import { useFrame } from '@react-three/fiber'",
    "import { useFrame as useNativeFrame } from '@react-three/fiber/native'",
    "import { framing } from '../../../../../../packages/3d-renderer/src/layers/scene-framing.ts'",
    // The package's source directory itself resolves to its index.
    "import { index } from '../../../../../../packages/3d-renderer/src'",
  ]
  // What the source-path ban must NOT catch: the package entry, app-internal paths that merely
  // contain `packages`, and a reach into a package's non-source files (a catalogue read as raw text).
  const legitimate = [
    "import { UniverseCanvas } from '@cosimosi/3d-renderer'",
    "import { local } from './packages/probe/src/local.ts'",
    "import { nested } from '../shared/packages/probe/src/nested.ts'",
    "import { sibling } from '../packages-ui/src/sibling.ts'",
    "import catalogue from '../../../../../../packages/i18n/messages/en.json?raw'",
    "import { own } from '../model/own.ts'",
  ]
  const body = (imports) => `${imports.join('\n')}\nexport const probe = 1\n`

  section('web renderer seam probe')
  let failure = ''
  try {
    for (const file of offenders) workspace.write(file, body(violations))
    for (const file of allowed) workspace.write(file, body(legitimate))

    const linter = await createWorkspaceLinter(
      workspace,
      appRoot,
      join(appRoot, 'eslint.config.js'),
    )
    const reports = await linter.lintFiles([...offenders, ...allowed])
    const restrictedLines = (file) =>
      (reports.get(file) ?? [])
        .filter((message) => message.ruleId === 'no-restricted-imports')
        .map((message) => message.line)

    const missed = offenders.flatMap((file) => {
      const reported = restrictedLines(file)
      return violations
        .map((line, index) => ({ line, at: index + 1 }))
        .filter(({ at }) => !reported.includes(at))
        .map(({ line }) => `${file}: ${line}`)
    })
    const leaked = allowed.filter((file) => restrictedLines(file).length > 0)

    if (missed.length || leaked.length) {
      for (const [file, messages] of reports) {
        console.error(`  ${file}: ${messages.map((m) => `${m.ruleId}: ${m.message}`).join(' | ')}`)
      }
      failure = missed.length
        ? `renderer-seam imports were not rejected:\n  ${missed.join('\n  ')}`
        : `legitimate imports were rejected: ${leaked.join(', ')}`
    } else {
      ok(
        `three, three/*, @react-three/fiber(/*) and a relative reach into packages/*/src fail in ${offenders.length} files; the package entry and look-alike paths pass`,
      )
    }
  } catch (error) {
    failure = `eslint failed to run on the renderer seam probe:\n${error.stack ?? error}`
  } finally {
    workspace.dispose()
  }

  if (failure) fail(failure)
}
