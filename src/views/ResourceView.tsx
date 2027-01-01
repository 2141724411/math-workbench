import { useEffect, useMemo, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { StatRow } from '../components/ui';
import { SubjectTabs } from '../components/SubjectTabs';
import { mediaUrl } from '../lib/utils';
import { ImageViewer } from '../components/ImageViewer';
import type { ResourceItem } from '../types';

declare const __OIDC_FILE_SUFFIX__: string | undefined;
const IS_RTH_BUILD = typeof __OIDC_FILE_SUFFIX__ === 'string' && __OIDC_FILE_SUFFIX__.length > 0;

function formatBytes(bytes?: number) {
  if (!bytes) return '资料库原件';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}
function broadKind(r: ResourceItem) {
  if (r.kind.includes('答案')) return '答案';
  if (/试卷|测试|原卷/.test(r.kind)) return '试卷';
  if (/教材|讲义/.test(r.kind)) return '教材';
  if (!r.parentId) return '资料包';
  return '复习资料';
}

/** 打开原书逐页阅读器（复用图片查看器：捏合缩放、拖拽、键盘翻页） */
function openBukeReader(r: ResourceItem, page = 1) {
  const pages = r.pages || [];
  if (!pages.length) return;
  const items = pages.map((src, i) => ({ src, title: `第 ${i + 1} 页 / 共 ${pages.length} 页` }));
  const idx = Math.max(0, Math.min(pages.length - 1, page - 1));
  store.openModal({
    title: `${r.title} · 原书在线阅读`,
    xl: true,
    bodyClass: 'iv-modal-body',
    render: () => <ImageViewer items={items} initialIndex={idx} defaultFit="width" />
  });
}

export function ResourceView() {
  useStore();
  const resources = store.bundles.core.resources || [];
  const [subject, setSubject] = useState(store.viewParams.subject || 'all');
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const highlighted = store.viewParams.resource || '';
  const questions = store.bundles.qb.questions;
  const exams = store.bundles.eb.exams;
  const parents = useMemo(() => new Map(resources.map(r => [r.id, r])), [resources]);
  const linkedCount = new Set(questions.flatMap(q => q.resourceIds || [])).size;

  useEffect(() => {
    if (!highlighted) return;
    const el = document.querySelector(`[data-resource-id="${CSS.escape(String(highlighted))}"]`);
    el?.scrollIntoView({ block: 'center' });
  }, [highlighted]);

  const filtered = resources.filter(r => {
    if (subject !== 'all' && r.subject !== subject) return false;
    if (kind !== 'all' && broadKind(r) !== kind) return false;
    const parent = r.parentId ? parents.get(r.parentId)?.title || '' : '';
    const hay = `${r.title} ${r.originalName} ${r.status} ${r.note} ${parent}`.toLowerCase();
    return !query.trim() || hay.includes(query.trim().toLowerCase());
  });
  const subjects = store.bundles.core.subjects;
  const subjectName = (id: string) => subjects.find(s => s.id === id)?.name || id;

  return (
    <div data-view-id="resources" class="view-section">
      <div class="page-head">
        <div><h1>资料库</h1><div class="sub">原始资料、可练真题与知识点使用同一套关联 ID · 转录范围与校对状态透明展示</div></div>
      </div>
      <StatRow items={[
        { n: resources.filter(r => !r.parentId).length, l: '资料合集', tone: 'accent' },
        { n: resources.filter(r => r.parentId).length, l: '已收录内部文件' },
        { n: linkedCount, l: '有同源题的资料', tone: 'ok' },
        { n: questions.filter(q => (q.resourceIds || []).length > 0).length, l: '原卷同步题', tone: 'purple' }
      ]} />
      <div class="toolbar-wrap resource-toolbar">
        <SubjectTabs value={subject} onChange={setSubject} />
        <div class="resource-filter-row">
          <input class="input search-input" placeholder="搜索资料名、原文件名或校对状态…" value={query} onInput={e => setQuery((e.target as HTMLInputElement).value)} />
          <select class="select" value={kind} onChange={e => setKind((e.target as HTMLSelectElement).value)} aria-label="资料类型">
            {['all', '资料包', '教材', '试卷', '答案', '复习资料'].map(k => <option value={k} key={k}>{k === 'all' ? '全部类型' : k}</option>)}
          </select>
        </div>
      </div>
      <div class="list-count">显示 {filtered.length} / {resources.length} 条资料记录 · 原卷同步题在题库与真题页共用作答记录</div>
      <div class="resource-grid">
        {filtered.map(r => {
          const linkedQuestions = questions.filter(q => (q.resourceIds || []).includes(r.id));
          const linkedExams = exams.filter(e => (e.resourceIds || []).includes(r.id));
          const parent = r.parentId ? parents.get(r.parentId) : null;
          const inline = Boolean(r.url && typeof window !== 'undefined' && window.__MEDIA_INLINE__?.[r.url]);
          const singleFile = typeof window !== 'undefined' && Boolean(window.__MEDIA_INLINE__);
          const blockedOnHost = Boolean(IS_RTH_BUILD && r.url && /\.(?:zip|doc)$/i.test(r.url) && !inline);
          // 离线单文件不内嵌大体积 PDF（约 4.5MB）；热铁盒不托管 >4MB 原件（平台 413）。
          // 两种情况都改为打开资料库链接；逐页图仍完整内嵌/托管，可在线阅读。
          const needsNetwork = Boolean(singleFile && r.url && !inline && r.sourceUrl);
          const bigPdfOnLibrary = Boolean(IS_RTH_BUILD && r.pages?.length && r.url && !inline && r.sourceUrl);
          const originalHref = r.url ? (blockedOnHost ? (r.sourceUrl || parent?.sourceUrl || '') : (needsNetwork || bigPdfOnLibrary) ? r.sourceUrl! : mediaUrl(r.url)) : '';
          const fromParentPack = blockedOnHost && !r.sourceUrl && Boolean(parent?.sourceUrl);
          return (
            <article key={r.id} data-resource-id={r.id} class={`card resource-card ${highlighted === r.id ? 'is-highlighted' : ''}`}>
              <div class="resource-card-top"><span class="tag accent-tag">{subjectName(r.subject)}</span><span class="tag">{r.kind}</span></div>
              <h3>{r.title}</h3>
              {parent && <div class="resource-parent">所属：{parent.title}</div>}
              <p class="resource-file-name" title={r.originalName}>{r.originalName}</p>
              <p class="muted">{r.note}</p>
              <div class="resource-status"><span class="status-dot" />{r.status}<span>·</span><span>{formatBytes(r.bytes)}</span></div>
              <div class="resource-links">
                {r.pages && r.pages.length > 0 && <button class="btn primary sm" onClick={() => openBukeReader(r)}>在线翻阅（{r.pages.length} 页）</button>}
                {originalHref && <a class={r.pages?.length ? 'btn sm' : 'btn primary sm'} href={originalHref} target="_blank" rel="noopener noreferrer">{r.pages?.length ? (needsNetwork || bigPdfOnLibrary ? 'PDF 原件（资料库）' : 'PDF 原件') : inline && /\.(zip|doc)$/i.test(r.url || '') ? '下载原件' : blockedOnHost ? (fromParentPack ? '所属资料包原件' : '打开原件') : needsNetwork ? '打开原件（联网）' : '阅读原件'}</a>}
                {r.kbRefs && r.kbRefs.length > 0 && (
                  <button class="btn sm" onClick={() => store.openModal({
                    title: `${r.title} · 对应知识章节`, wide: true,
                    render: (close) => (
                      <div class="buke-chapter-list">
                        {r.kbRefs!.map(k => <button key={`${k.ch}-${k.sec}`} class="buke-chapter-item" onClick={() => { close(); store.navigate('kb', { ch: k.ch, sec: k.sec }); }}>{k.title}<span>→</span></button>)}
                      </div>
                    )
                  })}>对应知识章节（{r.kbRefs.length}）</button>
                )}
                {r.sourceUrl && originalHref !== r.sourceUrl && <a class="btn sm" href={r.sourceUrl} target="_blank" rel="noopener noreferrer">资料库原节点</a>}
                {linkedExams.length > 0 && <button class="btn sm" onClick={() => store.navigate('exam', { exam: linkedExams[0].index })}>同步真题（{linkedExams.length}）</button>}
                {linkedQuestions.length > 0 && <button class="btn sm" onClick={() => store.navigate('bank', { qid: linkedQuestions[0].id })}>同源练习（{linkedQuestions.length}）</button>}
                {r.topics.length > 0 && <button class="btn sm subtle" onClick={() => store.navigate('kb', { topic: r.topics[0] })}>关联知识</button>}
                {r.topics.length > 0 && <button class="btn sm subtle" onClick={() => store.navigate('bank', { topic: r.topics[0] })}>按知识点练题</button>}
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && <div class="card empty-box">没有匹配的资料，试试更换科目或关键词。</div>}
    </div>
  );
}
