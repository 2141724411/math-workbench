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
// 本模块不依赖 Buffer、TextEncoder 或 require('crypto')/require('querystring')，只使用 ECMAScript 原生 BigInt / Uint8Array 与平台全局 fetch。
'use strict';

const COOKIE_SESSION = 'mw_sid';
const COOKIE_TX = 'mw_oauth_tx';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60;
const TX_TTL_SEC = 10 * 60;
const KEEP_REVISIONS = 10;
const CHUNK_MAX_CHARS = 15000; // 同时满足「≤65535 字符」
const CHUNK_MAX_BYTES = 48000; // 与「TEXT 列 ≤65535 字节」双保险
const DEFAULT_MAX_STORE_BYTES = 3 * 1024 * 1024; // 单份备份 JSON UTF-8 上限 3MB

// ---------- 纯 JS 编码工具（不依赖 Buffer / TextEncoder） ----------
function utf8ToBytes(str) {
  const s = String(str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.codePointAt(i);
    if (cp > 0xffff) i++;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(out);
}

function bytesToUtf8(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    let cp;
    if (b0 < 0x80) cp = b0;
    else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) { cp = ((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f); }
    else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) { cp = ((b0 & 0x0f) << 12) | ((bytes[i] & 0x3f) << 6) | (bytes[i + 1] & 0x3f); i += 2; }
    else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) { cp = ((b0 & 0x07) << 18) | ((bytes[i] & 0x3f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f); i += 3; }
    else cp = 0xfffd;
    if (cp > 0xffff) {
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      out += String.fromCharCode(cp);
    }
  }
  return out;
}

function utf8ByteLength(str) {
  return utf8ToBytes(str).length;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesToB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = i + 1 < bytes.length ? bytes[i + 1] : 0, b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2] + B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}
function b64ToBytes(b64) {
  const clean = String(b64).replace(/[\s=]/g, '');
  const out = [];
  let acc = 0, bits = 0;
  for (const ch of clean) {
    const v = B64_CHARS.indexOf(ch);
    if (v < 0) throw new Error('Invalid base64 char');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff); }
  }
  return new Uint8Array(out);
}
function bytesToB64url(bytes) {
  return bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromB64url(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return b64ToBytes(s + pad);
}
function b64(buf) { return bytesToB64url(buf); }

function concatBytes(arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) { out.set(a, pos); pos += a.length; }
  return out;
}

// ---------- 纯 JS SHA-256（FIPS 180-4） ----------
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
function rotr32(x, n) { return (x >>> n) | (x << (32 - n)); }
function sha256Bytes(inputBytes) {
  const inLen = inputBytes.length;
  const bitLenHi = Math.floor((inLen * 8) / 0x100000000);
  const bitLenLo = (inLen * 8) >>> 0;
  const padLen = ((inLen + 9 + 63) & ~63);
  const msg = new Uint8Array(padLen);
  msg.set(inputBytes);
  msg[inLen] = 0x80;
  msg[padLen - 8] = (bitLenHi >>> 24) & 0xff;
  msg[padLen - 7] = (bitLenHi >>> 16) & 0xff;
  msg[padLen - 6] = (bitLenHi >>> 8) & 0xff;
  msg[padLen - 5] = bitLenHi & 0xff;
  msg[padLen - 4] = (bitLenLo >>> 24) & 0xff;
  msg[padLen - 3] = (bitLenLo >>> 16) & 0xff;
  msg[padLen - 2] = (bitLenLo >>> 8) & 0xff;
  msg[padLen - 1] = bitLenLo & 0xff;

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
      h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let off = 0; off < msg.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = (rotr32(x, 7) ^ rotr32(x, 18) ^ (x >>> 3)) >>> 0;
      const s1 = (rotr32(y, 17) ^ rotr32(y, 19) ^ (y >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i] >>> 8) & 0xff;
    out[i * 4 + 3] = hs[i] & 0xff;
  }
  return out;
}

function bytesToHex(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, '0');
  return s;
}
function sha256Hex(s) { return bytesToHex(sha256Bytes(utf8ToBytes(s))); }

