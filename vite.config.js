import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { aiProxyPlugin } from './server/viteAiProxy.js'

const root = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Awalan '' = ikut memuat variabel tanpa awalan VITE_ (mis. DEPLOY_API_KEY).
  // Variabel ini hanya dipakai proxy di sisi server dan TIDAK masuk ke kode browser.
  const env = loadEnv(mode, root, '')

  return {
    plugins: [
      react(),
      aiProxyPlugin({ serverKey: env.DEPLOY_API_KEY || process.env.DEPLOY_API_KEY }),
    ],
  }
})
