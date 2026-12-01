// Local GPU tools share the workspace's Vite and an explicitly supplied Playwright/Chromium pair.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createServer } from 'vite'

export const webRoot = fileURLToPath(new URL('../../apps/web/', import.meta.url))

export async function withRendererBrowser(playwrightModule, executablePath, run, viteOptions = {}) {
  const playwright = await import(pathToFileURL(path.resolve(playwrightModule)).href)
  const chromium = playwright.chromium ?? playwright.default?.chromium
  if (!chromium) throw new Error('The supplied Playwright module does not export chromium.')
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'cosimosi-sky-vite-'))
  let server
  try {
    server = await createServer({
      ...viteOptions,
      root: webRoot,
      cacheDir,
      server: { host: '127.0.0.1', port: 0, strictPort: false },
    })
    await server.listen()
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port
    const args = ['--enable-unsafe-webgpu', '--force-color-profile=srgb']
    if (process.platform === 'darwin') args.push('--use-angle=metal')
    const browser = await chromium.launch({ executablePath, headless: true, args })
    try {
      return await run(browser, origin)
    } finally {
      await browser.close()
    }
  } finally {
    try {
      await server?.close()
    } finally {
      await rm(cacheDir, { recursive: true, force: true })
    }
  }
}
