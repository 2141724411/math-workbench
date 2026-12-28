import { useMemo, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { Blocks, MathTex, Progress, QuestionImage, Rich, Seg, StatRow } from '../components/ui';
import { SCOPE_LABELS, copyText, plainInlineText } from '../lib/utils';
import { SubjectTabs } from '../components/SubjectTabs';
import { ImageViewer } from '../components/ImageViewer';
import { SymbolHelp } from '../components/SymbolHelp';
import { DerivationStepper } from './V5Views';
import { FunctionPlot } from '../components/plot/FunctionPlot';
import { LearningPath } from '../components/V5Nav';

/** 打开《高数不挂科（上）》原书对应页（页码为书内印刷页码，1 起） */
function openBukeBookAt(page: number) {
  const res = store.bundles.core.resources.find(r => r.id === 'buke-2025-pack');
  const pages = res?.pages || [];
  if (!pages.length) return;
  const idx = Math.max(0, Math.min(pages.length - 1, page - 1));
  const items = pages.map((src, i) => ({ src, title: `第 ${i + 1} 页 / 共 ${pages.length} 页` }));
  store.openModal({
    title: `高数不挂科（上）· 第 ${idx + 1} 页`,
    xl: true,
    bodyClass: 'iv-modal-body',
    render: () => <ImageViewer items={items} initialIndex={idx} defaultFit="width" />
  });
}

export function StudyView() {
  useStore();
  const allChapters = store.bundles.core.study;
  const wantedChapter = store.viewParams.chapter || store.state.settings.chapter;
  const initialSubject = store.viewParams.subject || allChapters.find(c => c.id === wantedChapter)?.subject || 'all';
  const [subject, setSubject] = useState(initialSubject);
  const chapters = subject === 'all' ? allChapters : allChapters.filter(c => (c.subject || 'calculus') === subject);
  const initialIdx = Math.max(0, chapters.findIndex(c => c.id === wantedChapter));
  const [chIdx, setChIdx] = useState(initialIdx < 0 ? 0 : initialIdx);
  const [secIdx, setSecIdx] = useState(store.viewParams.secIndex ?? 0);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [openEx, setOpenEx] = useState<Record<number, boolean>>({ 0: true });
  const ch = chapters[chIdx] || chapters[0];
  const sec = ch.sections[Math.min(secIdx, ch.sections.length - 1)];
  const st = store.stats;
  const doneCount = ch.sections.filter(s => store.state.studyDone.includes(s.id)).length;
  const quotes = store.bundles.core.quotes;
  const quote = quotes[quoteIdx % quotes.length];

  function selectChapter(i: number) {
    setChIdx(i); setSecIdx(0);
    store.act('setSetting', { key: 'chapter', value: chapters[i].id }, true);
  }

  // V5：当前章节关联的交互推导与视频（按 kpId 前缀或章节模块匹配）
  const allDerivations = (store.bundles as any).derivations?.items || [];
  const sectionKpIds = (sec as any).kpIds || [];
  const relatedDerivations = allDerivations.filter((d: any) => sectionKpIds.some((k: string) => d.kpId === k || d.kpId.startsWith(k + '.') || k.startsWith(d.kpId + '.')) || d.kpId.includes((sec as any).topic || '__none__'));
  const videos = (store.bundles as any).videos?.items || [];
  const relatedVideos = videos.filter((v: any) => sectionKpIds.some((k: string) => v.kpId === k || v.kpId.startsWith(k + '.') || k.startsWith(v.kpId + '.')));

  const visibleTopics = new Set(chapters.flatMap(c => c.sections.map(s => s.selfTest).filter(Boolean)));
  const weak = [...st.moduleStats].filter(m => m.total > 0 && (subject === 'all' || visibleTopics.has(m.topic))).sort((a, b) => a.rate - b.rate || b.total - a.total).slice(0, 3);

  return (
    <div data-view-id="study" class="view-section">
      <LearningPath />
      <div class="page-head">
        <div>
          <h1>{ch.chapter}</h1>
          <div class="sub">自学课堂 · {ch.sections.length} 节 · 本章已学 {doneCount}/{ch.sections.length} · C++20 进度内核驱动</div>
        </div>
        <div class="page-head-actions">
          <span class="tag accent-tag">{SCOPE_LABELS[ch.scope] || '数一·数二通用'}</span>
          <button class="btn sm" onClick={() => store.navigate('bank', { topic: sec.selfTest || undefined, subject })}>进入题库</button>
        </div>
      </div>

      <SubjectTabs value={subject} onChange={v => { setSubject(v); setChIdx(0); setSecIdx(0); }} />

      <div class="seg chapter-pills">
        {chapters.map((c, i) => {
          const short = store.bundles.core.chapterMeta[c.id]?.short || c.chapter.slice(0, 4);
          return <button key={c.id} class={i === chIdx ? 'active' : ''} onClick={() => selectChapter(i)}>{short}</button>;
        })}
      </div>

      {st.hasExamDate ? (
        <div class="plan-banner ok-banner">
          <div><b>⏳ 距考研初试还有 {st.daysToExam} 天</b><div class="sub">今日目标 {st.dailyGoal} 题（今日已练 {st.todayDone} 题）· 建议优先攻克薄弱环节</div></div>
          <div class="plan-weak">
            {weak.map(w => <button key={w.topic} class="chip" onClick={() => store.navigate('bank', { topic: w.topic })}>{w.name} {w.rate}%</button>)}
          </div>
        </div>
      ) : (
        <div class="plan-banner">
          <span>⏳ 还没设考试日期——到「设置与备份」填一个，自动生成考前冲刺计划</span>
          <button class="btn sm" onClick={() => store.navigate('settings')}>去设置</button>
        </div>
      )}

      {quote && (
        <div class="quote-banner">
          <div class="quote-mark">“</div>
          <div style="flex:1">
            <div class="quote-q">{quote.q}</div>
            <div class="quote-by">—— {quote.by}{quote.tag ? ` · ${quote.tag}` : ''}</div>
          </div>
          <button class="btn sm" onClick={() => setQuoteIdx((quoteIdx + 1) % Math.max(1, quotes.length))}>换一句</button>
        </div>
      )}

      <div class="card target-card">
        <div class="card-label">本章目标</div>
        <Rich nodes={ch.intro} />
        <Progress pct={(doneCount / Math.max(1, ch.sections.length)) * 100} />
      </div>

      <div class="study-layout">
        <aside class="study-toc card">
          <div class="toc-title">本章目录</div>
          {ch.sections.map((s, i) => {
            const done = store.state.studyDone.includes(s.id);
            return (
              <button key={s.id} class={`toc-item ${i === Math.min(secIdx, ch.sections.length - 1) ? 'active' : ''} ${done ? 'done' : ''}`} onClick={() => setSecIdx(i)}>
                <span>{s.num} {s.title}</span>{done && <span class="done-dot" title="已学完">✓</span>}
              </button>
            );
          })}
        </aside>

        <div class="study-content">
          <div class="sec-head-row">
            <h2><span class="sec-num-badge">{sec.num}</span> {sec.title}</h2>
            <span class="tag">{SCOPE_LABELS[sec.scope] || sec.scope}</span>
          </div>

          <div class="card why-card">
            <div class="card-label teal">为什么学这一节</div>
            <Rich nodes={sec.why} />
          </div>

          {sec.bookSlices && sec.bookSlices.length > 0 && (
            <>
              <div class="section-caption">原书知识精讲 · 宋浩 750</div>
              <div class="card book-slices-card">
                {sec.bookSlices.map((b, bi) => (
                  <figure key={bi} class="book-slice">
                    <figcaption class="book-slice-title"><span class="book-slice-idx">{String(bi + 1).padStart(2, '0')}</span>{b.title}</figcaption>
                    <QuestionImage src={b.src} alt={`宋浩750 原书知识精讲 · ${b.title}`} />
                  </figure>
                ))}
              </div>
            </>
          )}

          {sec.defs.length > 0 && (
            <>
              <div class="section-caption">核心概念拆解</div>
              <div class="defs-list">
                {sec.defs.map((d, i) => (
                  <div key={i} class="card def-card"><div class="def-t">◆ {d.tAst ? <Rich nodes={d.tAst} /> : d.t}</div><div class="def-c"><Rich nodes={d.c} /></div></div>
                ))}
              </div>
            </>
          )}

          {sec.formulas.length > 0 && (
            <>
              <div class="section-caption">核心公式（KaTeX 0.19.1 渲染）</div>
              <div class="formulas-list">
                {sec.formulas.map((f, i) => (
                  <div key={i} class="card formula-box">
                    <MathTex tex={f.tex} display />
                    {f.symbols && f.symbols.length > 0 && <SymbolHelp symbols={f.symbols} />}
                    {f.note.length > 0 && <div class="formula-note">💡 <Rich nodes={f.note} /></div>}
                  </div>
                ))}
              </div>
            </>
          )}

          {relatedDerivations.length > 0 && (
            <>
              <div class="section-caption">交互推导 · 一步一步看懂</div>
              {relatedDerivations.map((d: any) => <div class="card"><DerivationStepper derivation={d} /></div>)}
            </>
          )}

          {relatedVideos.length > 0 && (
            <div class="card video-entry-card">
              <div class="card-label">视频讲解</div>
              <div class="video-row">
                {relatedVideos.map((v: any) => (
                  <a key={v.id} class={`btn sm ${v.status === 'invalid' ? 'is-invalid' : ''}`} href={v.status === 'invalid' ? undefined : v.url} target="_blank" rel="noopener noreferrer">{v.status === 'invalid' ? '视频已失效' : '↗ ' + v.title}</a>
                ))}
              </div>
            </div>
          )}

          {sec.examples.length > 0 && (
            <>
              <div class="section-caption">典型例题 · 按步拆解</div>
              {sec.examples.map((ex, ei) => {
                const isOpen = openEx[ei] ?? false;
                return (
                  <div key={ei} class="card example-card">
                    <button class="example-head" onClick={() => setOpenEx({ ...openEx, [ei]: !isOpen })}>
                      <span>例 {ei + 1} · {ex.titleAst ? <Rich nodes={ex.titleAst} /> : ex.title}</span><span class="muted">{isOpen ? '收起 ▲' : '展开 ▼'}</span>
                    </button>
                    {isOpen && (
                      <div class="example-body">
                        <ol class="step-list">{ex.steps.map((st, si) => <li key={si}><Rich nodes={st} /></li>)}</ol>
                        <div class="example-ans"><b>结论：</b><Rich nodes={ex.ans} /></div>
                        {ex.tip.length > 0 && <div class="example-tip">⚠️ 技巧提示：<Rich nodes={ex.tip} /></div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {(sec as any).notes && (sec as any).notes.length > 0 && (
            <div class="card insight-card">
              <div class="insight-head">
                <div class="card-label insight-label">💡 开悟笔记 · 口诀与答题要领</div>
                <span class="insight-src-tag">整理者补充</span>
              </div>
              <ul class="insight-list">{(sec as any).notes.map((n: any, i: number) => <li key={i}><Rich nodes={n} /></li>)}</ul>
            </div>
          )}

          {sec.traps.length > 0 && (
            <div class="card trap-card">
              <div class="card-label warn">易错警示</div>
              <ul class="trap-list">{sec.traps.map((t, i) => <li key={i}><Rich nodes={t} /></li>)}</ul>
            </div>
          )}

          <div class="study-footer-bar">
            <button class="btn" disabled={secIdx <= 0} onClick={() => setSecIdx(Math.max(0, secIdx - 1))}>← 上一节</button>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
              <button class={`btn ${store.state.studyDone.includes(sec.id) ? 'success-soft' : 'primary'}`} onClick={() => store.act('toggleStudyDone', { id: sec.id })}>
                {store.state.studyDone.includes(sec.id) ? '✓ 已学完（点击取消）' : '标记本节已学完'}
              </button>
              {sec.selfTest && <button class="btn" onClick={() => store.navigate('bank', { topic: sec.selfTest })}>练这一模块的题 →</button>}
              {((sec as any).links || []).map((l: { label: string; url: string }, i: number) => (
                <a key={i} class="btn" href={l.url} target="_blank" rel="noopener noreferrer">🔗 {l.label}</a>
              ))}
            </div>
            <button class="btn" disabled={secIdx >= ch.sections.length - 1} onClick={() => setSecIdx(Math.min(ch.sections.length - 1, secIdx + 1))}>下一节 →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OutlineView() {
  useStore();
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [subject, setSubject] = useState(store.viewParams.subject || 'all');
  const [chFilter, setChFilter] = useState<string>('all');
  const [kw, setKw] = useState('');
  const outline = store.bundles.core.outline;
  const mastered = store.state.mastered;
  const outlineEntries = outline.map((c, ci) => ({ c, ci })).filter(({ c }) => subject === 'all' || (c.subject || 'calculus') === subject);
  let total = 0, done = 0;
  outlineEntries.forEach(({ c, ci }) => c.items.forEach((_, ii) => { total++; if (mastered[`${ci}-${ii}`]) done++; }));

  return (
    <div data-view-id="outline" class="view-section">
      <div class="page-head">
        <div><h1>考点梳理</h1><div class="sub">三科 {outline.reduce((n, c) => n + c.items.length, 0)} 个考点 · 当前 {total} 个 · 勾选掌握状态（旧索引保持兼容）</div></div>
        <div class="page-head-actions">
          <Seg options={[{ value: 'all', label: '全部' }, { value: 'todo', label: '未掌握' }, { value: 'done', label: '已掌握' }]} value={filter} onChange={setFilter} />
          <button class="btn sm" onClick={() => store.confirm('重置掌握状态', `确定清空全部 ${outline.reduce((n, c) => n + c.items.length, 0)} 个考点的掌握勾选吗？`, async () => { await store.act('resetMastered', { confirm: true }); store.toast('已重置'); }, true)}>重置</button>
        </div>
      </div>

      <StatRow items={[
        { n: total, l: '考点总数' }, { n: done, l: '已掌握', tone: 'ok' }, { n: total - done, l: '未掌握', tone: 'warn' }, { n: `${Math.round(done / total * 100)}%`, l: '掌握率', tone: 'purple' }
      ]} />
      <Progress pct={done / total * 100} />
      <div style="height:14px" />

      <SubjectTabs value={subject} onChange={v => { setSubject(v); setChFilter('all'); }} />
      <div class="toolbar-wrap">
        <input class="input search-input" placeholder="搜索考点名称或考查方式…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
        <select class="select" value={chFilter} onChange={e => setChFilter((e.target as HTMLSelectElement).value)}>
          <option value="all">全部章节</option>
          {outlineEntries.map(({ c, ci }) => <option key={ci} value={String(ci)}>{c.ch}</option>)}
        </select>
      </div>

      {outlineEntries.map(({ c, ci }) => {
        if (chFilter !== 'all' && Number(chFilter) !== ci) return null;
        const visible = c.items.map((it, ii) => ({ it, ii, key: `${ci}-${ii}` })).filter(({ it, key }) => {
          const isDone = !!mastered[key];
          if (filter === 'todo' && isDone) return false;
          if (filter === 'done' && !isDone) return false;
          if (kw.trim() && !(it.kp + it.how).toLowerCase().includes(kw.trim().toLowerCase())) return false;
          return true;
        });
        if (!visible.length) return null;
        const chDone = c.items.filter((_, ii) => mastered[`${ci}-${ii}`]).length;
        return (
          <div key={ci} class="outline-ch">
            <div class="outline-ch-head">
              <b>{c.ch}</b><span class="muted">{chDone}/{c.items.length} 已掌握</span>
            </div>
            <div class="kp-grid">
              {visible.map(({ it, ii, key }) => {
                const isDone = !!mastered[key];
                return (
                  <button key={key} class={`kp-card ${isDone ? 'done' : ''}`} data-kp={key} onClick={() => store.act('toggleMastered', { key })}>
                    <div class="kp-top"><b>{it.kpAst ? <Rich nodes={it.kpAst} /> : it.kp}</b><span class={`kp-check ${isDone ? 'on' : ''}`}>{isDone ? '✓' : ''}</span></div>
                    <div class="kp-h">{it.howAst ? <Rich nodes={it.howAst} /> : it.how}</div>
                    <div class="kp-meta">
                      {it.req && <span class={`tag ${it.req.includes('熟练') ? 's1' : ''}`}>{it.req}</span>}
                      {it.lv === 3 && <span class="tag s2">高频</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function KbView() {
  useStore();
  const allKb = store.bundles.core.kb;
  const meta = store.bundles.core.meta;
  const topicParam = store.viewParams.topic || '';
  const topicGlobalIdx = topicParam ? allKb.findIndex(c => c.secs.some(s => s.topic === topicParam) || store.bundles.core.chapterMeta[c.id || '']?.topic === topicParam) : -1;
  const requestedGlobal = typeof store.viewParams.ch === 'number' ? Math.max(0, Math.min(allKb.length - 1, store.viewParams.ch)) : (topicGlobalIdx >= 0 ? topicGlobalIdx : 0);
  const initialSubject = store.viewParams.subject || (topicGlobalIdx >= 0 ? allKb[topicGlobalIdx]?.subject || 'calculus' : 'all');
  const [subject, setSubject] = useState(initialSubject);
  const kbEntries = allKb.map((c, globalIdx) => ({ c, globalIdx })).filter(({ c }) => subject === 'all' || (c.subject || 'calculus') === subject);
  const initialPos = Math.max(0, kbEntries.findIndex(x => x.globalIdx === requestedGlobal));
  const [chIdx, setChIdx] = useState(initialPos);
  const [secIdx, setSecIdx] = useState(typeof store.viewParams.sec === 'number' ? Math.max(0, store.viewParams.sec) : 0);
  const [kw, setKw] = useState('');
  const currentEntry = kbEntries[Math.min(chIdx, Math.max(0, kbEntries.length - 1))] || kbEntries[0];
  const ch = currentEntry.c;
  const globalChIdx = currentEntry.globalIdx;

  const filteredSecs = ch.secs.map((s, i) => ({ s, i })).filter(({ s }) => {
    if (!kw.trim()) return true;
    const t = (s.t + ' ' + JSON.stringify(s.blocks)).toLowerCase();
    return t.includes(kw.trim().toLowerCase());
  });
  const activeIdx = Math.min(secIdx, ch.secs.length - 1);
  const sec = ch.secs[activeIdx];
  const kbDerivations = (store.bundles as any).derivations?.items || [];
  const kbKp = `${ch.id || ''}:${sec.t}`;
  // 用章节标题/内容关键词匹配推导与动态图（知识库章节没有 kpId 字段）
  const matchText = (s: string) => sec.t.includes(s) || JSON.stringify(sec.blocks).includes(s);
  const relatedDerivations = kbDerivations.filter((d: any) => /极限|泰勒|导数定义|换元/.test(d.title) && (matchText('极限') || matchText('泰勒') || matchText('导数') || matchText('换元') || matchText('极坐标')));
  const showPlot = matchText('极限') || matchText('导数') || matchText('积分') || matchText('函数') || matchText('泰勒');
  const mk = `${globalChIdx}-${activeIdx}`;
  const m = meta[mk];
  const mAst = store.bundles.core.metaAst?.[mk];
  const topicKey = ch.secs[activeIdx]?.topic || store.bundles.core.chapterMeta[ch.id || `ch${globalChIdx + 1}`]?.topic;

  return (
    <div data-view-id="kb" class="view-section">
      <div class="page-head">
        <div><h1>知识库</h1><div class="sub">{allKb.reduce((sum, c) => sum + c.secs.length, 0)} 节完整讲义正文 · 基本知识 / 开悟笔记 / 公式 / 易错陷阱随节对照</div></div>
      </div>
      <SubjectTabs value={subject} onChange={v => { setSubject(v); setChIdx(0); setSecIdx(0); }} />
      <div class="seg chapter-pills">
        {kbEntries.map(({ c }, i) => <button key={c.id || i} class={i === chIdx ? 'active' : ''} onClick={() => { setChIdx(i); setSecIdx(0); }}>{c.ch.split('、')[1] || c.ch}</button>)}
      </div>

      <div class="study-layout">
        <aside class="study-toc card">
          <div class="toc-title">{ch.ch} · 共 {ch.secs.length} 节</div>
          <div style="padding:0 8px 8px"><input class="input" placeholder="筛选本节标题/内容" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} /></div>
          <div class="toc-scroll">
            {filteredSecs.map(({ s, i }) => (
              <button key={i} class={`toc-item ${i === activeIdx ? 'active' : ''}`} onClick={() => setSecIdx(i)}><span>{s.t}</span></button>
            ))}
            {!filteredSecs.length && <div class="muted" style="padding:12px;font-size:12px">没有匹配的小节</div>}
          </div>
        </aside>

        <div class="study-content">
          <div class="sec-head-row"><h2>{sec.t}</h2><div style="display:flex;gap:8px;flex-wrap:wrap">
            {store.viewParams.fromQ && <button class="btn sm primary" data-testid="kb-back-to-question" onClick={() => store.goBack()}>← 回到这道题</button>}
            {store.viewParams.fromCard && <button class="btn sm primary" data-testid="kb-back-to-flash" onClick={() => store.goBack()}>← 回到闪卡</button>}
            {store.viewParams.fromNode && <button class="btn sm primary" data-testid="kb-back-to-map" onClick={() => store.goBack()}>← 回到导图</button>}
            {sec.book?.page ? <button class="btn sm" title="打开《高数不挂科（上）》原书对应页" onClick={() => openBukeBookAt(sec.book!.page)}>原书 P{sec.book.page}</button> : null}
            {topicKey && <button class="btn sm" onClick={() => store.navigate('bank', { topic: topicKey })}>练本章习题 →</button>}
            <button class="btn sm" data-testid="kb-practice-this" onClick={() => store.navigate('bank', { kpIds: sec.kpIds || [], fromKp: { ch: globalChIdx, sec: activeIdx, title: sec.t, count: undefined }, subject: ch.subject || 'calculus' })}>练这一节 →</button>
          </div></div>
          <div class="card kb-body-card">
            <div class="card-label">本章导读</div>
            <Rich nodes={ch.brief} />
            <hr class="divider" />
            <Blocks blocks={sec.blocks} />
          </div>
          {showPlot && (
            <div class="card" style="margin-top:12px">
              <div class="card-label">动态图像 · 拖动参数看变化</div>
              <FunctionPlot compact />
            </div>
          )}
          {relatedDerivations.length > 0 && (
            <div class="card" style="margin-top:12px">
              <div class="card-label">交互推导 · 一步一步看懂</div>
              {relatedDerivations.slice(0, 2).map((d: any) => <DerivationStepper key={d.id} derivation={d} />)}
            </div>
          )}
          {m && (
            <div class="meta-grid">
              {m.p && <div class="card meta-card pre"><div class="card-label">前置基础</div><div style="font-size:13.5px">{mAst?.p?.length ? <Rich nodes={mAst.p} /> : m.p}</div></div>}
              {m.c && m.c.length > 0 && (
                <div class="card meta-card core">
                  <div class="card-label ok">核心结论速记</div>
                  <ul class="compact-list">{m.c.map((x, i) => <li key={i}>{mAst?.c?.[i]?.length ? <Rich nodes={mAst.c[i]} /> : x}</li>)}</ul>
                </div>
              )}
              {m.tr && m.tr.length > 0 && (
                <div class="card meta-card trap">
                  <div class="card-label warn">易踩陷阱</div>
                  <ul class="compact-list">{m.tr.map((x, i) => <li key={i}>{mAst?.tr?.[i]?.length ? <Rich nodes={mAst.tr[i]} /> : x}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          <div style="display:flex;justify-content:space-between;margin-top:12px">
            <button class="btn" disabled={activeIdx <= 0} onClick={() => setSecIdx(activeIdx - 1)}>← 上一节</button>
            <button class="btn" disabled={activeIdx >= ch.secs.length - 1} onClick={() => setSecIdx(activeIdx + 1)}>下一节 →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FormulaView() {
  useStore();
  const groups = store.bundles.core.formulaSheet;
  const [subject, setSubject] = useState(store.viewParams.subject || 'all');
  const [group, setGroup] = useState('all');
  const [kw, setKw] = useState('');
  const visibleGroups = groups.filter(g => subject === 'all' || (g.subject || 'calculus') === subject);

  const items = useMemo(() => {
    const out: { group: string; name: string; tex: string; note: any; id: string }[] = [];
    visibleGroups.forEach(g => {
      if (group !== 'all' && g.group !== group) return;
      g.items.forEach(it => {
        const hay = (it.name + ' ' + it.tex + ' ' + plainInlineText(it.note)).toLowerCase();
        if (kw.trim() && !hay.includes(kw.trim().toLowerCase())) return;
        out.push({ ...it, group: g.group });
      });
    });
    return out;
  }, [group, kw, subject]);

  return (
    <div data-view-id="formula" class="view-section">
      <div class="page-head">
        <div><h1>公式速查</h1><div class="sub">{groups.reduce((a, g) => a + g.items.length, 0)} 条核心公式 · 全部 KaTeX 0.19.1 渲染 · 备注数学片段也已结构化</div></div>
        <button class="btn primary sm" onClick={() => store.navigate('flash')}>去闪卡背公式 →</button>
      </div>
      <SubjectTabs value={subject} onChange={v => { setSubject(v); setGroup('all'); }} />
      <input class="input search-input full" placeholder="搜索公式名称、说明或 LaTeX 命令（如 行列式 / 贝叶斯 / frac）…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
      <div class="seg wrap-seg" style="margin:12px 0 18px">
        <button class={group === 'all' ? 'active' : ''} onClick={() => setGroup('all')}>全部</button>
        {visibleGroups.map(g => <button key={g.group} class={group === g.group ? 'active' : ''} onClick={() => setGroup(g.group)}>{g.group}</button>)}
      </div>

      <div class="formula-sheet-grid">
        {items.map((it, i) => (
          <div key={`${it.id}-${i}`} class="card formula-sheet-card">
            <div class="fsc-head"><b>{it.name}</b><span class="tag">{it.group}</span></div>
            <MathTex tex={it.tex} display />
            {(it as any).symbols && (it as any).symbols.length > 0 && <SymbolHelp symbols={(it as any).symbols} />}
            {it.note.length > 0 && <div class="formula-note"><Rich nodes={it.note} /></div>}
            <div style="display:flex;justify-content:flex-end;margin-top:8px">
              <button class="btn xs" onClick={async () => { const ok = await copyText(it.tex); store.toast(ok ? '已复制 LaTeX 源码' : '复制失败'); }}>复制 LaTeX</button>
            </div>
          </div>
        ))}
      </div>
      {!items.length && <div class="card empty-box">没有匹配的公式</div>}
    </div>
  );
}
