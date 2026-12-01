// Opt-in, device-dependent check. From a frozen workspace install, run
// pnpm check:sky-shaders <local playwright module> <Chrome executable>.
// Exit codes: 0 both backends drew every recipe, 1 validation failed, 2 a backend was unavailable.
import path from 'node:path'
import { webRoot, withRendererBrowser } from './universe-review/renderer-browser.mjs'

const usage = 'pnpm check:sky-shaders <playwright-module> <chrome-executable>'
const [playwrightModule, chrome] = process.argv.slice(2)

// A local-only Vite entry lets the browser import the same Three instance, material factory, mood
// sampler and recipe registry as the app. It exists only on this check's loopback server.
const entry = '/__sky-shader-inputs.js'
const entryId = path.join(webRoot, entry.slice(1))
const skyMaterial = '../../packages/3d-renderer/src/layers/SkySphere.tsx'
const moodSamples = '../../packages/emotion/src/slices.ts'
const inputs = {
  name: 'sky-shader-check-inputs',
  resolveId(id) {
    if (id === entry) return entryId
  },
  load(id) {
    if (id !== entryId) return
    return `
      export * as THREE from 'three/webgpu'
      export { uniform } from 'three/tsl'
      export { showcaseEmotions } from '${moodSamples}'
      export { SKY_EFFECTS } from '../../packages/3d-renderer/src/assets/sky/sky-effects.ts'
      export { buildEmotionGradientTexture, updateEmotionGradientTexture } from '../../packages/3d-renderer/src/assets/sky/emotion-gradient.ts'
      export { createSkyMaterial, normalizeSkyWeights } from '${skyMaterial}'
      export { REDUCED_MOTION_FROZEN_TIME } from '../../packages/3d-renderer/src/layers/reduced-motion.ts'
    `
  },
}

async function drawRecipes({ backend, entry }) {
  const {
    THREE,
    uniform,
    showcaseEmotions,
    SKY_EFFECTS,
    buildEmotionGradientTexture,
    updateEmotionGradientTexture,
    createSkyMaterial,
    normalizeSkyWeights,
    REDUCED_MOTION_FROZEN_TIME,
  } = await import(entry)
  const canvas = document.createElement('canvas')
  const webgpu = backend === 'WebGPU'
  if (webgpu && !(await navigator.gpu?.requestAdapter())) {
    return { status: 'unavailable', message: 'no WebGPU adapter' }
  }
  if (!webgpu && !canvas.getContext('webgl2', { antialias: false })) {
    return { status: 'unavailable', message: 'no WebGL2 context' }
  }
  const renderer = new THREE.WebGPURenderer({ canvas, forceWebGL: !webgpu, antialias: false })
  try {
    await renderer.init()
    const { device, gl } = renderer.backend
    if (webgpu ? !renderer.backend.isWebGPUBackend : !(gl instanceof WebGL2RenderingContext)) {
      return { status: 'unavailable', message: 'renderer selected a different backend' }
    }
    const diagnostics = []
    renderer.debug.onShaderError = (context, program, vertex, fragment) => {
      diagnostics.push(
        context.getProgramInfoLog(program),
        context.getShaderInfoLog(vertex),
        context.getShaderInfoLog(fragment),
      )
    }
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 10)
    const geometry = new THREE.SphereGeometry(2, 32, 16)
    // 64 RGBA8 pixels give WebGPU's readback its native 256-byte row alignment.
    const target = new THREE.RenderTarget(64, 32)
    const gradient = buildEmotionGradientTexture()
    const time = uniform(REDUCED_MOTION_FROZEN_TIME)
    const completed = []
    try {
      renderer.setRenderTarget(target)
      renderer.setClearColor(0xff00ff)
      renderer.render(scene, camera)
      const pixels = () =>
        renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height)
      const clear = await pixels()
      for (const count of [1, 13]) {
        const stops = showcaseEmotions(count)
        if (stops.length !== count) throw new Error('Missing showcase feelings for count ' + count)
        updateEmotionGradientTexture(gradient, stops)
        const weights = normalizeSkyWeights(stops)
        for (const { key, opacity, headroom } of SKY_EFFECTS) {
          const label = key + ' (' + count + ' feelings)'
          let material
          let mesh
          try {
            material = createSkyMaterial({
              effect: key,
              opacity,
              headroom,
              count,
              weights,
              gradient,
              time,
            })
            mesh = new THREE.Mesh(geometry, material)
            scene.add(mesh)
            device?.pushErrorScope('validation')
            try {
              await renderer.compileAsync(scene, camera)
              renderer.render(scene, camera)
              // Three can reset its per-frame counters while the device readback is pending.
              const drawCalls = renderer.info.render.drawCalls
              const rendered = await pixels()
              if (diagnostics.length) throw new Error(diagnostics.filter(Boolean).join('\n'))
              if (!drawCalls || !rendered.some((value, i) => value !== clear[i])) {
                throw new Error(
                  'first draw did not paint the render target (draw calls: ' + drawCalls + ')',
                )
              }
            } finally {
              const error = await device?.popErrorScope()
              if (error) throw new Error(error.message)
            }
            completed.push(label)
          } catch (error) {
            throw new Error(label + ': ' + error.message)
          } finally {
            if (mesh) scene.remove(mesh)
            material?.dispose()
          }
        }
      }
      if (!completed.length) throw new Error('empty sky recipe catalog')
      return { status: 'passed', backend: renderer.backend.constructor.name, completed }
    } finally {
      renderer.setRenderTarget(null)
      target.dispose()
      gradient.dispose()
      geometry.dispose()
    }
  } finally {
    renderer.dispose()
  }
}

async function checkBackend(browser, origin, backend) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /shader|validation|WebGPU|WebGL|pipeline/i.test(message.text())
    )
      errors.push(message.text())
  })
  let timeout
  try {
    await page.route(origin + '/', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Sky shader check</title>',
      }),
    )
    await page.goto(origin)
    const result = await Promise.race([
      page.evaluate(drawRecipes, { backend, entry }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Timed out waiting for the GPU')), 90_000)
      }),
    ])
    if (errors.length) throw new Error(errors.join('\n'))
    return result
  } finally {
    clearTimeout(timeout)
    await page.close()
  }
}

if (playwrightModule === '--help') {
  console.log(
    usage +
      '\nUse the local Playwright index.mjs or index.js and a Chromium executable.\nChecks 1 and 13 feelings on WebGPU and WebGL2. Exit 1 is a failure, 2 means a backend is unavailable.',
  )
} else {
  if (!playwrightModule || !chrome) throw new Error('Usage: ' + usage)
  await withRendererBrowser(
    playwrightModule,
    chrome,
    async (browser, origin) => {
      const results = []
      for (const backend of ['WebGPU', 'WebGL2']) {
        try {
          results.push({ requested: backend, ...(await checkBackend(browser, origin, backend)) })
        } catch (error) {
          results.push({ requested: backend, status: 'failed', message: error.message })
        }
      }
      console.log(JSON.stringify(results, null, 2))
      if (results.some((row) => row.status === 'failed')) process.exitCode = 1
      else if (results.some((row) => row.status === 'unavailable')) process.exitCode = 2
    },
    {
      configFile: false,
      logLevel: 'error',
      plugins: [inputs],
      optimizeDeps: { entries: [skyMaterial, moodSamples] },
    },
  )
}
