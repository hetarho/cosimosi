// Generate the two public rasters from the live EmptySky on this checkout's /about page.
// Requires the installed workspace (including Astro's Sharp image processor), a local Playwright
// module and a WebGPU-capable Chromium. As in scripts/universe-review/check-tour.mjs, supply the
// tool paths without adding a browser to the project's runtime dependencies.
//
// node scripts/capture-landing-sky.mjs <playwright-module> <chrome-executable> [output-directory]
// The optional output directory is useful for comparing two captures on the same GPU and browser.
import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'
import { REDUCED_MOTION_FROZEN_TIME } from '../packages/3d-renderer/src/layers/reduced-motion.ts'

const [playwrightModule, executablePath, requestedOutput] = process.argv.slice(2)
if (!playwrightModule || !executablePath) {
  throw new Error(
    'Usage: node scripts/capture-landing-sky.mjs <playwright-module> <chrome-executable> [output-directory]',
  )
}
const webRoot = fileURLToPath(new URL('../apps/web/', import.meta.url))
const output = requestedOutput ? path.resolve(requestedOutput) : path.join(webRoot, 'public')
const { chromium } = await import(pathToFileURL(path.resolve(playwrightModule)).href)
const shots = [
  { name: 'landing-hero.png', width: 1600, height: 900 },
  { name: 'landing-og.png', width: 1200, height: 630 },
]

// This helper runs in the browser. The landing mounts the poster instead of its canvas in reduced
// motion, so render the real live scene and pin its two existing clocks to that same frozen phase.
async function freezeSky(canvas, { seconds, width, height }) {
  const fiberModule = performance
    .getEntriesByType('resource')
    .find((entry) => new URL(entry.name).pathname.endsWith('/@react-three_fiber.js'))?.name
  if (!fiberModule) throw new Error('Could not find the loaded React Three Fiber module.')
  const { _roots } = await import(fiberModule)
  const deadline = performance.now() + 30_000
  let state
  let layers
  for (;;) {
    const store = _roots.get(canvas)?.store
    state = store?.getState()
    layers = state?.scene.children.filter((object) => object.isMesh)
    const sky = layers?.find(
      (object) => object.geometry.type === 'SphereGeometry' && !object.isInstancedMesh,
    )
    const latent = layers?.find(
      (object) => object.isInstancedMesh && object.visible && object.count > 0,
    )
    if (
      sky &&
      latent &&
      layers.length === 2 &&
      state.gl.info.render.calls > 0 &&
      canvas.width === width &&
      canvas.height === height
    ) {
      break
    }
    if (performance.now() >= deadline) {
      throw new Error('The full-size sky and populated latent field did not finish rendering.')
    }
    await new Promise(requestAnimationFrame)
  }
  state.setFrameloop('never')
  const device = state.gl.backend.device
  if (!device) throw new Error('The poster capture requires the WebGPU renderer.')
  for (const { material } of layers) {
    const visited = new Set()
    const nodes = [material.positionNode, material.colorNode].filter(Boolean)
    const clocks = []
    while (nodes.length) {
      const node = nodes.pop()
      if (visited.has(node)) continue
      visited.add(node)
      if (node.isUniformNode && typeof node.value === 'number') clocks.push(node)
      nodes.push(...node.getChildren())
    }
    // Each of these two production materials owns one scalar uniform, its animation clock.
    // Fail if the material changes shape instead of overwriting an unrelated art parameter.
    if (clocks.length !== 1) throw new Error('Expected one clock on each live sky material.')
    clocks[0].value = seconds
  }
  state.gl.render(state.scene, state.camera)
  await device.queue.onSubmittedWorkDone()
  canvas.setAttribute('data-frozen-landing-sky', '')
}

async function capture(browser, origin, { width, height }) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  })
  try {
    // The capture is self-contained, including when a developer has a real API URL in local env.
    await page.route(/^https?:/, (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    )
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' && /WebGPU|validation|shader|WGSL/i.test(message.text()))
        errors.push(message.text())
    })
    // Keep Vite's module URLs for the final document, including after optimizer-triggered reloads.
    await page.addInitScript(() => performance.setResourceTimingBufferSize(4096))
    await page.goto(origin + '/about', { waitUntil: 'commit' })
    const canvas = page.locator('div:has(> div > img[src="/landing-hero.png"]) canvas')
    await canvas.waitFor({ state: 'visible', timeout: 90_000 })
    await canvas.evaluate(freezeSky, {
      seconds: REDUCED_MOTION_FROZEN_TIME,
      width,
      height,
    })
    // Isolate this canvas before the browser composites the wordmark, controls or scrolling veil.
    const pixels = await canvas.screenshot({
      type: 'png',
      style:
        '* { visibility: hidden !important } [data-frozen-landing-sky] { visibility: visible !important }',
    })
    if (errors.length) throw new Error(errors.join('\n'))
    const image = sharp(pixels)
    const dimensions = await image.metadata()
    const { channels } = await image.stats()
    if (
      dimensions.width !== width ||
      dimensions.height !== height ||
      !channels.slice(0, 3).some((c) => c.min < c.max)
    ) {
      throw new Error('The rendered sky is blank or has the wrong dimensions.')
    }
    // A 256-colour palette retains the dim violet gradients without the speckle of error diffusion.
    return image
      .png({ palette: true, colours: 256, dither: 0, compressionLevel: 9, effort: 9 })
      .toBuffer()
  } finally {
    await page.close()
  }
}

const cacheDir = await mkdtemp(path.join(tmpdir(), 'cosimosi-sky-vite-'))
let server
let browser
try {
  server = await createServer({
    root: webRoot,
    cacheDir,
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  const args = ['--enable-unsafe-webgpu', '--force-color-profile=srgb']
  if (process.platform === 'darwin') args.push('--use-angle=metal')
  browser = await chromium.launch({ executablePath, headless: true, args })
  const captures = []
  for (const shot of shots)
    captures.push({ name: shot.name, pixels: await capture(browser, origin, shot) })

  // Validate both images before replacing either checked-in asset.
  await mkdir(output, { recursive: true })
  const staging = await mkdtemp(path.join(output, '.capture-sky-'))
  try {
    for (const { name, pixels } of captures) await writeFile(path.join(staging, name), pixels)
    for (const { name, pixels } of captures) {
      await rename(path.join(staging, name), path.join(output, name))
      console.log(name, pixels.length, 'bytes', createHash('sha256').update(pixels).digest('hex'))
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
} finally {
  await browser?.close()
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
