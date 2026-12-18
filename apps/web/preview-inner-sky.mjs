// Local comparison only. Build just this pane and its renderer instead of mounting
// the other 14 canvases in every frame. No app login, live data, or .env needed.
// From the workspace root: PORT=4122 node apps/web/preview-inner-sky.mjs
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { build, preview } from 'vite'
const root = fileURLToPath(new URL('.', import.meta.url))
const port = Number(process.env.PORT ?? 4122)
const other = Number(process.env.TWIN_PORT ?? 0)
const twin =
  Number.isInteger(other) && other > 0 && other < 65536
    ? 'http://localhost:' + other + '/design#inner-sky'
    : ''
const title = 'B · 기억의 은하'
const outDir = resolve(root, 'node_modules/.cache/inner-sky')
const entry = resolve(root, 'src/main.tsx')
const appCode = `
import { createRoot } from 'react-dom/client'
import { defaultThemeKey } from '@cosimosi/ui'
import { InnerSkyPanel } from './pages/design/ui/inner-sky-panel.tsx'
import { WebI18nProvider } from './app/providers/i18n-provider.tsx'
import './app/styles/index.css'
document.documentElement.dataset.theme = defaultThemeKey
createRoot(document.getElementById('root'), {onUncaughtError: window.previewError}).render(
  <WebI18nProvider locale="ko">
    <InnerSkyPanel />
  </WebI18nProvider>
)
`
const shell = `<!doctype html>
<html lang="ko" data-twin="${twin}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · One Universe</title>
<style>
html,body{margin:0;overflow:hidden;background:#0a0a12;color:#e5e3ff;color-scheme:dark}
#inner-sky{padding:0;box-sizing:border-box}
#loading{display:grid;place-items:center;min-height:78vh;font:16px system-ui;color:#cac9e4}
#notice{position:fixed;z-index:10000;max-width:90%;inset:auto 4% 4%;color:#ffdedc;background:#381b28;padding:15px;border-radius:12px;overflow-wrap:anywhere;font:15px/1.5 system-ui}
</style>
<script>
window.previewError=function(e){
 const notice=document.getElementById('notice')
 const message=String(e?.message||e||'알 수 없는 오류').slice(0,350)
 if(notice){notice.textContent='시안을 불러오지 못했습니다. '+message;notice.hidden=false}
 console.error(e)
}
addEventListener('error',function(e){if(e.message)window.previewError(e.message);else if(e.target?.tagName==='SCRIPT')window.previewError('스크립트 로드 실패')},true)
addEventListener('unhandledrejection',function(e){window.previewError(e.reason)})
</script>
</head>
<body>
<main id="inner-sky" aria-label="${title}">
<div id="root"><div id="loading" role="status">${title} · 별을 불러오는 중…</div></div>
</main>
<aside id="notice" role="alert" hidden></aside>
<script type="module" src="/src/main.tsx"></script>
</body>
</html>`
await build({
  root,
  publicDir: false,
  envDir: false,
  logLevel: 'warn',
  plugins: [
    {
      name: 'inner-sky-local-only',
      enforce: 'pre',
      load(id) {
        if (id === entry) return appCode
      },
      transformIndexHtml: {
        order: 'pre',
        handler() {
          return shell
        },
      },
    },
  ],
  build: {
    outDir,
    emptyOutDir: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 4500,
    assetsInlineLimit: 4096,
  },
})

const server = await preview({
  root,
  configFile: false,
  envDir: false,
  publicDir: false,
  build: { outDir },
  preview: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    open: false,
    headers: { 'Cache-Control': 'no-store' },
  },
})
server.printUrls()
