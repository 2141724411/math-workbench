import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const STAGE = path.join(ROOT, 'dist-single', 'stage');
const htmlPath = path.join(STAGE, 'index.html');
if (!fs.existsSync(htmlPath)) throw new Error('未找到 dist-single/stage/index.html，请先运行 vite build --mode single');

const $ = cheerio.load(fs.readFileSync(htmlPath, 'utf8'), { decodeEntities: false });

// 1. 内联 CSS（KaTeX 字体因 assetsInlineLimit 已转为 data URI）
$('link[rel="stylesheet"]').each((_, el) => {
  const href = $(el).attr('href') || '';
  if (!href) return;
  const p = path.join(STAGE, href.replace(/^\.?\//, ''));
  const css = fs.readFileSync(p, 'utf8');
  $(el).replaceWith(`<style data-inlined="${path.basename(p)}">${css}</style>`);
});
$('link[rel="modulepreload"]').remove();

// 2. 读取内容 AST 包与媒体 data URI 映射
const rdJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const contentDir = path.join(ROOT, 'public', 'content');
const bundles = {
  core: rdJson(path.join(contentDir, 'core.json')),
  qb: rdJson(path.join(contentDir, 'questions.json')),
  eb: rdJson(path.join(contentDir, 'exams.json')),
  mb: rdJson(path.join(contentDir, 'maps.json')),
  media: rdJson(path.join(contentDir, 'media.json')),
  videos: rdJson(path.join(contentDir, 'videos.json')),
  derivations: rdJson(path.join(contentDir, 'derivations.json')),
  kp: rdJson(path.join(contentDir, 'kp.json'))
};
const mediaMap = {};
for (const rel of Object.keys(bundles.media.mediaFiles)) {
  // 离线单文件不内嵌 4.5MB 原书 PDF（base64 后约 6MB）；66 页逐页图仍内嵌可完整翻阅，PDF 原件走资料库链接。
  if (rel === 'media/resources/buke/2025-buke.pdf') continue;
  const info = bundles.media.mediaFiles[rel];
  const abs = path.join(ROOT, 'public', rel);
  if (fs.existsSync(abs)) mediaMap[rel] = `data:${info.mime};base64,${fs.readFileSync(abs).toString('base64')}`;
}

// 2b. 宋浩高数 750 题图：从二进制分包 + manifest 偏移还原每张图的 data URI，直接内嵌进主离线单文件
const packDir = path.join(ROOT, 'public', 'sh750', 'packs');
let sh750PackJs = '';
let sh750PackCount = 0;
let sh750ImgCount = 0;
const safeJson = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
if (fs.existsSync(packDir)) {
  const manifest = JSON.parse(fs.readFileSync(path.join(packDir, 'manifest.json'), 'utf8'));
  const packBufs = new Map();
  for (const p of manifest.packs || []) {
    sh750PackCount++;
    packBufs.set(p.file, fs.readFileSync(path.join(packDir, p.file)));
  }
  const imgMap = {};
  for (const [key, e] of Object.entries(manifest.files || {})) {
    const buf = packBufs.get(e.f);
    if (!buf || e.o + e.l > buf.length) throw new Error(`离线内嵌题图偏移非法: ${key}`);
    imgMap[key] = 'data:image/webp;base64,' + buf.slice(e.o, e.o + e.l).toString('base64');
    sh750ImgCount++;
  }
  if (sh750ImgCount !== 1581 + 30 + 201) throw new Error(`离线内嵌题图数量异常（应 1500 题图 + 81 知识图 + 任大源 30 题面 + 线代/概率全卷 201 题图 = 1812）: ${sh750ImgCount}`);
  sh750PackJs = `window.__SH750_PACKS__=${safeJson(imgMap)};`;
}

const preScript = `<script>window.__SH750_PACKS__=window.__SH750_PACKS__||{};${sh750PackJs}</script><script>window.__V4_CONTENT_BUNDLES__=${safeJson(bundles)};window.__MEDIA_INLINE__=${safeJson(mediaMap)};</script>`;

// 3. 内联模块脚本（模块脚本在文档解析完后执行，晚于前面的经典脚本）
let entryCount = 0;
$('script[src]').each((_, el) => {
  const src = $(el).attr('src') || '';
  const p = path.join(STAGE, src.replace(/^\.?\//, ''));
  if (!fs.existsSync(p)) return;
  const code = fs.readFileSync(p, 'utf8').replace(/<\/script/gi, '<\\/script');
  $(el).replaceWith(`<script type="module" data-inlined="${path.basename(p)}">${code}</script>`);
  entryCount++;
});
$('body').prepend(preScript);
// 内联 favicon
const fav = path.join(ROOT, 'public', 'icons', 'app-icon-192.png');
if (fs.existsSync(fav)) $('link[rel="icon"]').attr('href', `data:image/png;base64,${fs.readFileSync(fav).toString('base64')}`);

if (!entryCount) throw new Error('单文件构建未找到入口 JS');

const html = $.html();
const outDir = path.join(ROOT, 'dist-single');
const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).versionName || '5.1.0';
const outName = `高数工作台_v${pkgVer}_离线单文件.html`;
fs.writeFileSync(path.join(outDir, outName), html);
// 顺便输出便于验证的固定名副本
fs.writeFileSync(path.join(outDir, 'index.html'), html);
console.log(`单文件 HTML 已生成: ${outName} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB), 内嵌媒体 ${Object.keys(mediaMap).length} 个, 题图分包 ${sh750PackCount} 个 / 题图 ${sh750ImgCount} 张`);
