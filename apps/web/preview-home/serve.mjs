// Run only in the local comparison trees. Build the real app with in-memory RPC and auth.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { build, preview } from 'vite'
const root = fileURLToPath(new URL('../', import.meta.url))
const port = Number(process.env.PORT ?? 52890)
const outDir = resolve(root, 'node_modules/.cache/home-preview')
const entry = resolve(root, 'src/main.tsx')
const label = '기억의 은하'
await build({
  root,
  envDir: false,
  logLevel: 'warn',
  define: { 'import.meta.env.VITE_MEMORY_GALAXY': JSON.stringify('1') },
  plugins: [
    {
      name: 'local-home-session',
      enforce: 'pre',
      transform(code, id) {
        if (id !== entry) return
        if (!code.includes('<App />')) throw new Error('Expected the product App entry')
        return (
          "import { previewProps } from '../preview-home/session.ts'\n" +
          code.replace('<App />', '<App {...previewProps} />')
        )
      },
      transformIndexHtml(html) {
        return html.replace(
          /<title>.*?<\/title>/,
          '<title>cosimosi · ' + label + ' · 미리보기</title>',
        )
      },
    },
  ],
  build: { outDir, emptyOutDir: true, reportCompressedSize: false },
})
const server = await preview({
  root,
  configFile: false,
  envDir: false,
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
