import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { aiProxyPlugin } from './server/viteAiProxy.js'

const root = fileURLToPath(new URL('.', import.meta.url))

// Versi & kode commit yang tampil di Pengaturan, untuk memastikan HP sudah memakai versi terbaru
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const commit = () => {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return '' // dibangun di luar repositori git
  }
}

// Ditarik jsPDF untuk fitur yang tidak dipakai Tanciku (HTML/SVG → PDF); tidak perlu disimpan offline
const UNUSED_BY_APP = /node_modules[\\/](html2canvas|dompurify|canvg)[\\/]/

// Daftar file hasil build (JS/CSS/gambar di /assets) untuk disimpan service worker saat install,
// supaya aplikasi bisa dibuka offline sejak kunjungan pertama (lihat public/sw.js)
const precacheManifestPlugin = () => ({
  name: 'tanciku-precache-manifest',
  apply: 'build',
  generateBundle(_options, bundle) {
    const files = Object.keys(bundle)
      .filter((name) => name.startsWith('assets/') && !name.endsWith('.map'))
      .filter((name) => !UNUSED_BY_APP.test(bundle[name].facadeModuleId || ''))
      .map((name) => `/${name}`)
      .sort()
    this.emitFile({
      type: 'asset',
      fileName: 'precache-manifest.json',
      source: JSON.stringify({ files }, null, 2),
    })
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Awalan '' = ikut memuat variabel tanpa awalan VITE_ (mis. DEPLOY_API_KEY).
  // Variabel ini hanya dipakai proxy di sisi server dan TIDAK masuk ke kode browser.
  const env = loadEnv(mode, root, '')

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __APP_COMMIT__: JSON.stringify(commit()),
    },
    plugins: [
      react(),
      aiProxyPlugin({ serverKey: env.DEPLOY_API_KEY || process.env.DEPLOY_API_KEY }),
      precacheManifestPlugin(),
    ],
  }
})
