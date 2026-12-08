import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the site from https://<user>.github.io/<repo>/,
// so assets must be resolved relative to the repo name.
// https://vite.dev/config/
export default defineConfig({
  base: '/wanikani-dashboard/',
  plugins: [
    react(),
    VitePWA({
      // Our own service worker (src/sw.ts), for the background check-in.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'WaniKani Dashboard',
        short_name: 'WK Dashboard',
        description: 'Weekly WaniKani activity, mistakes and study check-ins.',
        theme_color: '#5b5bd6',
        background_color: '#111117',
        display: 'standalone',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,ico}'] },
      devOptions: { enabled: true, type: 'module' },
    }),
  ],
})
