import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The local model, started with ai/serve.sh. Nothing leaves this Mac.
  server: { proxy: { '/ai': { target: 'http://127.0.0.1:8010', rewrite: (path) => path.slice(3) } } },
})
