#!/usr/bin/env node
// Packages-lint probe: proves `eslint.config.packages.mjs` actually bites, the way the demo-isolation
// and boundary probes prove theirs. A lint rule nobody has seen fail is a rule nobody knows is wired —
// and this gate exists because `packages/**` went unlinted by any JS/TS linter while `lint:web` and
// `lint:mobile` both reported green (ARCH-42: "a gate's scope is part of the rule").
//
// The fixtures live in a hermetic `.probe-ws-*` workspace (see probe-workspace.mjs), mirrored at the
// real package paths so the config's path-scoped React blocks apply, and are linted with the repo's
// own ESLint + the real config. No production scanner root ever contains them, so a concurrent
// `pnpm lint`/`check` cannot sweep them up (quality-gates §Probe hermeticity).
//
//   node scripts/probe-packages-lint.mjs

import { join } from 'node:path'

import { fail, ok, repoRoot, section } from './lib.mjs'
import { createProbeWorkspace, createWorkspaceLinter } from './probe-workspace.mjs'

const CONFIG = 'eslint.config.packages.mjs'

// A fixture path per scope, because the config's React block is scoped by path: a hook violation
// written outside a `react.ts` / `packages/ui` path must NOT fire, and that negative is half the
// wiring.
const PURE_DIR = 'packages/memory-logic/src'
const REACT_DIR = 'packages/ui/src'
// The scene packages are React without being named `react.*`, so their inclusion is a glob nobody
// would miss removing — hence a probe of its own.
const RENDERER_DIR = 'packages/3d-renderer/src'

const UNUSED_IMPORT = `import { createEmotion } from '@cosimosi/emotion'\nexport const value = 1\n`

// The rule the finding named as the concrete risk: this batch shipped four useEffects and a nine-entry
// dependency array with nothing checking them.
const MISSING_HOOK_DEP = `import { useEffect } from 'react'

export function useProbe(token: string) {
  useEffect(() => {
    console.log(token)
  }, [])
}
`

const HOOK_IN_CONDITION = `import { useState } from 'react'

export function useProbe(on: boolean) {
  if (on) {
    const [value] = useState(0)
    return value
  }
  return 0
}
`

// The renderer seam (VIS-20). The three/R3F ban runs everywhere but `packages/3d-renderer/`, and the
// product-package ban runs only inside the renderer's source, so each needs a violating file in ITS
// scope and an innocent file one step outside it.
const THREE_IMPORT = `import { Vector3 } from 'three'\nexport const value = new Vector3()\n`
const THREE_SUBPATH_IMPORT = `import { WebGPURenderer } from 'three/webgpu'\nexport const value = WebGPURenderer\n`
const THREE_TYPE_IMPORT = `import type { Object3D } from 'three'\nexport type Value = Object3D\n`
const R3F_IMPORT = `import { useFrame } from '@react-three/fiber'\nexport const value = useFrame\n`
const R3F_SIBLING_IMPORT = `import { OrbitControls } from '@react-three/drei'\nexport const value = OrbitControls\n`
const PRODUCT_IMPORT = `import { createEmotion } from '@cosimosi/emotion'\nexport const value = createEmotion\n`
const PRODUCT_SUBPATH_IMPORT = `import { useUniverse } from '@cosimosi/universe/react'\nexport const value = useUniverse\n`
const CONFIG_IMPORT = `import { VALUES } from '@cosimosi/config'\nexport const value = VALUES\n`
const CONFIG_SUBPATH_IMPORT = `import { VALUES } from '@cosimosi/config/values'\nexport const value = VALUES\n`
const RENDERER_OWN_IMPORTS = `import { Vector3 } from 'three'\nimport { useFrame } from '@react-three/fiber'\nexport const value = [Vector3, useFrame]\n`

const RESTRICTED = 'no-restricted-imports'

