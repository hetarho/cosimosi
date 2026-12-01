# @cosimosi/web

React 19 + Vite web app, laid out in Feature-Sliced Design.

## Commands

| Command                                             | Purpose                                                   |
| --------------------------------------------------- | --------------------------------------------------------- |
| `pnpm --filter @cosimosi/web dev`                   | Start Vite locally                                        |
| `pnpm --filter @cosimosi/web lint`                  | Run oxlint, Steiger FSD checks, and ESLint boundaries     |
| `pnpm --filter @cosimosi/web typecheck`             | Run `tsc -b`                                              |
| `pnpm --filter @cosimosi/web test`                  | Run Vitest in host-only mode                              |
| `pnpm --filter @cosimosi/web build`                 | Typecheck and build the Vite app                          |
| `pnpm --filter @cosimosi/web lint:boundaries:probe` | Verify that a deliberate forbidden FSD layer import fails |

Layer, slice and segment rules: ARCH-21–30 in [spec/ssot/ARCH.md](../../spec/ssot/ARCH.md).
