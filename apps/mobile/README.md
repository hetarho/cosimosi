# @cosimosi/mobile

React Native app that mirrors `apps/web` with the same Feature-Sliced Design layers and slice names, shipped at the
MVP scope of ARCH-3.

## Commands

| Command                                    | Purpose                                          |
| ------------------------------------------ | ------------------------------------------------ |
| `pnpm --filter @cosimosi/mobile start`     | Start Metro                                      |
| `pnpm --filter @cosimosi/mobile ios`       | Launch the iOS app                               |
| `pnpm --filter @cosimosi/mobile android`   | Launch the Android app                           |
| `pnpm --filter @cosimosi/mobile lint`      | Run React Native ESLint on the host              |
| `pnpm --filter @cosimosi/mobile typecheck` | Run TypeScript on the host without an emulator   |
| `pnpm --filter @cosimosi/mobile test`      | Run Jest with the RN preset and `jest.guards.js` |

The quality gate is host-only: lint, typecheck and test never boot iOS or Android, and render paths are confirmed on a
physical device (ARCH-3, ARCH-40). Placement rules: ARCH-21–30 in [spec/ssot/ARCH.md](../../spec/ssot/ARCH.md).
