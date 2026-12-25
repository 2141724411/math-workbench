import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import path from 'node:path';

export default defineConfig(({ mode }) => ({
  plugins: [preact()],
  base: './',
  worker: { format: 'es' },
  define: {
    __SINGLE_FILE__: JSON.stringify(mode === 'single'),
    // 登录后端地址：默认同源（Nginx 把 /auth/* 反代到 oidc-server）。
    // 若后端部署在别的域名，构建时设置 VITE_OIDC_BASE=https://api.example.com 即可。
    __OIDC_API_BASE__: JSON.stringify(process.env.VITE_OIDC_BASE || '')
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
