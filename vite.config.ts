import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { connect } from './server/connect.ts'
import { zipFolder } from './server/zip.ts'

// Without this, any website or other local app open in the browser could load the private questions as a script. Only following a link here is allowed.
const localOnly: Plugin = {
  name: 'local-only',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site'])) || req.headers['sec-fetch-mode'] === 'navigate') return next()
      res.statusCode = 403
      res.end()
    })
  },
}

/** The extension students download from Courses & accounts. */
const extension: Plugin = { name: 'extension', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'semita-extension.zip', source: zipFolder('extension', 'semita-extension') }) } }

export default defineConfig(({ command, mode }) => ({
  plugins: [localOnly, extension, mode === 'me' && connect, react(), tailwindcss()],
  // `npm run me` loads your own private file into the dev server. A build never holds it, whatever the mode.
  define: { __ME__: command === 'serve' && mode === 'me' ? readFileSync('private/me.json', 'utf8') : 'null' },
  // The local model, started with ai/serve.sh. Nothing leaves this Mac.
  server: { headers: { 'Content-Security-Policy': "frame-ancestors 'none'" }, proxy: { '/ai': { target: 'http://127.0.0.1:8010', rewrite: (path) => path.slice(3) } } },
}))
