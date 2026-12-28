import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = process.env.SW_DIST_DIR ? path.resolve(process.env.SW_DIST_DIR) : path.join(ROOT, 'dist');
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).versionName;

function walk(dir) {
  let out = [];
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) out = out.concat(walk(p));
    else out.push(path.relative(DIST, p).split(path.sep).join('/'));
  }
  return out;
}

const all = walk(DIST);
// 宋浩 750 题图分包（sh750/packs/*.js 共约 28MB）不进 install 预缓存：首次渲染到某题时按需加载，
// 加载后由 fetch 处理按需写入 Cache Storage，避免首访一次性下载全部题图。
const precache = all.filter(f => !f.startsWith('media/') && !f.startsWith('sh750/') && f !== 'sw.js');
// 版本哈希覆盖 dist 内除 sw.js 外的所有文件（含不预缓存的 media/ 与 sh750/ 题图分包）：
// 这样题图分包或按需缓存资源更新时缓存键也会变化，activate 会清掉旧缓存，避免命中过期的运行时缓存。
const hash = crypto.createHash('sha1').update(all.filter(f => f !== 'sw.js').map(f => {
  const b = fs.readFileSync(path.join(DIST, f));
  return f + ':' + crypto.createHash('md5').update(b).digest('hex');
}).join('|')).digest('hex').slice(0, 12);

const sw = `/* 高数工作台 V4 PWA Service Worker — 版本 ${version} (${hash}) */
const CACHE = 'math-wb-v4-${version}-${hash}';
const PRECACHE = ${JSON.stringify(precache.map(f => './' + f))};

self.addEventListener('install', (event) => {
  // 故意不自动 skipWaiting：避免用户在模考途中被强制刷新。更新由页面弹条确认后发送 SKIP_WAITING。
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      const ok = await Promise.all(PRECACHE.map(url => cache.add(url).then(() => true, () => false)));
      if (ok.includes(false)) throw new Error('SW 预缓存存在 404/网络失败，拒绝激活不完整缓存');
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // 清掉 Cache Storage 中除当前版本外的全部旧缓存（含 v3 的 wb-v30-* 与历史 math-wb-v4-*），
  // 只清 HTTP 资源缓存桶，绝不触碰 IndexedDB / localStorage 中的用户学习记录。
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 登录态与云同步接口永不走 SW 缓存：直接放行由浏览器原生网络处理，避免旧登录状态/旧备份缓存污染
  if (url.pathname.indexOf('/auth/') !== -1 || url.pathname.indexOf('/api/') !== -1) return;
  // 页面导航走「网络优先」：在线时永远拿到最新 HTML，避免被旧 HTML 缓存卡住；
  // 断网时按入口分别回退预缓存：mobile.html（V5.2 手机端网页专属）→ ./mobile.html，其余 → ./index.html。
  if (req.mode === 'navigate') {
    const isMobileEntry = url.pathname.endsWith('/mobile.html');
    const cacheKey = isMobileEntry ? './mobile.html' : './index.html';
    event.respondWith(
      fetch(req).then(resp => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => { c.put(cacheKey, clone); });
        }
        return resp;
      }).catch(() => caches.match(cacheKey).then(h => h || caches.match(req)))
    );
    return;
  }
  // 静态资源（JS/CSS 文件名带内容哈希）与媒体走缓存优先、未命中回源
  event.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(resp => {
        if (resp && resp.ok && resp.type === 'basic' && (url.pathname.includes('/media/') || url.pathname.includes('/sh750/packs/'))) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => c.put(req, clone));
        }
        return resp;
      }).catch(() => Response.error());
    })
  );
});
`;
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
console.log(`SW built: precache ${precache.length} files (media cached on demand), cache key math-wb-v4-${version}-${hash}`);
