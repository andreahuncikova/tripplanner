import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// The local server the dev proxy talks to. The end-to-end tests run their own server on another port (e2e/).
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000'

export default defineConfig({
  // Code shared with the server, e.g. @shared/money (the same path as in tsconfig.app.json)
  resolve: { alias: { '@shared': fileURLToPath(new URL('../shared', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable on phones (PWA): a web app manifest with the icons,
    // and a service worker that keeps the app's own files, so it opens fast and even without internet.
    VitePWA({
      registerType: 'autoUpdate',      // a new version is used as soon as it is deployed
      injectRegister: 'script',        // a separate registerSW.js file, allowed by our Content-Security-Policy
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png', 'splash.css', 'splash.js'],
      manifest: {
        name: 'TripPlanner',
        short_name: 'TripPlanner',
        description: 'Plan a trip with your friends: destination, dates, stays and costs in one place.',
        lang: 'en',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        background_color: '#485978',   // the phone's own splash, the same blue as our start-up animation (public/splash.css)
        theme_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Only the app's own files are kept offline. Trip data always comes live from the server.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webmanifest}'],
        // Only chat apps read the share image (index.html), so phones do not need to keep it
        globIgnores: ['og-image.jpg'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/],
      },
    }),
  ],
  server: {
    // In development, send API and socket requests to the local server,
    // so the browser sees one origin and no CORS setup is needed.
    proxy: {
      '/api': apiTarget,
      '/socket.io': { target: apiTarget, ws: true },
    },
  },
})
