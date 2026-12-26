import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['src/**/*.test.{ts,tsx}'] },
  base: '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'UGN Radio',
        short_name: 'UGN Radio',
        description: 'Beyond the Frequency — UGN Radio',
        theme_color: '#050711',
        background_color: '#050711',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [{ src: '/ugn-radio.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,ico,webp}'] }
    })
  ],
})
