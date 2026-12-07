import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 8765,
    host: true
  },
  preview: {
    port: 8765,
    host: true
  },
  build: {
    outDir: 'dist',
    assetsDir: 'static',
    sourcemap: false
  }
});
