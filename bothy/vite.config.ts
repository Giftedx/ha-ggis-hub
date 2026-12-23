import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // playable from any folder on any static host
  server: { port: 3010, fs: { allow: ['..'] } },
  build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
