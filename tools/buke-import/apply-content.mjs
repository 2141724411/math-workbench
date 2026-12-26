#!/usr/bin/env node
// Task 3：把《高数不挂科（上）》融合内容幂等合并进 STUDY_BOOK.json 与 KB.json
//
// 用法：node tools/buke-import/apply-content.mjs
//  - 读取 tools/buke-import/data/*.json（按文件名排序）
//  - 每个文件：{ "studyTarget": "ch1", "kbTarget": 0, "study": [...], "kb": [...] }
//  - 幂等：合并前先剔除所有 `bk_` 开头 id 的自学课堂节与含「【期末不挂科】」的 KB 小节，再按序 append
//  - 编号自动计算：study num 接目标章现有最后编号递增；KB t 前缀接目标章现有最后编号递增
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const RAW = path.join(ROOT, 'tools/content-pipeline/raw');
const DATA = path.join(HERE, 'data');

const STUDY_PATH = path.join(RAW, 'STUDY_BOOK.json');
const KB_PATH = path.join(RAW, 'KB.json');

const studyBook = JSON.parse(fs.readFileSync(STUDY_PATH, 'utf8'));
const kbBook = JSON.parse(fs.readFileSync(KB_PATH, 'utf8'));

// 原始基线断言（仅在首次执行时成立；为了方便「脚本重复跑 3 次字节一致」，这里记录首次运行前状态）
const ORIG_KB_STUDS = 94;
const beforeKbHasMark = kbBook.some(ch => ch.secs.some(s => s.t.includes('【期末不挂科】')));
if (!beforeKbHasMark) {
  const n = kbBook.reduce((a, ch) => a + ch.secs.length, 0);
  if (n !== ORIG_KB_STUDS) throw new Error(`KB 原有小节数异常：${n}（应为 ${ORIG_KB_STUDS}）`);
}
const beforeStudyBk = studyBook.some(ch => ch.sections.some(s => String(s.id).startsWith('bk_')));
if (!beforeStudyBk) {
  const n = studyBook.reduce((a, ch) => a + ch.sections.length, 0);
  console.log(`[baseline] 合并前 study 节数=${n}，KB 节数=${kbBook.reduce((a, ch) => a + ch.secs.length, 0)}`);
}

// 1. 剔除旧的融合内容（幂等）
for (const ch of studyBook) ch.sections = ch.sections.filter(s => !String(s.id).startsWith('bk_'));
for (const ch of kbBook) ch.secs = ch.secs.filter(s => !String(s.t).includes('【期末不挂科】'));

// 2. 收集 data 文件（固定顺序）
const orderKey = (f) => f.replace(/-app(\.json)$/, '~app$1'); // 基础章先于 -app 追加文件
const files = fs.existsSync(DATA) ? fs.readdirSync(DATA).filter(f => f.endsWith('.json')).sort((a, b) => orderKey(a).localeCompare(orderKey(b))) : [];
if (!files.length) throw new Error('tools/buke-import/data 下没有内容文件');

const byStudyTarget = new Map(); // target ch id -> sections[]
const byKbTarget = new Map();    // target kb idx -> kb secs[]

for (const f of files) {
  const j = JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
  if (j.studyTarget) {
    if (!byStudyTarget.has(j.studyTarget)) byStudyTarget.set(j.studyTarget, []);
    byStudyTarget.get(j.studyTarget).push(...(j.study || []));
  }
  if (typeof j.kbTarget === 'number') {
    if (!byKbTarget.has(j.kbTarget)) byKbTarget.set(j.kbTarget, []);
    byKbTarget.get(j.kbTarget).push(...(j.kb || []));
  }
}

// 3. 追加到各章末尾
const allNewStudyIds = [];
const studyStats = [];
for (const [targetId, list] of byStudyTarget) {
  const ch = studyBook.find(c => c.id === targetId);
  if (!ch) throw new Error(`找不到 study 目标章 ${targetId}`);
  // 现有最后编号（如 "1.7" -> 7）
  const last = ch.sections[ch.sections.length - 1];
  const m = /^(\d+)\.(\d+)$/.exec(last?.num || '');
  if (!m) throw new Error(`章 ${targetId} 末节编号异常：${last?.num}`);
  const major = m[1];
  let minor = Number(m[2]);
  let added = 0;
  for (const sec of list) {
    if (!sec.id || !String(sec.id).startsWith('bk_')) throw new Error(`新节 id 必须以 bk_ 开头：${sec.id}`);
    allNewStudyIds.push(sec.id);
    minor += 1;
    ch.sections.push({ ...sec, num: `${major}.${minor}` });
    added++;
  }
  studyStats.push({ target: targetId, added, range: `${major}.${Number(m[2]) + 1}-${major}.${minor}` });
}

const allNewKbTitles = [];
const kbStats = [];
for (const [targetIdx, list] of byKbTarget) {
  const ch = kbBook[targetIdx];
  if (!ch) throw new Error(`找不到 KB 目标章下标 ${targetIdx}`);
  const lastT = ch.secs[ch.secs.length - 1]?.t || '';
  const m = /^(\d+)\.(\d+)/.exec(lastT);
  if (!m) throw new Error(`KB 章 ${ch.ch} 末节编号异常：${lastT}`);
  const major = m[1];
  let minor = Number(m[2]);
  let added = 0;
  for (const sec of list) {
    const cleanT = String(sec.t || '').replace(/^【期末不挂科】/, '').trim();
    if (!cleanT) throw new Error('KB 新节缺标题');
    minor += 1;
    const title = `${major}.${minor} 【期末不挂科】${cleanT}`;
    if (!ch.secs.every(s => s.t !== title)) {
      // 不会发生：旧内容已剔除
    }
    allNewKbTitles.push(title);
    ch.secs.push({ t: title, h: sec.h });
    added++;
  }
  kbStats.push({ target: ch.ch, added, range: `${major}.${Number(m[2]) + 1}-${major}.${minor}` });
}

// 4. 唯一性断言
if (new Set(allNewStudyIds).size !== allNewStudyIds.length) throw new Error('新 study 节 id 重复');
if (new Set(allNewKbTitles).size !== allNewKbTitles.length) throw new Error('新 KB 节标题重复');

// 5. 写回（紧凑 JSON，与现有 raw 文件格式一致）
const outStudy = JSON.stringify(studyBook);
const outKb = JSON.stringify(kbBook);
fs.writeFileSync(STUDY_PATH, outStudy);
fs.writeFileSync(KB_PATH, outKb);

console.log(JSON.stringify({ studyStats, kbStats, studyTotal: studyBook.reduce((a, c) => a + c.sections.length, 0), kbTotal: kbBook.reduce((a, c) => a + c.secs.length, 0) }, null, 1));
