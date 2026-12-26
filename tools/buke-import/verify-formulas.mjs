#!/usr/bin/env node
// Task 4.1：融合内容公式入库前双保险（1）KaTeX 语法严检 —— 遍历 STUDY_BOOK.json / KB.json 里
// 所有新增节（bk_ 开头 / 含「期末不挂科」）的全部 $...$、$$...$$ 与 formulas[].tex，用与内容管线
// 相同的严格参数渲染，任何错误立即非零退出。数值抽检见 numeric_check.py。
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.resolve(HERE, '../content-pipeline/raw');
const study = JSON.parse(fs.readFileSync(path.join(RAW, 'STUDY_BOOK.json'), 'utf8'));
const kb = JSON.parse(fs.readFileSync(path.join(RAW, 'KB.json'), 'utf8'));

let checked = 0, failed = 0;
const errors = [];
const OPTS = { throwOnError: true, strict: 'ignore', displayMode: false, trust: false, maxSize: 50, maxExpand: 2000 };
function chk(tex, display, where) {
  checked++;
  try { katex.renderToString(tex, { ...OPTS, displayMode: !!display }); return true; }
  catch (e) { failed++; errors.push({ where, tex: tex.slice(0, 120), error: String(e.message).slice(0, 120) }); return false; }
}
function scanText(str, where) {
  if (typeof str !== 'string' || !str) return;
  // $$...$$ 先行，再 $...$
  let i = 0;
  while (i < str.length) {
    if (str[i] === '$') {
      const display = str[i + 1] === '$';
      const delim = display ? '$$' : '$';
      const end = str.indexOf(delim, i + delim.length);
      if (end > i) {
        const tex = str.slice(i + delim.length, end);
        if (tex.trim()) chk(tex, display, where);
        i = end + delim.length;
        continue;
      }
      i++; // 孤立 $（由裸文本规则另行检查）
    } else i++;
  }
}
function scanStudy(s) {
  for (const f of s.formulas || []) chk(f.tex, false, `${s.id}/formula`);
  const fields = [['why', s.why]];
  for (const d of s.defs || []) fields.push([`def.${d.t}`, d.t], ['diff', d.c]);
  for (const e of s.examples || []) { fields.push(['ex.title', e.title], ['ex.ans', e.ans], ['ex.tip', e.tip]); (e.steps || []).forEach((x, i) => fields.push([`ex.step${i}`, x])); }
  (s.traps || []).forEach((x, i) => fields.push([`trap${i}`, x]));
  (s.notes || []).forEach((x, i) => fields.push([`note${i}`, x]));
  for (const [tag, v] of fields) scanText(v, `${s.id}/${tag}`);
}
for (const ch of study) for (const s of ch.sections) if (String(s.id).startsWith('bk_')) scanStudy(s);
// KB：若是 HTML，先粗略去标签再扫描（标签属性不含 $），img/a 文本无公式
const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
for (const ch of kb) for (const s of ch.secs) if (String(s.t).includes('【期末不挂科】')) scanText(strip(s.h), `kb/${s.t.slice(0, 12)}`);

console.log(`checked=${checked}, passed=${checked - failed}, failed=${failed}`);
if (failed) { console.log(JSON.stringify(errors.slice(0, 10), null, 1)); process.exit(1); }