// ---------- 原生 BigInt 模幂做 RSA RS256（PKCS#1 v1.5 + SHA-256）验签 ----------
const SHA256_DER_PREFIX = new Uint8Array([0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20]);
function bytesToBigInt(bytes) {
  let v = BigInt(0);
  const base = BigInt(256);
  for (let i = 0; i < bytes.length; i++) v = v * base + BigInt(bytes[i]);
  return v;
}
function modPowBigInt(base, exp, mod) {
  let r = BigInt(1), b = base % mod, e = exp;
  const zero = BigInt(0), one = BigInt(1), two = BigInt(2);
  while (e > zero) {
    if (e % two === one) r = (r * b) % mod;
    b = (b * b) % mod;
    e = e / two;
  }
  return r;
}
function bigIntToFixedBytes(v, len) {
  const out = new Uint8Array(len);
  let x = v;
  const base = BigInt(256);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(x % base); x = x / base; }
  return out;
}
function constTimeEqBytes(a, b) {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] || 0) ^ (b[i] || 0);
  return diff === 0;
}
function verifyRs256WithJwk(jwk, signingInputBytes, sigBytes) {
  if (!jwk || !jwk.n || !jwk.e) return false;
  const nBytes = fromB64url(jwk.n);
  const k = nBytes.length;
  if (k < 128 || sigBytes.length !== k) return false;
  const n = bytesToBigInt(nBytes);
  const e = bytesToBigInt(fromB64url(jwk.e));
  const s = bytesToBigInt(sigBytes);
  if (s >= n) return false;
  const em = bigIntToFixedBytes(modPowBigInt(s, e, n), k);
  // EMSA-PKCS1-v1_5 严格解码：0x00 0x01 PS(≥8×0xFF) 0x00 T(SHA-256 DigestInfo + H)
  if (em[0] !== 0x00 || em[1] !== 0x01) return false;
  let i = 2;
  while (i < k && em[i] === 0xff) i++;
  if (i - 2 < 8 || i >= k || em[i] !== 0x00) return false;
  const tail = em.subarray(i + 1);
  const hashBytes = sha256Bytes(signingInputBytes);
  const expected = concatBytes([SHA256_DER_PREFIX, hashBytes]);
  return constTimeEqBytes(tail, expected);
}

function randomToken(bytes = 32) {
  const u = new Uint8Array(bytes);
  let filled = false;
  try {
    if (typeof require === 'function') {
      const c = require('crypto');
      if (c && typeof c.getRandomValues === 'function') { c.getRandomValues(u); filled = true; }
    }
  } catch {}
  if (!filled && typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(u);
    filled = true;
  }
  if (!filled) throw new Error('运行时不支持安全随机数 getRandomValues');
  return bytesToB64url(u);
}
function safeEqual(a, b) {
  return constTimeEqBytes(utf8ToBytes(a == null ? '' : String(a)), utf8ToBytes(b == null ? '' : String(b)));
}

