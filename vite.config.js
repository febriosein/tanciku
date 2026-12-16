import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { aiProxyPlugin } from './server/viteAiProxy.js'

const root = fileURLToPath(new URL('.', import.meta.url))

// Daftar file hasil build (JS/CSS/gambar di /assets) untuk disimpan service worker saat install,
// supaya aplikasi bisa dibuka offline sejak kunjungan pertama (lihat public/sw.js)
const precacheManifestPlugin = () => ({
  name: 'tanciku-precache-manifest',
  apply: 'build',
  generateBundle(_options, bundle) {
    const files = Object.keys(bundle)
      .filter((name) => name.startsWith('assets/') && !name.endsWith('.map'))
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
    plugins: [
      react(),
      aiProxyPlugin({ serverKey: env.DEPLOY_API_KEY || process.env.DEPLOY_API_KEY }),
      precacheManifestPlugin(),
    ],
  }
})
