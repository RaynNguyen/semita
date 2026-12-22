import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), tailwindcss()],
  // `npm run me` loads your own private file into the dev server. A build never holds it, whatever the mode.
  define: { __ME__: command === 'serve' && mode === 'me' ? readFileSync('private/me.json', 'utf8') : 'null' },
  // The local model, started with ai/serve.sh. Nothing leaves this Mac.
  server: { proxy: { '/ai': { target: 'http://127.0.0.1:8010', rewrite: (path) => path.slice(3) } } },
}))
