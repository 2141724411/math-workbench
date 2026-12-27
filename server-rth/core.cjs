/**
 * 因为热爱 · 所以数学 —— 热铁盒（Retinbox）云函数 OIDC 登录 + 云端学习备份核心
 *
 * 设计约束（依据热铁盒官方文档与线上约束）：
 *  - 只用 Node 内置 crypto / querystring 与全局 fetch，不使用第三方 npm 包；
 *  - 不依赖跨文件 require（规避「网站文本总量 >4MB 限制引入其他文件」的限制），
 *    由 scripts/build-rth-functions.mjs 把本文件内联打包成自包含的 .node.js 入口；
 *  - Client Secret 不硬编码进代码：优先 config.clientSecret，否则运行时从 KV 读取（键 cfg_oidc_secret）；
 *  - 不在代码里调用 console.log（热铁盒文档将 console.log 列为输出途径之一，避免污染 HTTP 响应体）。
 */
'use strict';

const crypto = require('crypto');
const querystring = require('querystring');

const COOKIE_SESSION = 'mw_sid';
const COOKIE_TX = 'mw_oauth_tx';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60;
const TX_TTL_SEC = 10 * 60;
const KEEP_REVISIONS = 10;
const CHUNK_MAX_CHARS = 15000; // 同时满足「≤65535 字符」
const CHUNK_MAX_BYTES = 48000; // 与「TEXT 列 ≤65535 字节」双保险
const DEFAULT_MAX_STORE_BYTES = 3 * 1024 * 1024; // 单份备份 JSON UTF-8 上限 3MB

function sha256Hex(s) {
  return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
}
function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}
function fromB64url(str) {
  return Buffer.from(String(str), 'base64url');
}
function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}
function safeEqual(a, b) {
  const ba = Buffer.from(String(a == null ? '' : a), 'utf8');
  const bb = Buffer.from(String(b == null ? '' : b), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value == null ? '' : String(value))}`];
  parts.push(`Path=${opts.path || '/'}`);
  if (typeof opts.maxAge === 'number') parts.push(`Max-Age=${Math.floor(opts.maxAge)}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  parts.push(`SameSite=${opts.sameSite || 'Lax'}`);
  if (opts.secure !== false) parts.push('Secure');
  return parts.join('; ');
}

function parseCookieHeader(str) {
  const out = {};
  if (!str || typeof str !== 'string') return out;
  for (const pair of str.split(';')) {
    const idx = pair.indexOf('=');
    if (idx < 0) continue;
    const k = pair.slice(0, idx).trim();
    let v = pair.slice(idx + 1).trim();
    try { v = decodeURIComponent(v); } catch {}
    if (k && !(k in out)) out[k] = v;
  }
  return out;
}

function getCookie(ctx, name) {
  if (ctx.cookies && ctx.cookies[name] != null) return String(ctx.cookies[name]);
  const fromHeader = parseCookieHeader((ctx.headers || {}).cookie || (ctx.headers || {}).Cookie);
  return fromHeader[name] || null;
}

/** 按码点切片，保证每片字符数 ≤ maxChars 且 UTF-8 字节数 ≤ maxBytes */
function chunkString(str, maxChars = CHUNK_MAX_CHARS, maxBytes = CHUNK_MAX_BYTES) {
  const chunks = [];
  let cur = '';
  let curChars = 0;
  let curBytes = 0;
  for (const ch of str) {
    const cb = Buffer.byteLength(ch, 'utf8');
    if (cur && (curChars + ch.length > maxChars || curBytes + cb > maxBytes)) {
      chunks.push(cur);
      cur = '';
      curChars = 0;
      curBytes = 0;
    }
    cur += ch;
    curChars += ch.length;
    curBytes += cb;
  }
  if (cur || chunks.length === 0) chunks.push(cur);
  return chunks;
}

