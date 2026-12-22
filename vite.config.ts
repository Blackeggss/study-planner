import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base はホスティング先に合わせる（GitHub Pages なら '/study-planner/'）
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '勉強計画',
        short_name: '勉強計画',
        lang: 'ja',
        display: 'standalone',
        start_url: '.',
        background_color: '#ffffff',
        theme_color: '#1f1f1f',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], importScripts: ['push-sw.js'] },
    }),
  ],
})
