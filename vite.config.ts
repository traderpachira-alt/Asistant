import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages altında /<repo-adı>/ yolunda yayınlanır. Workflow BASE_PATH verir.
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(`${process.env.npm_package_version ?? '1.0.0'}${process.env.GITHUB_SHA ? '-' + process.env.GITHUB_SHA.slice(0, 7) : ''}`),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        name: 'Asistan',
        short_name: 'Asistan',
        description: 'Seans, danışan ve ödeme takibi',
        lang: 'tr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f6f8',
        theme_color: '#2f6f6a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: 'index.html',
        // Fitkal ayrı repoya taşındı; eski /fitkal/ adresindeki yönlendirme sayfasına karışma
        navigateFallbackDenylist: [/\/fitkal(\/|$)/],
        globIgnores: ['fitkal/**'],
        importScripts: ['sw-migrate.js'],
      },
    }),
  ],
});
