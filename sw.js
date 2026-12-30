/* 高数工作台 V4 PWA Service Worker — 版本 4.6.0 (00484ddfeb13) */
const CACHE = 'math-wb-v4-4.6.0-00484ddfeb13';
const PRECACHE = ["./about.css","./about.html","./about.js","./assets/KaTeX_AMS-Regular-BQhdFMY1.woff2","./assets/KaTeX_AMS-Regular-DMm9YOAa.woff","./assets/KaTeX_AMS-Regular-DRggAlZN.ttf","./assets/KaTeX_Caligraphic-Bold-ATXxdsX0.ttf","./assets/KaTeX_Caligraphic-Bold-BEiXGLvX.woff","./assets/KaTeX_Caligraphic-Bold-Dq_IR9rO.woff2","./assets/KaTeX_Caligraphic-Regular-CTRA-rTL.woff","./assets/KaTeX_Caligraphic-Regular-Di6jR-x-.woff2","./assets/KaTeX_Caligraphic-Regular-wX97UBjC.ttf","./assets/KaTeX_Fraktur-Bold-BdnERNNW.ttf","./assets/KaTeX_Fraktur-Bold-BsDP51OF.woff","./assets/KaTeX_Fraktur-Bold-CL6g_b3V.woff2","./assets/KaTeX_Fraktur-Regular-CB_wures.ttf","./assets/KaTeX_Fraktur-Regular-CTYiF6lA.woff2","./assets/KaTeX_Fraktur-Regular-Dxdc4cR9.woff","./assets/KaTeX_Main-Bold-Cx986IdX.woff2","./assets/KaTeX_Main-Bold-Jm3AIy58.woff","./assets/KaTeX_Main-Bold-waoOVXN0.ttf","./assets/KaTeX_Main-BoldItalic-DxDJ3AOS.woff2","./assets/KaTeX_Main-BoldItalic-DzxPMmG6.ttf","./assets/KaTeX_Main-BoldItalic-SpSLRI95.woff","./assets/KaTeX_Main-Italic-3WenGoN9.ttf","./assets/KaTeX_Main-Italic-BMLOBm91.woff","./assets/KaTeX_Main-Italic-NWA7e6Wa.woff2","./assets/KaTeX_Main-Regular-B22Nviop.woff2","./assets/KaTeX_Main-Regular-Dr94JaBh.woff","./assets/KaTeX_Main-Regular-ypZvNtVU.ttf","./assets/KaTeX_Math-BoldItalic-B3XSjfu4.ttf","./assets/KaTeX_Math-BoldItalic-CZnvNsCZ.woff2","./assets/KaTeX_Math-BoldItalic-iY-2wyZ7.woff","./assets/KaTeX_Math-Italic-DA0__PXp.woff","./assets/KaTeX_Math-Italic-flOr_0UB.ttf","./assets/KaTeX_Math-Italic-t53AETM-.woff2","./assets/KaTeX_SansSerif-Bold-CFMepnvq.ttf","./assets/KaTeX_SansSerif-Bold-D1sUS0GD.woff2","./assets/KaTeX_SansSerif-Bold-DbIhKOiC.woff","./assets/KaTeX_SansSerif-Italic-C3H0VqGB.woff2","./assets/KaTeX_SansSerif-Italic-DN2j7dab.woff","./assets/KaTeX_SansSerif-Italic-YYjJ1zSn.ttf","./assets/KaTeX_SansSerif-Regular-BNo7hRIc.ttf","./assets/KaTeX_SansSerif-Regular-CS6fqUqJ.woff","./assets/KaTeX_SansSerif-Regular-DDBCnlJ7.woff2","./assets/KaTeX_Script-Regular-C5JkGWo-.ttf","./assets/KaTeX_Script-Regular-D3wIWfF6.woff2","./assets/KaTeX_Script-Regular-D5yQViql.woff","./assets/KaTeX_Size1-Regular-C195tn64.woff","./assets/KaTeX_Size1-Regular-Dbsnue_I.ttf","./assets/KaTeX_Size1-Regular-mCD8mA8B.woff2","./assets/KaTeX_Size2-Regular-B7gKUWhC.ttf","./assets/KaTeX_Size2-Regular-Dy4dx90m.woff2","./assets/KaTeX_Size2-Regular-oD1tc_U0.woff","./assets/KaTeX_Size3-Regular-CTq5MqoE.woff","./assets/KaTeX_Size3-Regular-DgpXs0kz.ttf","./assets/KaTeX_Size4-Regular-BF-4gkZK.woff","./assets/KaTeX_Size4-Regular-DWFBv043.ttf","./assets/KaTeX_Size4-Regular-Dl5lxZxV.woff2","./assets/KaTeX_Typewriter-Regular-C0xS9mPB.woff","./assets/KaTeX_Typewriter-Regular-CO6r4hn1.woff2","./assets/KaTeX_Typewriter-Regular-D3Ib7_Hf.ttf","./assets/MemoryViews-BKOpbUgu.js","./assets/PracticeViews-BLPQHgwp.js","./assets/QuestionCard--S8qOcIC.js","./assets/ResourceView-OXkvMqnA.js","./assets/StudyViews-7UyfuRn8.js","./assets/SubjectTabs-Bv1sFtfQ.js","./assets/SystemViews-mPRrhtKU.js","./assets/V5Views-BiRBmKFk.js","./assets/katex-DdcTn_2h.js","./assets/main-BeovysK9.js","./assets/style-DXOLumrx.css","./assets/worker-CX8gE8g4.js","./brand/e-era-logo.jpg","./content/core.json","./content/derivations.json","./content/exams.json","./content/kp.json","./content/maps.json","./content/media.json","./content/questions.json","./content/videos.json","./download.html","./icons/_sheet.png","./icons/app-icon-128.png","./icons/app-icon-180.png","./icons/app-icon-192.png","./icons/app-icon-256.png","./icons/app-icon-512.png","./icons/app-icon-maskable-512.png","./icons/app-icon.png","./icons/favicon.ico","./icons/ic_launcher_bg.png","./icons/ic_launcher_fg.png","./icons/icon-192.png","./icons/icon-512.png","./icons/ios-1024.png","./index.html","./manifest-mobile.webmanifest","./manifest.webmanifest","./mobile.html","./rdy/s/hq1-01.webp","./rdy/s/hq1-02.webp","./rdy/s/hq1-03.webp","./rdy/s/hq1-04.webp","./rdy/s/hq1-05.webp","./rdy/s/hq1-06.webp","./rdy/s/hq1-07.webp","./rdy/s/hq1-08.webp","./rdy/s/hq1-09.webp","./rdy/s/hq1-10.webp","./rdy/s/hq1-11.webp","./rdy/s/hq1-12.webp","./rdy/s/hq1-13.webp","./rdy/s/hq1-14.webp","./rdy/s/hq1-15.webp","./rdy/s/hq1-16.webp","./rdy/s/hq1-17.webp","./rdy/s/hq1-18.webp","./rdy/s/hq1-19.webp","./rdy/s/hq1-20.webp","./rdy/s/hq1-21.webp","./rdy/s/hq1-22.webp","./rdy/s/hq1-23.webp","./rdy/s/hq1-24.webp","./rdy/s/hq1-25.webp","./rdy/s/hq1-26.webp","./rdy/s/hq1-27.webp","./rdy/s/hq1-28.webp","./rdy/s/hq1-29.webp","./rdy/s/hq1-30.webp","./trio/index.html","./trio/trio.css","./trio/trio.js"];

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
