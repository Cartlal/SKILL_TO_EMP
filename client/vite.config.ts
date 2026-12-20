import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo.png', 'logo-mark.png', 'logo-small.png'],
      manifest: {
        name: 'Udyog Setu - Prove your skill',
        short_name: 'Udyog Setu',
        description: 'Prove your skill. Cross the bridge to work. Adaptive skill challenges, signed Ed25519 credentials, roadmaps and blind recruiter search.',
        theme_color: '#111111',
        background_color: '#FFFFFF',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,ico,png}'],
        // The face-check runtime is large and only needed inside an exam, so it is fetched on demand, not pre-cached.
        globIgnores: ['mediapipe/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//]
      }
    })
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5000' }
  }
});
