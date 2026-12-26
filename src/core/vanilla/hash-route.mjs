// 原生 JavaScript（三件套）· Hash 路由纯函数
export function parseViewHash(hash, validIds) {
  const h = String(hash || '').replace(/^#\/?/, '').split('?')[0];
  const ids = Array.isArray(validIds) ? validIds : [];
  return h && ids.includes(h) ? h : null;
}

export function buildViewHash(view) {
  return `#/${view}`;
}
