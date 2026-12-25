import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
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
const precache = all.filter(f => !f.startsWith('media/') && f !== 'sw.js');
const hash = crypto.createHash('sha1').update(precache.map(f => {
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
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('math-wb-v4-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 非本工作台作用域请求不拦截
  event.respondWith(
    (req.mode === 'navigate' ? caches.match('./index.html').then(h => h || caches.match(req)) : caches.match(req)).then(hit => {
      if (hit) return hit;
      return fetch(req).then(resp => {
        if (resp && resp.ok && resp.type === 'basic' && url.pathname.includes('/media/')) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => c.put(req, clone));
        }
        return resp;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
`;
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
console.log(`SW built: precache ${precache.length} files (media cached on demand), cache key math-wb-v4-${version}-${hash}`);
