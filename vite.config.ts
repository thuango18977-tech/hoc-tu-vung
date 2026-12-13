/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    // Installable app + offline: every built file is precached by a service worker.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'sample-vocab.json'],
      manifest: {
        name: 'Học từ vựng',
        short_name: 'Từ vựng',
        description: 'Học từ vựng tiếng Anh với collocation, ví dụ và ôn tập FSRS',
        lang: 'vi',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a1122',
        theme_color: '#2563eb',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,json,woff2}'],
        // The sentence data (~1.9 MB) is not installed up front: it is fetched on the first lookup, then kept for offline use.
        globIgnores: ['**/data/tatoeba-*.json'],
        runtimeCaching: [{
          urlPattern: /\/data\/tatoeba-[^/]*\.json$/,
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'sentence-data', expiration: { maxEntries: 2 } },
        }],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  // Large data files (CEFR table) ship as one JSON.parse string: smaller and faster than a JS object literal.
  json: { stringify: true },
  test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'] },
});
