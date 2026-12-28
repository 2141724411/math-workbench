#!/usr/bin/env node
/**
 * 热铁盒旧文件清理（改进 C）：只清理「新 dist 已经不再产出、且不在保护名单里」的远端文件。
 *
 *   RTH_API_KEY=xxx node scripts/rth-prune.mjs plan  --dir dist            # 干跑：只列清单，不动远端
 *   RTH_API_KEY=xxx node scripts/rth-prune.mjs apply --dir dist --yes      # 执行删除（必须带 --yes）
 *
 * 保护名单（永不删除）：settings.rth、.nojekyll、downloads/**、login-demo.html、以及 dist 中存在的所有路径。
 * 删除按每批 ≤40 个调用 /host/site/changes；任一批失败即停。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const cmd = argv[0] === 'apply' ? 'apply' : 'plan';
const argVal = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const DIST = path.resolve(ROOT, argVal('--dir') || process.env.RTH_DIST || 'dist');
const DOMAIN = (argVal('--domain') || process.env.RTH_SITE_DOMAIN || 'math-developer.rth1.xyz').replace(/^https?:\/\//, '').replace(/\/+$/, '');
const KEY = process.env.RTH_API_KEY || '';
const UA = 'Mozilla/5.0 (linux) RTHHostHelper/5.1.0';
const BASES = ['https://api-overseas.retiehe.com/backend', 'https://api-eo.retiehe.com/backend'];
const MAIN = 'https://api.retiehe.com/backend';

if (!KEY) { console.error('缺少 RTH_API_KEY 环境变量'); process.exit(2); }
if (cmd !== 'plan' && cmd !== 'apply') { console.error('用法：rth-prune.mjs plan|apply [--dir dist] [--yes]'); process.exit(2); }
if (cmd === 'apply' && !argv.includes('--yes')) { console.error('apply 必须带 --yes 明确确认'); process.exit(2); }

const PROTECTED = (rel) => (
  rel === 'settings.rth' || rel === '.nojekyll' || rel === 'login-demo.html' ||
  rel.startsWith('downloads/') || rel.split('/').some((s) => s.startsWith('.'))
);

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

const vr = await fetch(`${MAIN}/api-key-v2/verification?key=${encodeURIComponent(KEY)}`, { headers: { 'User-Agent': UA } });
if (!vr.ok) { console.error(`API 密钥验证失败（HTTP ${vr.status}）`); process.exit(2); }
const { username } = await vr.json();

let base = null;
async function api(method, route, { query, json } = {}) {
  const bases = base ? [base, ...BASES.filter((b) => b !== base)] : BASES;
  let lastErr = null;
  for (const b of bases) {
    const u = new URL(b + route);
    u.searchParams.set('username', username);
    for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, String(v));
    const headers = { 'User-Agent': UA, Authorization: `Bearer ${KEY}`, 'Accept-Language': 'zh-CN' };
    let body;
    if (json !== undefined) { body = JSON.stringify({ ...json, username }); headers['Content-Type'] = 'application/json'; }
    try {
      const r = await fetch(u, { method, headers, body });
      if (!r.ok) { lastErr = new Error(`HTTP ${r.status} ${route} ${(await r.text()).slice(0, 120)}`); continue; }
      base = b;
      return await r.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('请求失败');
}

const content = await api('GET', '/host/site/content', { query: { domain: DOMAIN } });
const remote = (content && content.result) || {};
const local = new Set(walk(DIST));
const candidates = Object.keys(remote)
  .filter((rel) => !local.has(rel) && !PROTECTED(rel))
  .sort();

console.log(`[prune] 远端 ${Object.keys(remote).length} 个文件，本地 dist ${local.size} 个；待清理 ${candidates.length} 个：`);
for (const rel of candidates) {
  const v = remote[rel];
  const size = typeof v === 'string' ? Buffer.byteLength(v, 'utf8') : (v && v.size) || '?';
  console.log(`  - ${rel} (${size} B)`);
}

if (cmd === 'plan') {
  console.log('[prune] 干跑模式：未改动远端。确认后执行：node scripts/rth-prune.mjs apply --dir dist --yes');
  process.exit(0);
}

if (candidates.length === 0) { console.log('[prune] 没有待清理文件'); process.exit(0); }

let deleted = 0;
for (let i = 0; i < candidates.length; i += 40) {
  const slice = candidates.slice(i, i + 40);
  const r = await api('POST', '/host/site/changes', {
    json: { domain: DOMAIN, changes: slice.map((p) => ({ operation: 'delete', path: p })) },
  });
  if (r && r.errorLog) {
    console.error(`[prune] 批次 ${i / 40 + 1} 删除失败：${JSON.stringify(r.errorLog).slice(0, 300)}`);
    process.exit(1);
  }
  deleted += slice.length;
  console.log(`[prune] 批次 ${i / 40 + 1} 已删除 ${slice.length} 个（累计 ${deleted}/${candidates.length}）`);
}
console.log(`[prune] 完成：共删除 ${deleted} 个旧文件（保护名单内文件与全部 dist 文件未动）。`);
