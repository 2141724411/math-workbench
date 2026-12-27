#!/usr/bin/env node
/**
 * 版本归档脚本（V5.2 起「每个版本都要保存」）
 *
 * 用法：
 *   node scripts/archive-release.mjs                      # 归档当前 version.json 对应版本
 *   node scripts/archive-release.mjs --tag                # 同时打 git 注释标签 v<version>
 *   node scripts/archive-release.mjs --version 5.1.0 --commit 717c601 \
 *        --html "/workspace/数学工作台_V5.1_离线单文件.html" \
 *        --notes "/workspace/数学工作台_V5.1_功能衔接优化_提示词_v2.md" --no-report
 *
 * 归档位置：/workspace/版本归档/v<version>/（可用环境变量 MW_ARCHIVE_DIR 覆盖）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (k) => args.includes(k);
const val = (k, d = '') => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const vals = (k) => { const out = []; args.forEach((a, i) => { if (a === k && args[i + 1]) out.push(args[i + 1]); }); return out; };

const versionInfo = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
const version = val('--version', versionInfo.versionName);
const archiveRoot = path.resolve(val('--dir', process.env.MW_ARCHIVE_DIR || '/workspace/版本归档'));
const vdir = path.join(archiveRoot, `v${version}`);
fs.mkdirSync(vdir, { recursive: true });

function git(cmdArgs, fallback = '') {
  try { return execFileSync('git', cmdArgs, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return fallback; }
}
const commitFull = val('--commit', git(['rev-parse', 'HEAD'], ''));
const commitShort = commitFull ? git(['rev-parse', '--short', commitFull], commitFull.slice(0, 7)) : '';
const commitDate = commitFull ? git(['show', '-s', '--format=%ci', commitFull], '') : '';
const date = val('--date', commitDate ? commitDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
const subject = commitFull ? git(['show', '-s', '--format=%s', commitFull], '') : '';

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const humanSize = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;

// —— 收集要归档的文件 ——
const copied = [];
function copyFile(src, name) {
  if (!src || !fs.existsSync(src)) return false;
  const dest = path.join(vdir, name);
  fs.copyFileSync(src, dest);
  copied.push({ name, size: fs.statSync(dest).size, sha256: sha256(dest) });
  return true;
}

// 1) 离线单文件：显式传入优先，否则按命名约定找
const htmlCandidates = [
  ...vals('--html'),
  `/workspace/数学工作台_V${version}_离线单文件.html`,
  `/workspace/数学工作台_V${version.replace(/\.0$/, '')}_离线单文件.html`
];
const htmlSrc = htmlCandidates.find(p => p && fs.existsSync(p));
if (htmlSrc) copyFile(htmlSrc, `数学工作台_V${version}_离线单文件.html`);

// 2) 提示词 / 方案文档
const noteArgs = vals('--notes');
if (noteArgs.length) {
  for (const n of noteArgs) copyFile(n, path.basename(n));
} else if (version === versionInfo.versionName) {
  // 当前版本：自动收集 /workspace 下的 V<major.minor> 提示词与方案
  const shortVer = version.split('.').slice(0, 2).join('.');
  try {
    for (const f of fs.readdirSync('/workspace')) {
      if (!f.endsWith('.md')) continue;
      if (f.includes(`V${shortVer}`) && !f.includes('提示词_v2') && /提示词|方案/.test(f)) copyFile(path.join('/workspace', f), f);
    }
  } catch { /* ignore */ }
}

// 3) 变更日志
copyFile(path.join(ROOT, 'CHANGELOG.md'), 'CHANGELOG.md');

// 4) 验收报告（历史回填可关闭）
if (!has('--no-report')) {
  const rep = path.join(ROOT, 'artifacts/verify-all-report.json');
  if (fs.existsSync(rep)) copyFile(rep, 'verify-all-report.json');
  const log = path.join(ROOT, 'artifacts/verify-all.log');
  if (fs.existsSync(log)) copyFile(log, 'verify-all.log');
}

let reportSummary = null;
try {
  const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'artifacts/verify-all-report.json'), 'utf8'));
  reportSummary = { pass: r.pass, total: r.results?.length || 0, ok: (r.results || []).filter(x => x.ok).length, timestamp: r.timestamp };
} catch { /* ignore */ }

