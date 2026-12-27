import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => ({
  plugins: [preact()],
  base: './',
  worker: { format: 'es' },
  define: {
    __SINGLE_FILE__: JSON.stringify(mode === 'single'),
    // 登录后端地址：默认同源（Nginx 把 /auth/* 反代到 oidc-server）。
    // 若后端部署在别的域名，构建时设置 VITE_OIDC_BASE=https://api.example.com 即可。
    __OIDC_API_BASE__: JSON.stringify(process.env.VITE_OIDC_BASE || ''),
    // 云函数文件后缀：常规反代/Django 为 ''（默认），热铁盒云函数直连为 '.node.js'。
    __OIDC_FILE_SUFFIX__: JSON.stringify(process.env.VITE_OIDC_FILE_SUFFIX || '')
  },
  build: {
    outDir: mode === 'single' ? 'dist-single/stage' : 'dist',
    target: 'es2020',
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: mode === 'single' ? 100000000 : 4096,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      // V5.2：Web 模式双入口 —— index.html（桌面，手机访问自动切手机壳）+ mobile.html（手机端网页专属入口）
      input: mode === 'single' ? undefined : {
        main: path.resolve(ROOT_DIR, 'index.html'),
        mobile: path.resolve(ROOT_DIR, 'mobile.html')
      },
      output: {
        // Web 模式：KaTeX 单独成块、视图按路由分包；单文件模式必须全部内联进一个入口（file:// 读不到额外 chunk）
        manualChunks: mode === 'single' ? undefined : (id) => {
          if (id.includes('node_modules/katex')) return 'katex';
          return undefined;
        }
      }
    }
  }
}));
