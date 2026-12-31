import { render } from 'preact';
import 'katex/dist/katex.min.css';
import './styles.css';
import './styles/v45-edition.css';
import './styles/v46-polish.css';
import './styles/v47-editorial.css';
import './styles/palette-2026.css';
import { initInstallPromptCapture } from './lib/installPrompt';

// v4.5：在 render 与 store.init 之前尽早捕获 beforeinstallprompt，防止安装事件丢失
initInstallPromptCapture();

import { App } from './App';
import { store } from './store';

// App 内部轻量事件桥（移动端抽屉直接修改字段时触发重绘）
import { useEffect, useReducer } from 'preact/hooks';

// 监听自定义事件触发 store 订阅者刷新
window.addEventListener('v4-force-render', () => {
  (store as any).emit();
});

const media = window.matchMedia('(prefers-color-scheme: dark)');
media.addEventListener('change', () => {
  if (store.state?.settings?.theme === 'system') { store.applySettings(); (store as any).emit(); }
});

store.init().then(() => {
  render(<App />, document.getElementById('app')!);
  window.MathCoreAndroid?.notifyReady?.();
}).catch(e => {
  console.error('V4 启动失败', e);
  render(<App />, document.getElementById('app')!);
  window.MathCoreAndroid?.notifyReady?.();
});
