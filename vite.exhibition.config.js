import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(rootDir, 'dist-exhibition')

/** Emit `index.html` (Vite would otherwise keep `exhibition.html`). */
function renameExhibitionHtml() {
  return {
    name: 'rename-exhibition-html',
    closeBundle() {
      const from = path.join(outDir, 'exhibition.html')
      const to = path.join(outDir, 'index.html')
      if (fs.existsSync(from)) fs.renameSync(from, to)
    },
  }
}

/**
 * Exhibition-only build: assets under `/exhibition/assets/…`
 * so another host can proxy only `location /exhibition/`.
 *
 *   npm run build:exhibition  →  dist-exhibition/
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const ordersTarget = (env.VITE_ORDERS_BASE_URL || '').replace(/\/$/, '')

  const proxy = {}
  if (ordersTarget) {
    proxy['/orders-api'] = {
      target: ordersTarget,
      changeOrigin: true,
      secure: true,
      rewrite: (p) => p.replace(/^\/orders-api/, ''),
    }
  }

  return {
    base: '/exhibition/',
    plugins: [react(), renameExhibitionHtml()],
    build: {
      outDir: 'dist-exhibition',
      emptyOutDir: true,
      rollupOptions: {
        input: path.resolve(rootDir, 'exhibition.html'),
      },
    },
    server: {
      proxy: Object.keys(proxy).length ? proxy : undefined,
    },
  }
})
