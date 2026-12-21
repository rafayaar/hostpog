import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const api = 'http://localhost:8080';

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // In production the server hosts the built files under /app/.
  base: command === 'build' ? '/app/' : '/',
  build: { outDir: '../server/public/app', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    proxy: {
      '/api': api,
      '/ws': { target: api, ws: true },
      '/hostpog.js': api,
      '/widget-preview.html': api,
      '/sw.js': api,
      '/manifest.webmanifest': api,
      '/apple-touch-icon.png': api,
    },
  },
}));
