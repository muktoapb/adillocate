import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes /sw.js with the list of files in this build, so that every page works after the first visit. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // Browsers need only one format and the Latin letters; other font files load when they are used.
        const built = Object.keys(bundle).filter((f) => f !== 'index.html' && (!f.endsWith('.woff2') || /-latin-wdth-normal/.test(f)) && !f.endsWith('.map'))
        const files = ['/index.html', '/manifest.webmanifest', '/icons/icon-192.png', ...built.map((f) => `/${f}`)].sort()
        const page = bundle['index.html']
        const version = createHash('sha256').update(files.join()).update(page?.type === 'asset' ? page.source : '').digest('hex').slice(0, 12)
        const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
          .replace('__FILES__', JSON.stringify(files)).replace('__VERSION__', version)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: { proxy: { '/api': 'http://localhost:8000' } },
  preview: { proxy: { '/api': 'http://localhost:8000' } },
})