/** JWK(n, e) → PKCS#1 PEM 兜底（用于不支持 format:'jwk' 的裁剪运行时） */
function rsaJwkToPkcs1Pem(jwk) {
  function derLen(len) {
    if (len < 128) return Buffer.from([len]);
    const bytes = [];
    let n = len;
    while (n > 0) { bytes.unshift(n & 0xff); n >>= 8; }
    return Buffer.from([0x80 | bytes.length, ...bytes]);
  }
  function derInt(buf) {
    let b = Buffer.from(buf);
    while (b.length > 1 && b[0] === 0) b = b.subarray(1);
    if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]);
    return Buffer.concat([Buffer.from([0x02]), derLen(b.length), b]);
  }
  function derSeq(content) {
    return Buffer.concat([Buffer.from([0x30]), derLen(content.length), content]);
  }
  const seq = derSeq(Buffer.concat([derInt(fromB64url(jwk.n)), derInt(fromB64url(jwk.e))]));
  const b64 = seq.toString('base64').replace(/(.{64})/g, '$1\n');
  return `-----BEGIN RSA PUBLIC KEY-----\n${b64.trim()}\n-----END RSA PUBLIC KEY-----`;
}

function loadRsaPublicKey(jwk) {
  try {
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
  } catch {
    return crypto.createPublicKey(rsaJwkToPkcs1Pem(jwk));
  }
}

function unwrapEnvelopeInner(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('备份内容必须是 JSON 对象');
  }
  const inner = payload.format === 'mw-backup-envelope' ? payload.data : payload;
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
    throw new Error('信封内缺少有效备份对象');
  }
  return inner;
}

/** KV 包装：兼容热铁盒 Database 的同步 set/delete 与异步 get/listKeys */
function wrapDb(rawDb) {
  if (!rawDb) throw new Error('KV Database 未初始化');
  return {
    async get(k) {
      const v = await Promise.resolve(rawDb.get(k));
      return v === undefined || v === null ? null : String(v);
    },
    async set(k, v) {
      const s = String(v);
      if (s.length > 65535) throw new Error('KV value exceeds 65535 chars');
      await Promise.resolve(rawDb.set(k, s));
    },
    async del(k) {
      await Promise.resolve(rawDb.delete(k));
    },
    async list() {
      const ks = await Promise.resolve(rawDb.listKeys());
      return Array.isArray(ks) ? ks : [];
    },
  };
}

function jsonRes(status, obj, extraHeaders = [], cookies = []) {
  return {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(extraHeaders.length ? Object.fromEntries(extraHeaders) : {}) },
    cookies,
    body: JSON.stringify(obj),
  };
}
function textRes(status, text, cookies = []) {
  return { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, cookies, body: text };
}
function redirectRes(url, cookies = []) {
  return { status: 302, redirect: url, headers: { Location: url, 'Cache-Control': 'no-store' }, cookies, body: '' };
}

function safeNext(raw) {
  if (typeof raw !== 'string') return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (raw.includes('\\') || /[\r\n\0]/.test(raw)) return '/';
  return raw;
}

