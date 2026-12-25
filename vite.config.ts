import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import path from 'node:path';

export default defineConfig(({ mode }) => ({
  plugins: [preact()],
  base: './',
  worker: { format: 'es' },
  define: {
    __SINGLE_FILE__: JSON.stringify(mode === 'single')
  },
  build: {
    outDir: mode === 'single' ? 'dist-single/stage' : 'dist',
    target: 'es2020',
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: mode === 'single' ? 100000000 : 4096,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  }
}));
