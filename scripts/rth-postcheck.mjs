#!/usr/bin/env node
/**
 * 热铁盒部署后自检（改进 B）：不依赖从本机访问站点 HTTP，
 * 直接用热铁盒 API 拉取远端内容做逐文件核对。
 *
 *   RTH_API_KEY=xxx node scripts/rth-postcheck.mjs --dir dist [--domain math-developer.rth1.xyz]
 *
 * 核对项：
 *   1) dist 中「实际会上传」的文件（按 deploy-rth.mjs 相同规则跳过 dot/.doc/.zip/.apk/.exe 与 >4MB）是否都在远端；
 *   2) 远端文本文件内容（API 直接返回字符串）sha256 与本地逐字节一致；
 *   3) 远端二进制文件大小一致（有 hash 字段时再比 md5）；
 *   4) 关键文件清单（core）齐全；
 *   5) 仅作信息提示：远端多出（本地 dist 没有）的文件清单，供 rth-prune.mjs 处理。
 *
 * 退出码：0 全部通过；1 有失败。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const argVal = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const DIST = path.resolve(ROOT, argVal('--dir') || process.env.RTH_DIST || 'dist');
const DOMAIN = (argVal('--domain') || process.env.RTH_SITE_DOMAIN || 'math-developer.rth1.xyz').replace(/^https?:\/\//, '').replace(/\/+$/, '');
const KEY = process.env.RTH_API_KEY || '';
const UA = 'Mozilla/5.0 (linux) RTHHostHelper/5.1.0';
const BASES = ['https://api-overseas.retiehe.com/backend', 'https://api-eo.retiehe.com/backend'];
const MAIN = 'https://api.retiehe.com/backend';

if (!KEY) { console.error('缺少 RTH_API_KEY 环境变量'); process.exit(2); }

const CORE = [
  'index.html', 'mobile.html', 'sw.js', 'manifest.webmanifest', 'manifest-mobile.webmanifest',
  'about.html', 'about.css', 'about.js', 'about-media/donate-wechat.png',
  'check.html', 'healthz.node.js',
  'auth/login.node.js', 'auth/callback.node.js', 'auth/me.node.js', 'auth/logout.node.js',
  'api/sync/status.node.js', 'api/sync/state.node.js', 'api/sync/events.node.js',
];

function isSkipped(rel) {
  const base = path.basename(rel);
  if (base.startsWith('.')) return true;
  if (rel.split('/').some((s) => s.startsWith('.'))) return true;
  return /\.(apk|exe|doc|zip)$/i.test(base);
}
function walk(dir) {
  const out = [];
  (function go(cur) {
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const abs = path.join(cur, ent.name);
      if (ent.isDirectory()) go(abs);
      else if (ent.isFile()) out.push(path.relative(dir, abs).split(path.sep).join('/'));
    }
  })(dir);
  return out.sort();
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');

// 1) 校验密钥并拿 username
const vr = await fetch(`${MAIN}/api-key-v2/verification?key=${encodeURIComponent(KEY)}`, { headers: { 'User-Agent': UA } });
if (!vr.ok) { console.error(`API 密钥验证失败（HTTP ${vr.status}）`); process.exit(2); }
const { username } = await vr.json();
console.log(`[postcheck] 密钥有效，账号：${username || '(未知)'}`);

// 2) 拉远端内容
let base = null; let lastErr = null;
async function apiGet(route, query) {
  const bases = base ? [base, ...BASES.filter((b) => b !== base)] : BASES;
  for (const b of bases) {
    const u = new URL(b + route);
    u.searchParams.set('username', username);
    for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, String(v));
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA, Authorization: `Bearer ${KEY}`, 'Accept-Language': 'zh-CN' } });
      if (!r.ok) { lastErr = new Error(`HTTP ${r.status} ${route} ${(await r.text()).slice(0, 120)}`); continue; }
      base = b;
      return await r.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('请求失败');
}
const content = await apiGet('/host/site/content', { domain: DOMAIN });
const remote = (content && content.result) || {};

// 3) 本地清单
const localAll = walk(DIST);
const skipped = localAll.filter(isSkipped);
const big = localAll.filter((r) => !isSkipped(r) && fs.statSync(path.join(DIST, r)).size > 4 * 1024 * 1024);
const expected = localAll.filter((r) => !isSkipped(r) && !big.includes(r));

const missing = [];
const textMismatch = [];
const binaryMismatch = [];
let textOk = 0; let binOk = 0;

for (const rel of expected) {
  const rv = remote[rel];
  if (rv === undefined) { missing.push(rel); continue; }
  const localBuf = fs.readFileSync(path.join(DIST, rel));
  if (typeof rv === 'string') {
    const same = sha256(Buffer.from(rv, 'utf8')) === sha256(localBuf);
    if (same) textOk++; else textMismatch.push({ rel, local: sha256(localBuf).slice(0, 12), remote: sha256(Buffer.from(rv, 'utf8')).slice(0, 12) });
  } else if (rv && typeof rv === 'object') {
    const sizeOk = Number(rv.size) === localBuf.length;
    const hashOk = (typeof rv.hash === 'string' && rv.hash.length === 32) ? (rv.hash === md5(localBuf)) : null;
    if (sizeOk && hashOk !== false) binOk++; else binaryMismatch.push({ rel, localSize: localBuf.length, remoteSize: rv.size, hashOk });
  } else {
    binaryMismatch.push({ rel, reason: 'unexpected remote entry type' });
  }
}

const coreMissing = CORE.filter((r) => !(r in remote));
const remoteOnly = Object.keys(remote).filter((k) => !localAll.includes(k));

const fail = missing.length + textMismatch.length + binaryMismatch.length + coreMissing.length;
const line = (ok, name, detail = '') => console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail ? ' :: ' + JSON.stringify(detail).slice(0, 260) : ''}`);
line(missing.length === 0, `应上传文件全部在远端（${expected.length} 个）`, missing.slice(0, 10));
line(textMismatch.length === 0, `远端文本文件 sha256 与本地一致（${textOk} 个）`, textMismatch.slice(0, 6));
line(binaryMismatch.length === 0, `远端二进制文件大小/哈希与本地一致（${binOk} 个）`, binaryMismatch.slice(0, 6));
line(coreMissing.length === 0, '关键文件齐全', coreMissing);

console.log(`[INFO] 按平台规则跳过未上传 ${skipped.length + big.length} 个：${[...skipped, ...big].join(', ')}`);
console.log(`[INFO] 远端共 ${Object.keys(remote).length} 个文件；远端多出（本地 dist 没有）${remoteOnly.length} 个：${remoteOnly.slice(0, 30).join(', ')}${remoteOnly.length > 30 ? ' …' : ''}`);
console.log(`\n===== rth-postcheck：${fail === 0 ? '全部通过' : fail + ' 项失败'} =====`);
process.exit(fail === 0 ? 0 : 1);