function createCore(options = {}) {
  const config = {
    clientId: 'auto-1su2acchc3zg',
    clientSecret: '',
    kvDbName: 'mw_study',
    redirectUri: '',
    appOrigin: '', // 例如 https://math-developer.rth1.xyz；空则相对跳转
    secureCookies: true,
    discoveryUrl: 'https://accountapi.emoera.com/api/.well-known/openid-configuration',
    fallbackEndpoints: {
      authorization_endpoint: 'https://account.emoera.com/api/oauth2/authorize',
      token_endpoint: 'https://accountapi.emoera.com/api/oidc/token',
      userinfo_endpoint: 'https://accountapi.emoera.com/api/oidc/userinfo',
      jwks_uri: 'https://accountapi.emoera.com/api/oidc/jwks',
      issuer: 'https://accountapi.emoera.com/api',
    },
    issuers: ['https://accountapi.emoera.com/api', 'https://account.emoera.com/api'],
    maxStoreBytes: DEFAULT_MAX_STORE_BYTES,
    ...options.config,
  };
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const getRawDb = options.getRawDb; // (dbName) => rawDb（由入口壳注入热铁盒 Database）

  const db = wrapDb(getRawDb(config.kvDbName));
  let discCache = null;
  let jwksCache = null;

  async function getDb() { return db; }

  async function getClientSecret() {
    if (config.clientSecret) return config.clientSecret;
    const s = await db.get('cfg_oidc_secret');
    if (s) return s.trim();
    const cfgJson = await db.get('cfg_oidc');
    if (cfgJson) {
      try {
        const o = JSON.parse(cfgJson);
        if (o && o.clientSecret) return String(o.clientSecret);
      } catch {}
    }
    throw new Error('服务端尚未配置 OIDC_CLIENT_SECRET（请写入 KV 键 cfg_oidc_secret）');
  }

  async function httpGetJson(url, headers = {}) {
    const r = await fetchImpl(url, { method: 'GET', headers: { Accept: 'application/json', ...headers } });
    if (!r.ok) throw new Error(`GET ${url} -> HTTP ${r.status}`);
    return r.json();
  }

  async function httpPostForm(url, data) {
    const body = querystring.stringify(data);
    const r = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    if (!r.ok || !json) {
      const msg = (json && (json.message || json.error_description || json.error)) || `HTTP ${r.status}`;
      throw new Error(`Token 端点返回错误：${String(msg).slice(0, 120)}`);
    }
    return json;
  }

  async function getDiscovery(force = false) {
    if (!force && discCache && Date.now() - discCache.time < 3600 * 1000) return discCache.data;
    let data = { ...config.fallbackEndpoints };
    try {
      const d = await httpGetJson(config.discoveryUrl);
      if (d && d.token_endpoint && d.jwks_uri) data = { ...data, ...d };
    } catch {
      // 网络抖动时退回已知默认端点
    }
    discCache = { time: Date.now(), data };
    return data;
  }

  async function getJwks(force = false) {
    if (!force && jwksCache && Date.now() - jwksCache.time < 3600 * 1000) return jwksCache.keys;
    const disc = await getDiscovery();
    const j = await httpGetJson(disc.jwks_uri || config.fallbackEndpoints.jwks_uri);
    const keys = Array.isArray(j.keys) ? j.keys : [];
    jwksCache = { time: Date.now(), keys };
    return keys;
  }

  function allowedIssuers(disc) {
    const set = new Set(config.issuers.map((s) => s.replace(/\/+$/, '')));
    if (disc && disc.issuer) set.add(String(disc.issuer).replace(/\/+$/, ''));
    set.add(config.fallbackEndpoints.issuer.replace(/\/+$/, ''));
    return set;
  }

  async function verifyIdToken(idToken, expectedNonce) {
    if (!idToken || typeof idToken !== 'string') throw new Error('缺少 ID Token');
    const parts = idToken.split('.');
    if (parts.length !== 3) throw new Error('ID Token 不是合法 JWT');
    let header, payload;
    try {
      header = JSON.parse(fromB64url(parts[0]).toString('utf8'));
      payload = JSON.parse(fromB64url(parts[1]).toString('utf8'));
    } catch {
      throw new Error('ID Token 编码解析失败');
    }
    if (!header || header.alg !== 'RS256') throw new Error(`ID Token alg 不受支持（要求 RS256，实际 ${header && header.alg}）`);

    let keys = await getJwks(false);
    const pickKey = (list) => {
      const rsaKeys = list.filter((k) => k && k.kty === 'RSA' && (!k.use || k.use === 'sig'));
      if (header.kid) return rsaKeys.find((k) => k.kid === header.kid) || null;
      return rsaKeys[0] || null;
    };
    let jwk = pickKey(keys);
    if (!jwk) {
      keys = await getJwks(true); // 未知 kid 强制重拉 JWKS
      jwk = pickKey(keys);
    }
    if (!jwk) throw new Error('JWKS 中找不到匹配的 RSA 公钥（kid）');

    const pubKey = loadRsaPublicKey(jwk);
    const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'ascii');
    const sig = fromB64url(parts[2]);
    const ok = crypto.verify('sha256', signingInput, pubKey, sig);
    if (!ok) throw new Error('ID Token RS256 签名验证失败');

    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || now >= payload.exp + 60) throw new Error('ID Token 已过期或缺少 exp');
    if (typeof payload.iat === 'number' && payload.iat > now + 60) throw new Error('ID Token iat 时间在未来');
    const audOk = typeof payload.aud === 'string'
      ? payload.aud === config.clientId
      : (Array.isArray(payload.aud) && payload.aud.includes(config.clientId));
    if (!audOk) throw new Error('ID Token aud 与当前客户端不匹配');

    const disc = await getDiscovery();
    const iss = String(payload.iss || '').replace(/\/+$/, '');
    if (!allowedIssuers(disc).has(iss)) throw new Error(`ID Token iss 不受信任：${payload.iss}`);
    if (expectedNonce != null && payload.nonce !== expectedNonce) throw new Error('ID Token nonce 不匹配');
    if (!payload.sub) throw new Error('ID Token 缺少 sub');
    return payload;
  }

  async function exchangeCode(code, codeVerifier) {
    const disc = await getDiscovery();
    const secret = await getClientSecret();
    const data = {
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: secret,
      code,
      redirect_uri: config.redirectUri,
    };
    if (codeVerifier) data.code_verifier = codeVerifier;
    const resp = await httpPostForm(disc.token_endpoint || config.fallbackEndpoints.token_endpoint, data);
    const inner = resp && resp.data && typeof resp.data === 'object' ? resp.data : resp;
    const accessToken = inner.accessToken || inner.access_token || null;
    const idToken = inner.idToken || inner.id_token || null;
    if (!accessToken && !idToken) throw new Error('Token 端点响应缺少 accessToken / idToken');
    return { accessToken, idToken };
  }

  async function fetchUserInfo(accessToken) {
    const disc = await getDiscovery();
    const url = disc.userinfo_endpoint || config.fallbackEndpoints.userinfo_endpoint;
    return httpGetJson(url, { Authorization: `Bearer ${accessToken}` });
  }

  function cookieOpts(extra = {}) {
    return { path: '/', httpOnly: true, sameSite: 'Lax', secure: config.secureCookies !== false, ...extra };
  }

  const sessKey = (sid) => `mwsess_${sha256Hex(sid)}`;
  const uidHash = (sub) => sha256Hex(String(sub));
  const syncPrefix = (sub) => `mwsync_${uidHash(sub)}`;
  const metaKey = (sub) => `${syncPrefix(sub)}_meta`;
  const revMetaKey = (sub, rev) => `${syncPrefix(sub)}_r_${rev}_m`;
  const chunkKey = (sub, rev, i) => `${syncPrefix(sub)}_r_${rev}_c_${i}`;

  async function getSession(ctx) {
    const sid = getCookie(ctx, COOKIE_SESSION);
    if (!sid || sid.length > 128) return null;
    const raw = await db.get(sessKey(sid));
    if (!raw) return null;
    let sess;
    try { sess = JSON.parse(raw); } catch { return null; }
    const nowSec = Math.floor(Date.now() / 1000);
    if (!sess || typeof sess.exp !== 'number' || sess.exp <= nowSec || !sess.user || !sess.user.sub) {
      await db.del(sessKey(sid));
      return null;
    }
    return { sid, ...sess };
  }

  // ---------------- 各路由 handler ----------------

  async function health() {
    return jsonRes(200, { ok: true, backend: 'retinbox', ts: Date.now() });
  }

  async function login(ctx) {
    if (ctx.method !== 'GET') return textRes(405, 'Method Not Allowed');
    const state = randomToken(24);
    const nonce = randomToken(24);
    const verifier = randomToken(32);
    const challenge = b64url(crypto.createHash('sha256').update(verifier, 'ascii').digest());
    const txId = randomToken(24);
    const next = safeNext(ctx.query && ctx.query.next);
    const tx = { state, nonce, verifier, next, createdAt: Date.now() };
    await db.set(`mwtx_${sha256Hex(txId)}`, JSON.stringify(tx));

    const disc = await getDiscovery();
    const params = {
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      scope: 'openid profile email',
      state,
      nonce,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    };
    const authBase = disc.authorization_endpoint || config.fallbackEndpoints.authorization_endpoint;
    const sep = authBase.includes('?') ? '&' : '?';
    const url = `${authBase}${sep}${querystring.stringify(params)}`;
    return redirectRes(url, [
      serializeCookie(COOKIE_TX, txId, cookieOpts({ maxAge: TX_TTL_SEC })),
    ]);
  }

  async function callback(ctx) {
    if (ctx.method !== 'GET') return textRes(405, 'Method Not Allowed');
    const q = ctx.query || {};
    if (q.error) return textRes(400, `登录授权被拒绝或取消（error=${String(q.error).slice(0, 40)}）。`);
    const txCookie = getCookie(ctx, COOKIE_TX);
    const clearTxCookie = serializeCookie(COOKIE_TX, '', cookieOpts({ maxAge: 0 }));
    if (!q.code || !q.state || !txCookie) {
      return textRes(400, '登录状态校验失败（缺少 code/state 或事务 Cookie，请重新点击登录）。', [clearTxCookie]);
    }
    const txKey = `mwtx_${sha256Hex(txCookie)}`;
    const txRaw = await db.get(txKey);
    if (!txRaw) {
      return textRes(400, '登录事务不存在或已过期，请重新点击登录。', [clearTxCookie]);
    }
    let tx;
    try { tx = JSON.parse(txRaw); } catch { tx = null; }
    if (!tx || !tx.state || !safeEqual(q.state, tx.state)) {
      return textRes(400, '登录状态校验失败（state 不匹配），请重新点击登录。');
    }
    // state 匹配后一次性消费，防重放
    await db.del(txKey);

    try {
      const { accessToken, idToken } = await exchangeCode(String(q.code), tx.verifier || null);
      const claims = idToken ? await verifyIdToken(idToken, tx.nonce) : null;
      const info = accessToken ? await fetchUserInfo(accessToken) : {};
      if (claims && info && info.sub != null && String(info.sub) !== String(claims.sub)) {
        return textRes(400, '身份信息不一致（UserInfo.sub ≠ ID Token.sub）。', [clearTxCookie]);
      }
      const base = claims || {};
      const sub = String((info && info.sub) || base.sub || '');
      if (!sub) throw new Error('身份信息缺少 sub');
      const user = {
        sub,
        name: (info && (info.name || info.username)) || base.name || base.username || null,
        email: (info && info.email) || base.email || null,
        picture: (info && (info.picture || info.avatar)) || base.picture || null,
      };

      const sessionId = randomToken(32);
      const csrf = randomToken(24);
      const nowSec = Math.floor(Date.now() / 1000);
      await db.set(sessKey(sessionId), JSON.stringify({
        user,
        csrf,
        exp: nowSec + SESSION_TTL_SEC,
        createdAt: nowSec,
      }));

      const nextPath = safeNext(tx.next || '/');
      let target = nextPath;
      if (config.appOrigin && /^https?:\/\//.test(config.appOrigin)) {
        const origin = config.appOrigin.replace(/\/+$/, '');
        target = nextPath === '/' ? origin + '/' : origin + nextPath;
      }
      return redirectRes(target, [
        clearTxCookie,
        serializeCookie(COOKIE_SESSION, sessionId, cookieOpts({ maxAge: SESSION_TTL_SEC })),
      ]);
    } catch (e) {
      return textRes(400, '登录令牌交换或验签失败：' + String((e && e.message) || e).slice(0, 140), [clearTxCookie]);
    }
  }

  async function me(ctx) {
    if (ctx.method !== 'GET') return textRes(405, 'Method Not Allowed');
    const sess = await getSession(ctx);
    if (!sess) {
      const cookies = getCookie(ctx, COOKIE_SESSION) ? [serializeCookie(COOKIE_SESSION, '', cookieOpts({ maxAge: 0 }))] : [];
      return jsonRes(401, { authenticated: false }, [], cookies);
    }
    return jsonRes(200, { authenticated: true, user: sess.user, csrfToken: sess.csrf, backend: 'retinbox' });
  }

  async function logout(ctx) {
    if (ctx.method !== 'POST' && ctx.method !== 'GET') return textRes(405, 'Method Not Allowed');
    const sid = getCookie(ctx, COOKIE_SESSION);
    if (sid) await db.del(sessKey(sid));
    return jsonRes(200, { ok: true }, [], [serializeCookie(COOKIE_SESSION, '', cookieOpts({ maxAge: 0 }))]);
  }

  async function syncStatus(ctx) {
    if (ctx.method !== 'GET') return textRes(405, 'Method Not Allowed');
    const sess = await getSession(ctx);
    if (!sess) return jsonRes(401, { ok: false, loggedIn: false, backend: 'retinbox' });
    const mRaw = await db.get(metaKey(sess.user.sub));
    let latest = null;
    if (mRaw) {
      try { const m = JSON.parse(mRaw); if (typeof m.latestRevision === 'number') latest = m.latestRevision; } catch {}
    }
    return jsonRes(200, {
      ok: true,
      loggedIn: true,
      backend: 'retinbox',
      latestRevision: latest,
      supported: true,
    });
  }

  async function readRevision(sub, rev) {
    const rmRaw = await db.get(revMetaKey(sub, rev));
    if (!rmRaw) return null;
    let rm;
    try { rm = JSON.parse(rmRaw); } catch { return null; }
    const n = Number(rm.chunks || 0);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const c = await db.get(chunkKey(sub, rev, i));
      if (c == null) return { corrupt: true };
      parts.push(c);
    }
    return { inner: JSON.parse(parts.join('')), meta: rm };
  }

  async function deleteRevision(sub, rev) {
    const prefix = `${syncPrefix(sub)}_r_${rev}_c_`;
    const keys = await db.list();
    for (const k of keys) {
      if (typeof k === 'string' && k.indexOf(prefix) === 0) await db.del(k);
    }
    await db.del(revMetaKey(sub, rev));
  }

  async function syncState(ctx) {
    const sess = await getSession(ctx);
    if (!sess) {
      return jsonRes(ctx.method === 'GET' ? 401 : 401, { ok: false, loggedIn: false, backend: 'retinbox', error: 'AUTH_REQUIRED' });
    }
    const sub = String(sess.user.sub);

    if (ctx.method === 'GET') {
      const mRaw = await db.get(metaKey(sub));
      let latest = null;
      if (mRaw) { try { latest = JSON.parse(mRaw).latestRevision || null; } catch {} }
      const qRev = ctx.query && ctx.query.revision;
      const rev = qRev && /^\d+$/.test(String(qRev)) ? Number(qRev) : latest;
      if (!rev) return jsonRes(404, { ok: false, error: 'NO_SNAPSHOT' });
      const snap = await readRevision(sub, rev);
      if (!snap) return jsonRes(404, { ok: false, error: 'NO_SNAPSHOT' });
      if (snap.corrupt) return jsonRes(500, { ok: false, error: 'SNAPSHOT_CORRUPT' });
      return jsonRes(200, {
        ok: true,
        revision: rev,
        updatedAt: snap.meta.createdAt || null,
        data: snap.inner,
      });
    }

    if (ctx.method !== 'PUT') return textRes(405, 'Method Not Allowed');

    // 1) Origin 同源校验（浏览器跨站请求必带 Origin）
    const origin = (ctx.headers || {}).origin || '';
    if (origin) {
      const allowed = new Set();
      if (config.appOrigin) allowed.add(config.appOrigin.replace(/\/+$/, ''));
      const host = (ctx.headers || {}).host || (ctx.headers || {})['x-forwarded-host'] || '';
      if (host) allowed.add(`https://${host}`);
      allowed.add('http://127.0.0.1:8081');
      if (!allowed.has(origin.replace(/\/+$/, ''))) {
        return jsonRes(403, { ok: false, error: 'ORIGIN_MISMATCH' });
      }
    }
    // 2) CSRF Token 校验（X-CSRFToken）
    const headers = ctx.headers || {};
    const csrfHeader = headers['x-csrftoken'] || headers['x-csrf-token'] || '';
    if (!sess.csrf || !csrfHeader || !safeEqual(csrfHeader, sess.csrf)) {
      return jsonRes(403, { ok: false, error: 'CSRF_FAILED' });
    }
    // 3) 解析 body（兼容平台已解析成对象的 req.body 或原始字符串）
    let bodyObj = null;
    if (ctx.bodyObj && typeof ctx.bodyObj === 'object' && !Buffer.isBuffer(ctx.bodyObj)) {
      bodyObj = ctx.bodyObj;
    } else {
      const rawText = typeof ctx.bodyText === 'string' ? ctx.bodyText : (typeof ctx.bodyObj === 'string' ? ctx.bodyObj : '');
      if (Buffer.byteLength(rawText, 'utf8') > config.maxStoreBytes + 65536) {
        return jsonRes(413, { ok: false, error: 'PAYLOAD_TOO_LARGE' });
      }
      try { bodyObj = JSON.parse(rawText); } catch { return jsonRes(400, { ok: false, error: 'INVALID_JSON' }); }
    }

    let inner;
    let appVersion = 'unknown';
    if (bodyObj && typeof bodyObj === 'object' && !Array.isArray(bodyObj)) {
      if (bodyObj.format === 'mw-backup-envelope' && bodyObj.appVersion) appVersion = String(bodyObj.appVersion);
    }
    try { inner = unwrapEnvelopeInner(bodyObj); } catch (e) {
      return jsonRes(400, { ok: false, error: String((e && e.message) || e).slice(0, 120) });
    }
    const jsonStr = JSON.stringify(inner);
    const byteLen = Buffer.byteLength(jsonStr, 'utf8');
    if (byteLen > config.maxStoreBytes) {
      return jsonRes(413, { ok: false, error: 'PAYLOAD_TOO_LARGE', maxBytes: config.maxStoreBytes });
    }

    // 先写数据分片与版本 meta，最后原子切换 _meta 指针
    const mRaw = await db.get(metaKey(sub));
    let curMax = 0;
    if (mRaw) { try { curMax = Number(JSON.parse(mRaw).latestRevision || 0) || 0; } catch {} }
    let rev = curMax + 1;
    while (await db.get(revMetaKey(sub, rev))) rev++; // 防同版本覆盖

    const chunks = chunkString(jsonStr);
    for (let i = 0; i < chunks.length; i++) {
      await db.set(chunkKey(sub, rev, i), chunks[i]);
    }
    const nowIso = new Date().toISOString();
    await db.set(revMetaKey(sub, rev), JSON.stringify({ chunks: chunks.length, createdAt: nowIso, appVersion, bytes: byteLen }));
    await db.set(metaKey(sub), JSON.stringify({ latestRevision: rev, updatedAt: nowIso }));

    // 清理超过保留窗口的旧版本（保留最近 KEEP_REVISIONS 版）：扫描键删除所有小于 keepFrom 的版本
    const keepFrom = Math.max(1, rev - KEEP_REVISIONS + 1);
    const allKeys = await db.list();
    const prefix = syncPrefix(sub);
    const revsToDelete = new Set();
    for (const k of allKeys) {
      if (typeof k !== 'string' || k.indexOf(`${prefix}_r_`) !== 0) continue;
      const rest = k.slice(`${prefix}_r_`.length);
      const m = rest.match(/^(\d+)_/);
      if (m) {
        const r = Number(m[1]);
        if (r < keepFrom) revsToDelete.add(r);
      }
    }
    for (const oldRev of revsToDelete) {
      await deleteRevision(sub, oldRev);
    }

    return jsonRes(200, { ok: true, revision: rev, savedCount: Math.min(rev, KEEP_REVISIONS) });
  }

  return { health, login, callback, me, logout, syncStatus, syncState };
}

module.exports = {
  createCore,
  // 导出纯工具供本地单测
  chunkString,
  serializeCookie,
  wrapDb,
  rsaJwkToPkcs1Pem,
  unwrapEnvelopeInner,
  safeNext,
  CHUNK_MAX_CHARS,
  CHUNK_MAX_BYTES,
};