function qsStringify(obj) {
  return Object.keys(obj)
    .filter((k) => obj[k] !== undefined && obj[k] !== null)
    .map((k) => encodeURIComponent(String(k)) + '=' + encodeURIComponent(String(obj[k])).replace(/%20/g, '+')).join('&');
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
    const cb = utf8ByteLength(ch);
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

/** JWK(n, e) → PKCS#1 PEM（纯 JS 构造，仅本地交叉测试使用） */
function rsaJwkToPkcs1Pem(jwk) {
  function derLen(len) {
    if (len < 128) return new Uint8Array([len]);
    const bytes = [];
    let n = len;
    while (n > 0) { bytes.unshift(n & 0xff); n >>= 8; }
    return new Uint8Array([0x80 | bytes.length, ...bytes]);
  }
  function derInt(buf) {
    let b = new Uint8Array(buf);
    while (b.length > 1 && b[0] === 0) b = b.subarray(1);
    if (b[0] & 0x80) b = concatBytes([new Uint8Array([0]), b]);
    return concatBytes([new Uint8Array([0x02]), derLen(b.length), b]);
  }
  function derSeq(content) {
    return concatBytes([new Uint8Array([0x30]), derLen(content.length), content]);
  }
  const seq = derSeq(concatBytes([derInt(fromB64url(jwk.n)), derInt(fromB64url(jwk.e))]));
  const b64s = bytesToB64(seq);
  const lines = b64s.match(/.{1,64}/g).join('\n');
  return `-----BEGIN RSA PUBLIC KEY-----\n${lines}\n-----END RSA PUBLIC KEY-----`;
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

  // 注意：热铁盒极简沙箱不支持 setTimeout/clearTimeout，这里不设定时器，直接等待平台 fetch 完成。
  async function httpGetJson(url, headers = {}) {
    const r = await fetchImpl(url, { method: 'GET', headers: { Accept: 'application/json', ...headers } });
    if (!r.ok) throw new Error(`外部接口返回 HTTP ${r.status}`);
    return r.json();
  }

  async function httpPostForm(url, data) {
    const body = qsStringify(data);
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
      header = JSON.parse(bytesToUtf8(fromB64url(parts[0])));
      payload = JSON.parse(bytesToUtf8(fromB64url(parts[1])));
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

    const signingInput = utf8ToBytes(`${parts[0]}.${parts[1]}`);
    const sig = fromB64url(parts[2]);
    const ok = verifyRs256WithJwk(jwk, signingInput, sig);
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
    const challenge = bytesToB64url(sha256Bytes(utf8ToBytes(verifier)));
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
    const url = `${authBase}${sep}${qsStringify(params)}`;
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
    if (ctx.bodyObj && typeof ctx.bodyObj === 'object' && !Array.isArray(ctx.bodyObj)) {
      bodyObj = ctx.bodyObj;
    } else {
      const rawText = typeof ctx.bodyText === 'string' ? ctx.bodyText : (typeof ctx.bodyObj === 'string' ? ctx.bodyObj : '');
      if (utf8ByteLength(rawText) > config.maxStoreBytes + 65536) {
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
    const byteLen = utf8ByteLength(jsonStr);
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

  // ===== V5 学习事件同步（KV 分片）=====
  // 事件以 clientEventId 去重（幂等）；按 kind 追加到 append-only 事件日志；聚合在读取时计算。
  function evtLogKey(sub, kind) { return `u:${sub}:ev:${kind}`; }
  function evtSeenKey(sub, clientEventId) { return `u:${sub}:seen:${clientEventId}`; }

  async function readEventLog(sub, kind) {
    const raw = await db.get(evtLogKey(sub, kind));
    if (!raw) return [];
    try { const arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch { return []; }
  }
  async function appendEventLog(sub, kind, ev) {
    const list = await readEventLog(sub, kind);
    // 控制单值 ≤ 65535 字符：超出时只保留最近 200 条（够分析用），并写截断标记
    list.push(ev);
    while (JSON.stringify(list).length > 60000 && list.length > 50) list.shift();
    await db.set(evtLogKey(sub, kind), JSON.stringify(list));
  }

  async function listEvents(sub, kind) { const a = await readEventLog(sub, kind); return a; }

  async function syncEvents(ctx) {
    const sess = await getSession(ctx);
    if (!sess) return jsonRes(401, { ok: false, error: { code: 'AUTH_REQUIRED', message: '请先登录' } });
    if (ctx.method === 'POST') {
      const origin = (ctx.headers || {}).origin || '';
      if (origin) {
        const allowed = new Set();
        if (config.appOrigin) allowed.add(config.appOrigin.replace(/\/+$/, ''));
        const host = (ctx.headers || {}).host || (ctx.headers || {})['x-forwarded-host'] || '';
        if (host) allowed.add(`https://${host}`);
        allowed.add('http://127.0.0.1:8081');
        if (!allowed.has(origin.replace(/\/+$/, ''))) return jsonRes(403, { ok: false, error: { code: 'CSRF_INVALID', message: '来源不被允许' } });
      }
      const headers = ctx.headers || {};
      const csrfHeader = headers['x-csrftoken'] || headers['x-csrf-token'] || '';
      if (!sess.csrf || !csrfHeader || !safeEqual(csrfHeader, sess.csrf)) return jsonRes(403, { ok: false, error: { code: 'CSRF_INVALID', message: 'CSRF 校验失败' } });
    }
    const sub = String(sess.user.sub);
    if (ctx.method === 'GET') {
      const limit = Math.min(500, Math.max(1, Number((ctx.query && ctx.query.limit) || 200)));
      const kinds = ['attempt', 'hint', 'activity'];
      const out = {};
      for (const k of kinds) out[k] = (await listEvents(sub, k)).slice(-limit);
      return jsonRes(200, { ok: true, data: out, meta: { counts: Object.fromEntries(kinds.map(k => [k, out[k].length])) } });
    }
    if (ctx.method !== 'POST') return textRes(405, 'Method Not Allowed');
    let body = ctx.bodyObj;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return jsonRes(400, { ok: false, error: { code: 'VALIDATION_FAILED', message: '请求体不是 JSON' } }); } }
    // 线上平台可能把原始请求体放在 ctx.bodyText / raw 里
    if ((body == null || typeof body !== 'object') && typeof ctx.bodyText === 'string' && ctx.bodyText) {
      try { body = JSON.parse(ctx.bodyText); } catch { return jsonRes(400, { ok: false, error: { code: 'VALIDATION_FAILED', message: '请求体不是 JSON' } }); }
    }
    if (!body || !Array.isArray(body.items)) return jsonRes(422, { ok: false, error: { code: 'VALIDATION_FAILED', message: '缺少 items 数组' } });
    if (body.items.length > 50) return jsonRes(422, { ok: false, error: { code: 'VALIDATION_FAILED', message: '一次最多 50 条' } });
    const results = [];
    for (const it of body.items) {
      if (!it || typeof it !== 'object') { results.push({ ok: false, message: '条目不是对象' }); continue; }
      const kind = it.kind; const p = it.payload || {};
      if (!['attempt', 'hint', 'activity'].includes(kind)) { results.push({ ok: false, message: '未知事件类型' }); continue; }
      if (kind === 'attempt' && (typeof p.isCorrect !== 'boolean' || typeof p.questionId !== 'string')) { results.push({ ok: false, message: 'attempt 缺少必填字段' }); continue; }
      if (kind === 'hint' && !(Number.isInteger(p.level) && p.level >= 1 && p.level <= 3)) { results.push({ ok: false, message: 'hint.level 必须是 1–3' }); continue; }
      if (kind === 'activity' && !(typeof p.seconds === 'number' && p.seconds >= 0 && p.seconds <= 300)) { results.push({ ok: false, message: 'activity.seconds 超出范围' }); continue; }
      const eid = p.clientEventId || (kind + '-' + p.day + '-' + p.seconds + '-' + (p.ts || ''));
      const seen = await db.get(evtSeenKey(sub, eid));
      if (seen) { results.push({ ok: true, deduplicated: true }); continue; }
      // 限长：单条事件 ≤ 2KB
      if (JSON.stringify(p).length > 2048) { results.push({ ok: false, message: '单条事件过大' }); continue; }
      await appendEventLog(sub, kind, { ...p, receivedAt: new Date().toISOString() });
      await db.set(evtSeenKey(sub, eid), '1');
      results.push({ ok: true, deduplicated: false });
    }
    return jsonRes(200, { ok: true, data: { results } });
  }

  return { health, login, callback, me, logout, syncStatus, syncState, syncEvents };
}

module.exports = {
  createCore,
  // 导出纯工具供本地单测
  chunkString,
  serializeCookie,
  wrapDb,
  rsaJwkToPkcs1Pem,
  sha256Bytes,
  utf8ToBytes,
  utf8ByteLength,
  verifyRs256WithJwk,
  bytesToB64url,
  unwrapEnvelopeInner,
  safeNext,
  CHUNK_MAX_CHARS,
  CHUNK_MAX_BYTES,
};
