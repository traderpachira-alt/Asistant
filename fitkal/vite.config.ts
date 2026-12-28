import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Fitkal, Asistan ile aynı GitHub Pages sitesinde /<repo-adı>/fitkal/ yolunda yayınlanır.
const base = `${process.env.BASE_PATH || '/'}fitkal/`;
const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  base,
  define: {
    __APP_VERSION__: JSON.stringify(`${process.env.npm_package_version ?? '1.0.0'}${process.env.GITHUB_SHA ? '-' + process.env.GITHUB_SHA.slice(0, 7) : ''}`),
  },
  build: {
    outDir: fileURLToPath(new URL('../dist/fitkal', import.meta.url)),
    emptyOutDir: true,
  },
  server: { port: 5174 },
  preview: { port: 4175 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        id: base,
        name: 'Fitkal',
        short_name: 'Fitkal',
        description: 'Spor ve günlük yaşam takibi',
        lang: 'tr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f5fa',
        theme_color: '#0a1c3c',
        icons: [
          { src: 'icons/icon-192.png?v=4', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png?v=4', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: 'index.html',
        cacheId: 'fitkal',
      },
    }),
  ],
});