// —— RELEASE.md ——
const lines = [];
lines.push(`# 数学工作台 v${version} 版本归档`);
lines.push('');
lines.push(`> 归档时间：${new Date().toISOString()}　｜　版本日期：${date}`);
lines.push('');
lines.push('## 版本信息');
lines.push('');
lines.push('| 项目 | 内容 |');
lines.push('|---|---|');
lines.push(`| 版本号 | \`${version}\`（versionCode ${versionInfo.versionCode}） |`);
lines.push(`| 提交 | \`${commitFull}\`${subject ? ` — ${subject}` : ''} |`);
lines.push(`| 构建模式 | ${version === '5.2.0' ? 'Web 多入口（index.html + mobile.html）+ 离线单文件' : 'Web + 离线单文件'} |`);
lines.push(`| 验收 | ${reportSummary ? `${reportSummary.ok}/${reportSummary.total} 项通过（${reportSummary.timestamp}）` : '见本版单独记录'} |`);
lines.push('');
lines.push('## 归档文件');
lines.push('');
lines.push('| 文件 | 大小 | SHA-256 |');
lines.push('|---|---|---|');
for (const c of copied) lines.push(`| \`${c.name}\` | ${humanSize(c.size)} | \`${c.sha256}\` |`);
lines.push('');
lines.push('## 重新获取');
lines.push('');
lines.push('- 源码：`git checkout ' + (commitShort || 'main') + '`（仓库 `/root/math-workbench`；远端 GitHub 推送后同一提交可查）');
lines.push('- 离线单文件：仓库根 `pnpm run build:single` 后由 `scripts/build-single.mjs` 生成');
lines.push('- 在线版：推送后由 GitHub Actions `自动构建并部署网页版` 构建到 `gh-pages`');
lines.push('');
fs.writeFileSync(path.join(vdir, 'RELEASE.md'), lines.join('\n'));

// —— SHA256SUMS.txt ——
fs.writeFileSync(path.join(vdir, 'SHA256SUMS.txt'), copied.map(c => `${c.sha256}  ${c.name}`).join('\n') + '\n');

// —— meta.json（供索引重建） ——
fs.writeFileSync(path.join(vdir, 'meta.json'), JSON.stringify({
  version, versionCode: versionInfo.versionCode, date, commit: commitFull, commitShort, subject,
  archivedAt: new Date().toISOString(), files: copied.map(c => ({ name: c.name, size: c.size, sha256: c.sha256 })),
  report: reportSummary
}, null, 2));

// —— 重新生成索引 README.md ——
function rebuildIndex() {
  const dirs = fs.readdirSync(archiveRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && /^v\d/.test(d.name))
    .map(d => d.name)
    .sort((a, b) => {
      const pa = a.slice(1).split('.').map(Number), pb = b.slice(1).split('.').map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pb[i] || 0) - (pa[i] || 0); if (d) return d; }
      return 0;
    });
  const rows = [];
  for (const d of dirs) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(archiveRoot, d, 'meta.json'), 'utf8'));
      rows.push(`| [${d}](./${d}/RELEASE.md) | ${m.date} | \`${m.commitShort}\` | ${m.files.filter(f => f.name.endsWith('.html')).map(f => f.name).join('<br>') || '—'} | ${(m.files.length)} 个 |`);
    } catch { /* skip broken */ }
  }
  const idx = [
    '# 数学工作台 · 版本归档',
    '',
    '> 规则：**每个版本都要保存**。每次发版后执行 `node scripts/archive-release.mjs --tag`（或指定历史参数）自动生成归档目录、校验和与 git 标签。',
    '',
    '| 版本 | 日期 | 提交 | 离线单文件 | 文件数 |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '目录内固定包含：`RELEASE.md`（版本说明/校验）、`SHA256SUMS.txt`、`meta.json`、离线单文件、本版提示词与方案、`CHANGELOG.md`、验收报告（若有）。',
    '',
    '对应的 git 标签：`v4.3.0` `v4.4.0` `v5.0.0` `v5.1.0` `v5.2.0`（本地已打；推 GitHub 时用 `git push --tags`）。',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(archiveRoot, 'README.md'), idx);
}
rebuildIndex();

// —— git 标签 ——
if (has('--tag')) {
  const tag = `v${version}`;
  const exists = git(['tag', '-l', tag]);
  if (exists) {
    console.log(`tag ${tag} 已存在，跳过`);
  } else {
    try {
      execFileSync('git', ['tag', '-a', tag, '-m', `V${version}${subject ? ' ' + subject : ''}`, commitShort || 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
      console.log(`已创建注释标签 ${tag} → ${commitShort}`);
    } catch (e) { console.log('打标签失败：' + String(e.message || e)); }
  }
}

console.log(`已归档 v${version}：${vdir}`);
console.log(`文件 ${copied.length} 个：${copied.map(c => c.name).join('、')}`);
console.log(`索引：${path.join(archiveRoot, 'README.md')}`);
