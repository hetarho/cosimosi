#!/usr/bin/env node
import { readdirSync } from 'node:fs'
import { join, sep } from 'node:path'

import { fail, ok, repoRoot, section } from './lib.mjs'
import { runBoundaryProbe } from './probe-boundary.mjs'
import { createProbeWorkspace, createWorkspaceLinter } from './probe-workspace.mjs'

await runBoundaryProbe({
  name: 'mobile',
  config: '.eslintrc.js',
  // mobile's boundary coverage rides `lint`'s whole-app `eslint .` pass.
  ordinaryScan: [['lint', 'eslint . --max-warnings=0']],
})

await runI18nSeamProbe()

await runRendererSeamProbe()

async function runI18nSeamProbe() {
  const appRoot = join(repoRoot, 'apps/mobile')
  const workspace = createProbeWorkspace(appRoot)
  const offender = 'src/pages/probe-i18n/ui/offender.ts'
  const allowed = [
    'src/shared/i18n/index.ts',
    'src/shared/native/locale-storage.ts',
    'src/pages/probe-i18n/ui/allowed.test.ts',
  ]

  section('mobile i18n seam probe')
  let failure = ''
  try {
    for (const file of [offender, ...allowed]) {
      workspace.write(file, "import { m } from '@cosimosi/i18n'\nexport const probe = m\n")
    }
    const linter = await createWorkspaceLinter(workspace, appRoot, join(appRoot, '.eslintrc.js'))
    const reports = await linter.lintFiles([offender, ...allowed])
    const restricted = (file) =>
      (reports.get(file) ?? []).filter((message) => message.ruleId === 'no-restricted-imports')
    const missed = restricted(offender).length === 0
    const leaked = allowed.filter((file) => restricted(file).length > 0)

    if (missed || leaked.length) {
      for (const [file, messages] of reports) {
        console.error(`  ${file}: ${messages.map((m) => `${m.ruleId}: ${m.message}`).join(' | ')}`)
      }
      failure = missed
        ? 'a production direct @cosimosi/i18n import was not rejected'
        : `allowed direct imports were rejected: ${leaked.join(', ')}`
    } else {
      ok('production imports fail; the app barrel, locale adapter, and test file pass')
    }
  } catch (error) {
    failure = `eslint failed to run on the i18n probe:\n${error.stack ?? error}`
  } finally {
    workspace.dispose()
  }

  if (failure) fail(failure)
}

// The renderer seam (VIS-20): no app file imports three or R3F, and none reaches a package's source
// by a relative path. An eslintrc override REPLACES `no-restricted-imports` options for the files it
// matches, so the bans are restated in several overrides — and the i18n seam files, tests and the
// sequence chrome slices are each left out of one override and have to fall through to the floor. This
// plants the same five violations in a file of every such class, and the same legitimate imports in
// two, and checks each import line by line.
async function runRendererSeamProbe() {
  const appRoot = join(repoRoot, 'apps/mobile')
  const workspace = createProbeWorkspace(appRoot)

  // One file per override, each holding every violation on its own line.
  const offenders = [
    'src/shared/probe-seam/lib/seam-offender.ts', // the general product override
    'src/shared/probe-seam/lib/seam-offender.test.ts', // a test outside features/entities: floor only
    'src/features/probe-seam/ui/seam-offender.ts', // features/entities, which add the sequence ban
    'src/features/probe-seam/ui/seam-offender.test.ts', // their tests, which keep the sequence ban
    'src/entities/probe-seam/model/seam-offender.ts',
    'src/features/skip-sequence/ui/seam-offender.ts', // exempt from the sequence ban only
    'src/features/skip-sequence/ui/seam-offender.test.ts', // exempt from both: floor only
    'src/shared/i18n/index.ts', // exempt from the i18n ban only
    'src/shared/native/locale-storage.ts',
  ]
  const allowed = [
    'src/shared/probe-seam/lib/seam-allowed.ts',
    'src/features/probe-seam/ui/seam-allowed.ts',
    'src/shared/i18n/seam-allowed.test.ts',
  ]
  const violations = [
    "import { Vector3 } from 'three'",
    "import { WebGPURenderer } from 'three/webgpu'",
    "import { useFrame } from '@react-three/fiber'",
    "import { useFrame as useNativeFrame } from '@react-three/fiber/native'",
    "import { framing } from '../../../../../../packages/3d-renderer/src/layers/scene-framing.ts'",
    // The package's source directory itself resolves to its index.
    "import { index } from '../../../../../../packages/3d-renderer/src'",
    // The depth of the app's deepest file: the source-path ban enumerates a fixed number of `../`.
    `import { deepest } from '${'../'.repeat(deepestFileDepth(appRoot))}packages/3d-renderer/src/deepest.ts'`,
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

  section('mobile renderer seam probe')
  let failure = ''
  try {
    for (const file of offenders) workspace.write(file, body(violations))
    for (const file of allowed) workspace.write(file, body(legitimate))

    const linter = await createWorkspaceLinter(workspace, appRoot, join(appRoot, '.eslintrc.js'))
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

// How many `../` it takes to climb from the app's deepest source file to the repo root.
function deepestFileDepth(appRoot) {
  const srcFiles = readdirSync(join(appRoot, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
  return Math.max(...srcFiles.map((file) => file.slice(repoRoot.length + 1).split(sep).length - 1))
}