// Each case: where it is written, what it is called, which rule must report it.
const cases = [
  {
    file: `${PURE_DIR}/unused-import.ts`,
    source: UNUSED_IMPORT,
    rule: '@typescript-eslint/no-unused-vars',
  },
  {
    file: `${REACT_DIR}/missing-dep.ts`,
    source: MISSING_HOOK_DEP,
    rule: 'react-hooks/exhaustive-deps',
  },
  {
    file: `${REACT_DIR}/conditional-hook.ts`,
    source: HOOK_IN_CONDITION,
    rule: 'react-hooks/rules-of-hooks',
  },
  // Positive renderer-scope probe: an ordinary layer file, not a `react.*` one. Before the scope
  // widened, a missing dependency here was reported by nothing at all.
  {
    file: `${RENDERER_DIR}/missing-dep-layer.tsx`,
    source: MISSING_HOOK_DEP,
    rule: 'react-hooks/exhaustive-deps',
  },
  // three and R3F, in a package that is not the renderer: the bare name, a subpath, the type-only
  // form, and the R3F family (`@react-three/*`, not only `fiber`).
  { file: `${PURE_DIR}/three-import.ts`, source: THREE_IMPORT, rule: RESTRICTED },
  { file: `${PURE_DIR}/three-subpath-import.ts`, source: THREE_SUBPATH_IMPORT, rule: RESTRICTED },
  { file: `${PURE_DIR}/three-type-import.ts`, source: THREE_TYPE_IMPORT, rule: RESTRICTED },
  { file: `${PURE_DIR}/r3f-import.ts`, source: R3F_IMPORT, rule: RESTRICTED },
  { file: `${PURE_DIR}/r3f-sibling-import.ts`, source: R3F_SIBLING_IMPORT, rule: RESTRICTED },
  // The React-scoped files get a different config block, which must not shed the ban.
  { file: `${REACT_DIR}/three-import.tsx`, source: THREE_IMPORT, rule: RESTRICTED },
  { file: `${PURE_DIR}/three-import.test.ts`, source: THREE_IMPORT, rule: RESTRICTED },
  // The renderer imports a product package: the package and a subpath of it.
  { file: `${RENDERER_DIR}/product-import.ts`, source: PRODUCT_IMPORT, rule: RESTRICTED },
  {
    file: `${RENDERER_DIR}/product-subpath-import.ts`,
    source: PRODUCT_SUBPATH_IMPORT,
    rule: RESTRICTED,
  },
  { file: `${RENDERER_DIR}/product-import.test.ts`, source: PRODUCT_IMPORT, rule: RESTRICTED },
]

// Files the restricted-import rules must leave alone: the renderer owns three and R3F and reads
// `@cosimosi/config` (the package and its subpaths), and any other package may import a product
// package. A ban that also fires here is wider than the seam it exists to hold.
const allowedImports = [
  { file: `${RENDERER_DIR}/own-libraries.ts`, source: RENDERER_OWN_IMPORTS },
  { file: `${RENDERER_DIR}/own-libraries.test.ts`, source: RENDERER_OWN_IMPORTS },
  // The exemption is the whole package directory, not only its `src`.
  { file: 'packages/3d-renderer/tools/own-libraries.ts', source: RENDERER_OWN_IMPORTS },
  { file: `${RENDERER_DIR}/config-import.ts`, source: CONFIG_IMPORT },
  { file: `${RENDERER_DIR}/config-subpath-import.ts`, source: CONFIG_SUBPATH_IMPORT },
  { file: `${PURE_DIR}/product-import.ts`, source: PRODUCT_IMPORT },
]

// The React block is path-scoped, so the same hook violation in a pure package must stay unreported —
// otherwise the scoping in the config is decoration.
const outOfScope = { file: `${PURE_DIR}/missing-dep-out-of-scope.ts`, source: MISSING_HOOK_DEP }

section('packages lint probe')

const workspace = createProbeWorkspace(repoRoot)
let failure = ''
try {
  for (const probe of [...cases, ...allowedImports, outOfScope]) {
    workspace.write(probe.file, probe.source)
  }

  const linter = await createWorkspaceLinter(workspace, repoRoot, join(repoRoot, CONFIG))
  const reports = await linter.lintFiles(['packages/**/*.{ts,tsx}'])

  const missed = cases
    .filter(
      (probe) => !(reports.get(probe.file) ?? []).some((message) => message.ruleId === probe.rule),
    )
    .map((probe) => `${probe.file} — ${probe.rule} did not fire`)
  const leaked = (reports.get(outOfScope.file) ?? []).some((message) =>
    message.ruleId?.startsWith('react-hooks/'),
  )

  const overreached = allowedImports
    .filter((probe) =>
      (reports.get(probe.file) ?? []).some((message) => message.ruleId === RESTRICTED),
    )
    .map((probe) => probe.file)

  if (missed.length) {
    failure = `the packages config let these through:\n  ${missed.join('\n  ')}`
  } else if (overreached.length) {
    failure = `no-restricted-imports reported imports the renderer seam allows:\n  ${overreached.join('\n  ')}`
  } else if (leaked) {
    failure = 'react-hooks rules reported outside the React file scope; the config scoping is wrong'
  } else {
    ok(
      `${cases.length} violation(s) reported; react-hooks stays inside its file scope; the renderer seam leaves ${allowedImports.length} allowed import(s) alone`,
    )
  }
} catch (error) {
  failure = `eslint failed to run on the probe:\n${error.stack ?? error}`
} finally {
  workspace.dispose()
}

if (failure) fail(failure)
