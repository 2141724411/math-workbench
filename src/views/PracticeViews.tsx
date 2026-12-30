import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import type { MockQuestion, MockReview, MockSession, QuestionItem } from '../types';
import { MathTex, Progress, Rich, Seg, StatRow } from '../components/ui';
import { QuestionCard } from '../components/QuestionCard';
import { ImageViewer } from '../components/ImageViewer';
import { copyText, DIFF_NAMES, fmtDuration, mediaUrl, openExternal } from '../lib/utils';
import { recordHint } from '../lib/progressStore';
import { SubjectTabs } from '../components/SubjectTabs';
import { isMobileShell, readMobileFocusPref, writeMobileFocusPref } from '../lib/mobile';

const PAGE_SIZE = 24;
function fromLabel(from: unknown): string {
  const m: Record<string, string> = { exam: '真题原卷', analysis: '学习分析', weak: '薄弱点', recommend: '推荐练习', favorites: '收藏', collection: '错题本', knowledge: '知识', mock: '模考', map: '导图' };
  return m[String(from)] || '上一页';
}


export function BankView() {
  useStore();
  // V5.1：位置记忆（筛选/页码/当前题/滚动）——从知识、真题、分析页返回时恢复到原处
  const mem = (() => {
    try { return JSON.parse(sessionStorage.getItem('mw_bank_state') || '{}'); } catch { return {}; }
  })();
  const vp = store.viewParams || {};
  const initialTopic = vp.topic || mem.topic || 'all';
  const [topic, setTopic] = useState<string>(initialTopic);
  const [subject, setSubject] = useState<string>(vp.subject || mem.subject || 'all');
  const [diff, setDiff] = useState<number>(Number(vp.diff) || Number(mem.diff) || 0);
  const [type, setType] = useState<string>(vp.type || mem.type || 'all');
  const [course, setCourse] = useState<string>(vp.course || mem.course || 'all');
  const [queryInput, setQueryInput] = useState<string>(vp.query ?? mem.query ?? '');
  const [query, setQuery] = useState<string>(vp.query ?? mem.query ?? '');
  // V5.1 状态页签：all / untried（未做）/ done（已做）/ wrong（做错；与错题本同一口径）
  const [status, setStatus] = useState<string>(vp.status || mem.status || 'all');
  const [wrongOnly, setWrongOnly] = useState<boolean>(!!vp.wrongOnly);
  const [favOnly, setFavOnly] = useState<boolean>(!!vp.favOnly);
  const [randomId, setRandomId] = useState<string | null>(vp.qid || null);
  const [page, setPage] = useState<number>(Number(vp.page) || Number(mem.page) || 0);
  const [result, setResult] = useState<{ total: number; ids: string[] }>({ total: 0, ids: [] });
  // V5.1：从知识页「练这一节」传来的规范知识点 id（只在本次进入有效）
  const kpIds: string[] = Array.isArray(vp.kpIds) ? vp.kpIds : [];
  const listRef = useRef<HTMLDivElement>(null);
  // V5.2 手机端网页专属：一题一屏（默认开，可切列表）、筛选折叠、左右滑动切题
  const mobileShell = isMobileShell();
  const [focusMode, setFocusMode] = useState<boolean>(() => mobileShell && readMobileFocusPref());
  const [focusIdx, setFocusIdx] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const stageTouch = useRef<{ x: number; y: number; t: number; dragging?: boolean } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(queryInput); setPage(0); }, 180);
    return () => clearTimeout(t);
  }, [queryInput]);

  // 记录当前位置，供返回时恢复
  useEffect(() => {
    try { sessionStorage.setItem('mw_bank_state', JSON.stringify({ subject, topic, diff, type, course, query, status, page, randomId })); } catch {}
  }, [subject, topic, diff, type, course, query, status, page, randomId]);

  const filterKey = JSON.stringify({ subject, topic, diff, type, course, query, status, wrongOnly, favOnly, randomId, page, kpIds, focusMode });

  // V5.2：筛选条件或模式变化时回到第一题
  useEffect(() => { setFocusIdx(0); }, [filterKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params: any = {
        subject, topic, diff, type, course, query, status,
        wrongOnly, favOnly,
        offset: randomId ? 0 : (focusMode ? 0 : page * PAGE_SIZE),
        limit: randomId ? 1 : (focusMode ? 2000 : PAGE_SIZE)
      };
      if (kpIds.length) params.kpIds = kpIds;
      if (randomId) params.ids = [randomId];
      const r = await store.core.call<{ total: number; ids: string[] }>('filterQuestions', params);
      if (!cancelled) setResult(r);
    })();
    return () => { cancelled = true; };
  }, [filterKey, store.state.revision]);

  // 从别的页面回来：滚动到原来那道题（若还在列表中）
  useEffect(() => {
    if (vp.qid && items && items.length) {
      const el = document.querySelector(`.q-card[data-qid="${String(vp.qid)}"]`);
      if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('v5-return-highlight'); setTimeout(() => el.classList.remove('v5-return-highlight'), 2000); }
    }
  }, [vp.qid, result.ids.length]);

  const qMap = useMemo(() => new Map(store.bundles.qb.questions.map(q => [q.id, q])), []);
  const items = result.ids.map(id => qMap.get(id)).filter(Boolean) as QuestionItem[];
  const safeFocusIdx = Math.min(focusIdx, Math.max(0, items.length - 1));
  const shownItems = focusMode ? items.slice(safeFocusIdx, safeFocusIdx + 1) : items;
  const st = store.stats;
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  const visibleModEntries = Object.entries(store.bundles.core.modName).filter(([key]) => subject === 'all' || store.bundles.qb.questions.some(q => q.topic === key && (q.subject || 'calculus') === subject));

  function pickRandom() {
    const all = store.bundles.qb.questions;
    const pool = result.total > 0 && !randomId ? result.ids : all.map(q => q.id);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setRandomId(pick); setPage(0);
  }

  // V5.2：手机单题模式切换 / 切题 / 滑动
  const toggleFocusMode = () => {
    setFocusMode(prev => { const nv = !prev; writeMobileFocusPref(nv); return nv; });
    setFocusIdx(0); setPage(0);
  };
  const goFocus = (delta: number) => {
    setFocusIdx(Math.max(0, Math.min(items.length - 1, safeFocusIdx + delta)));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };
  const onStageTouchStart = (e: any) => {
    if (e.touches && e.touches.length === 1) {
      const t = e.touches[0];
      stageTouch.current = { x: t.clientX, y: t.clientY, t: Date.now() };
    }
  };
  const resetStageDrag = () => {
    const el = listRef.current;
    if (!el) return;
    el.classList.remove('is-dragging');
    el.style.transform = '';
  };
  const onStageTouchMove = (e: any) => {
    const st0 = stageTouch.current;
    if (!st0 || !focusMode || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - st0.x; const dy = t.clientY - st0.y;
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.1) return;
    const el = listRef.current;
    if (!el) return;
    st0.dragging = true;
    const limit = (el.clientWidth || 360) * 0.3;
    const shift = Math.max(-limit, Math.min(limit, dx * 0.32));
    el.classList.add('is-dragging');
    el.style.transform = `translate3d(${shift.toFixed(1)}px,0,0)`;
  };
  const onStageTouchEnd = (e: any) => {
    const st0 = stageTouch.current; stageTouch.current = null;
    resetStageDrag();
    if (!st0 || !focusMode || !e.changedTouches || !e.changedTouches.length) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - st0.x; const dy = t.clientY - st0.y;
    const need = st0.dragging ? 46 : 64;
    if (Math.abs(dx) >= need && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) goFocus(1); else goFocus(-1);
    }
  };

  // V5.1：从某个知识节来的「正在练这一节」
  const fromKp = vp.fromKp as { ch?: number; sec?: number; title?: string; count?: number } | undefined;
  const resetFilter = () => { setSubject('all'); setTopic('all'); setDiff(0); setType('all'); setCourse('all'); setStatus('all'); setWrongOnly(false); setFavOnly(false); setQueryInput(''); setQuery(''); setPage(0); setRandomId(null); };

  return (
    <div data-view-id="bank" class={`view-section v5-mobile-bank ${focusMode ? 'is-focus' : ''} ${mobileShell ? 'is-mobile-shell' : ''}`}>
      <div class="page-head">
        <div><h1>题库练习</h1><div class="sub">{store.bundles.qb.questions.length} 道题 · 高数 / 线代 / 概率论 · 原卷同源题共享作答、错题与收藏</div></div>
        <div class="page-head-actions">
          {vp.from && (
            <button class="btn sm" data-testid="bank-back" onClick={() => {
              // V5.1：按来源返回原页面与上下文（真题原卷 / 分析页 / 错题本 / 知识 / 推荐）
              const from = String(vp.from);
              if (from === 'exam' && typeof vp.examIndex === 'number') store.navigate('exam', { exam: vp.examIndex, subject: vp.subject || 'calculus' });
              else if (from === 'analysis') store.navigate('analysis');
              else if (from === 'weak') store.navigate('weak');
              else if (from === 'recommend') store.navigate('recommend');
              else if (from === 'favorites') store.navigate('favorites');
              else if (from === 'collection') store.navigate('collection');
              else if (from === 'knowledge' && vp.kbCh != null) store.navigate('kb', { ch: vp.kbCh, sec: vp.kbSec ?? 0 });
              else if (from === 'mock') store.navigate('mock');
              else if (from === 'map') store.navigate('maps');
              else store.goBack();
            }}>← 返回{fromLabel(vp.from)}</button>
          )}
          <button class="btn primary sm" onClick={pickRandom}>随机练一题</button>
          {randomId && <button class="btn sm" onClick={() => setRandomId(null)}>返回列表</button>}
          <button class="btn sm" onClick={() => store.confirm('清空刷题进度', '将清空所有题目的作答记录、错题本和连对计数（保留收藏、笔记与考点勾选），确定吗？', async () => { await store.act('clearRecords', { confirm: true, clearWrong: true }); setRandomId(null); store.toast('刷题进度已清空'); }, true)}>清空进度</button>
        </div>
      </div>

      {mobileShell && (
        <div class="m-bank-top" data-testid="m-bank-top">
          <div class="m-bank-pos" data-testid="m-focus-pos">
            {focusMode ? <>第 <b>{items.length ? safeFocusIdx + 1 : 0}</b> / {items.length || result.total} 题</> : <>共 {result.total} 题</>}
          </div>
          <button type="button" class="btn sm" data-testid="m-focus-toggle" onClick={toggleFocusMode}>{focusMode ? '列表模式' : '单题模式'}</button>
          <button type="button" class={`btn sm ${filtersOpen ? 'primary' : ''}`} data-testid="m-filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)}>{filtersOpen ? '收起筛选' : '筛选 / 搜索'}</button>
          <button type="button" class="btn sm m-clear-btn" data-testid="m-clear-progress" onClick={() => store.confirm('清空刷题进度', '将清空所有题目的作答记录、错题本和连对计数（保留收藏、笔记与考点勾选），确定吗？', async () => { await store.act('clearRecords', { confirm: true, clearWrong: true }); setRandomId(null); store.toast('刷题进度已清空'); }, true)}>清空进度</button>
          {focusMode && items.length > 0 && (
            <div class="m-bank-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, ((safeFocusIdx + 1) / Math.max(1, items.length)) * 100)}%` }} /></div>
          )}
        </div>
      )}

      {fromKp && (
        <div class="v5-from-kp-banner">
          <b>正在练：{fromKp.title || '本节'}</b>
          <span class="muted">共 {fromKp.count ?? result.total} 题</span>
          <button class="btn sm" onClick={() => store.navigate('kb', { ch: fromKp.ch ?? 0, sec: fromKp.sec ?? 0 })}>返回知识</button>
        </div>
      )}

      <div class="m-bank-stats">
        <StatRow items={[
          { n: st.totalQ, l: '题库总数' }, { n: st.done, l: '已做', tone: 'ok' },
          { n: Math.max(0, st.totalQ - st.done), l: '未做', tone: 'purple' }, { n: `${st.rate}%`, l: '正确率', tone: 'accent' }
        ]} />
      </div>

      <div class={`toolbar-wrap m-bank-toolbar ${filtersOpen ? 'open' : ''}`}>
        {mobileShell && <div class="m-filter-stat">共 {result.total} 题 · 已做 {st.done}/{st.totalQ} · 正确率 {st.rate}%</div>}
        <SubjectTabs value={subject} onChange={v => { setSubject(v); setTopic('all'); setPage(0); setRandomId(null); }} />
        <input class="input search-input" placeholder="搜索题干、编号或知识点…" value={queryInput} onInput={e => { setQueryInput((e.target as HTMLInputElement).value); setRandomId(null); }} />
        <div class="seg wrap-seg v5-status-tabs" role="tablist" aria-label="做题状态">
          {[
            { k: 'all', label: '全部' },
            { k: 'untried', label: '未做' },
            { k: 'done', label: '已做' },
            { k: 'wrong', label: '错题' }
          ].map(x => <button key={x.k} role="tab" aria-selected={status === x.k && !wrongOnly} data-status={x.k} class={status === x.k && !wrongOnly ? 'active' : ''} onClick={() => { setStatus(x.k); setPage(0); setRandomId(null); setWrongOnly(false); }}>{x.label}</button>)}
        </div>
        <div class="seg wrap-seg">
          <button class={topic === 'all' ? 'active' : ''} onClick={() => { setTopic('all'); setPage(0); setRandomId(null); }}>全部模块</button>
          {visibleModEntries.map(([k, v]) => <button key={k} class={topic === k ? 'active' : ''} onClick={() => { setTopic(k); setPage(0); setRandomId(null); }}>{v}</button>)}
        </div>
        <Seg options={[{ value: 0, label: '全部难度' }, { value: 1, label: '基础' }, { value: 2, label: '中等' }, { value: 3, label: '困难' }]} value={diff} onChange={v => { setDiff(Number(v)); setPage(0); }} />
        <Seg options={[{ value: 'all', label: '全部题型' }, { value: 'choice', label: '选择题' }, { value: 'fill', label: '填空题' }, { value: 'solve', label: '解答题' }]} value={type} onChange={v => { setType(String(v)); setPage(0); }} />
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button class={`btn sm ${course !== 'all' ? 'primary' : ''}`} onClick={() => { setCourse(course === 'all' ? 's1' : course === 's1' ? 's2' : 'all'); setPage(0); }}>{course === 'all' ? '全部数类' : course === 's1' ? '数一' : '数二'}</button>
          <button class={`chip ${favOnly ? 'on' : ''}`} onClick={() => { setFavOnly(!favOnly); setPage(0); }}>只看收藏（{store.state.fav.length}）</button>
          {(status !== 'all' || wrongOnly) && <button class="chip" onClick={resetFilter}>清除筛选</button>}
        </div>
      </div>

      <div class="list-count">显示 {result.total} 道匹配题目{randomId ? '（随机抽题模式）' : ` · 第 ${page + 1}/${totalPages} 页`} · 已做 {st.done} / 未做 {Math.max(0, st.totalQ - st.done)}</div>

      <div class={`question-list m-focus-stage ${focusMode ? 'is-focus' : ''}`} ref={listRef} onTouchStart={onStageTouchStart} onTouchMove={onStageTouchMove} onTouchEnd={onStageTouchEnd} onTouchCancel={() => { stageTouch.current = null; resetStageDrag(); }}>
        {shownItems.map(q => <QuestionCard key={q.id} q={q} mode="bank" />)}
        {!shownItems.length && <div class="card empty-box">没有匹配的题目，试试放宽筛选条件</div>}
      </div>

      {mobileShell && focusMode && items.length > 0 && (
        <div class="m-focus-bar" data-testid="m-focus-bar">
          <button type="button" class="m-focus-btn" data-testid="m-focus-prev" disabled={safeFocusIdx <= 0} onClick={() => goFocus(-1)}>‹ 上一题</button>
          <span class="m-focus-count">{safeFocusIdx + 1}<small> / {items.length}</small></span>
          <button type="button" class="m-focus-btn" data-testid="m-focus-next" disabled={safeFocusIdx >= items.length - 1} onClick={() => goFocus(1)}>下一题 ›</button>
        </div>
      )}

      {!randomId && !focusMode && result.total > PAGE_SIZE && (
        <div class="pagination">
          <button class="btn sm" disabled={page <= 0} onClick={() => { setPage(p => p - 1); window.scrollTo(0, 0); }}>← 上一页</button>
          <span>第 {page + 1} / {totalPages} 页</span>
          <button class="btn sm" disabled={page >= totalPages - 1} onClick={() => { setPage(p => p + 1); window.scrollTo(0, 0); }}>下一页 →</button>
        </div>
      )}
    </div>
  );
}

export function ExamView() {
  useStore();
  const exams = store.bundles.eb.exams;
  const [idx, setIdx] = useState<number>(typeof store.viewParams.exam === 'number' ? store.viewParams.exam : -1);
  const [subject, setSubject] = useState<string>(store.viewParams.subject || 'all');
  const [showAll, setShowAll] = useState(false);
  const [openMap, setOpenMap] = useState<Record<number, boolean>>({});
  const [kw, setKw] = useState('');
  const questionMap = useMemo(() => new Map(store.bundles.qb.questions.map(q => [q.id, q])), []);
  const visibleExams = exams.map((e, index) => ({ e, index })).filter(({ e }) => subject === 'all' || (e.subject || 'calculus') === subject);
  const transcribedCount = exams.filter(e => (e.resourceIds || []).length > 0 && !e.full).length;
  const fullCount = exams.filter(e => e.full).length;

  if (idx < 0 || !exams[idx]) {
    return (
      <div data-view-id="exam" class="view-section">
        <div class="page-head"><div><h1>期末真题</h1><div class="sub">{exams.length} 套期末 / 考研卷 · 含 {transcribedCount} 套资料精选转录卷、{fullCount} 套原卷全卷 · 同源题共享作答、错题、收藏与笔记</div></div></div>
        <SubjectTabs value={subject} onChange={v => { setSubject(v); setIdx(-1); setKw(''); }} />
        <div class="list-count">显示 {visibleExams.length} / {exams.length} 套 · “精选转录”是原卷节选转录，“原卷全卷”为原卷逐题切片（题干图 + 答案图），校对状态见资料库</div>
        <div class="exam-grid">
          {visibleExams.map(({ e, index }) => (
            <button key={e.id || index} class="card exam-card" onClick={() => { setIdx(index); setOpenMap({}); setShowAll(false); }}>
              <div class="exam-kind">{e.full ? '资料同步 · 原卷全卷' : (e.resourceIds || []).length ? '资料同步 · 精选转录' : '真题精编'} #{index + 1}</div>
              <h3>{e.name}</h3>
              <p class="muted">{e.source || '内置真题库'}</p>
              <div class="exam-foot"><span class="tag accent-tag">{e.questions.length} 道题</span><span class="accent-text">开始练习 →</span></div>
            </button>
          ))}
        </div>
        {!visibleExams.length && <div class="card empty-box">当前科目暂无试卷。</div>}
      </div>
    );
  }

  const paper = exams[idx];
  const qs = paper.questions.map((q, qi) => ({ q, qi })).filter(({ q }) => !kw.trim() || JSON.stringify(q.qAst).toLowerCase().includes(kw.toLowerCase()));
  return (
    <div data-view-id="exam" class="view-section">
      <div class="page-head">
        <div><h1>{paper.name}</h1><div class="sub">{paper.source} · 共 {paper.questions.length} 题 · 已转录同源题可直接作答并同步学习记录</div></div>
        <div class="page-head-actions">
          <button class="btn sm" onClick={() => setIdx(-1)}>← 返回套卷列表</button>
          <button class="btn sm" onClick={() => setShowAll(!showAll)}>{showAll ? '收起全部答案' : '显示全部答案'}</button>
          <button class="btn sm" onClick={() => { document.body.classList.add('printing-all'); setTimeout(() => window.print(), 100); }}>打印</button>
        </div>
      </div>
      <SubjectTabs value={subject} onChange={v => { setSubject(v); setIdx(-1); setKw(''); }} />
      <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
        <input class="input search-input" placeholder="本卷内搜索题干…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
        <select class="select" value={idx} onChange={e => { setIdx(Number((e.target as HTMLSelectElement).value)); setOpenMap({}); setShowAll(false); }}>
          {visibleExams.map(({ e, index }) => <option key={e.id || index} value={index}>{e.name}（{e.questions.length}题）</option>)}
        </select>
      </div>
      {qs.map(({ q, qi }) => {
        const bankQuestion = questionMap.get(q.id);
        if (bankQuestion) {
          return (
            <div key={q.id} class="exam-linked-question">
              <div class="exam-linked-bar"><span>本卷第 {qi + 1} 题 · 题库同 ID：{q.id}</span><button class="btn sm" onClick={() => store.navigate('bank', { qid: q.id, subject: bankQuestion.subject || 'calculus', from: 'exam', examIndex: paper.index, examQ: qi })}>题库同题</button></div>
              <QuestionCard q={bankQuestion} mode="bank" showAnswer={showAll} hideExamLink extraTags={[`本卷第 ${qi + 1} 题`]} />
            </div>
          );
        }
        const open = showAll || !!openMap[qi];
        return (
          <div key={q.id || qi} class="q-card">
            <div class="q-top"><span class="q-id">第 {qi + 1} 题</span><span class="tag">{store.bundles.core.modName[q.topic] || q.topic || '综合'}</span></div>
            <div class="q-text"><Rich nodes={q.qAst} /></div>
            {q.optionsAst.length > 0 && <div class="q-opts static-opts">{q.optionsAst.map((o, oi) => <div key={oi} class="q-opt"><b class="opt-letter">{String.fromCharCode(65 + oi)}</b><span class="opt-body"><Rich nodes={o} /></span></div>)}</div>}
            <div class="q-actions">
              <button class="btn sm" onClick={() => setOpenMap({ ...openMap, [qi]: !openMap[qi] })}>{open ? '收起解析' : '查看答案与解析'}</button>
              {q.answerIndex != null && <button class={`btn sm ${open ? 'success-soft' : ''}`} onClick={() => { setOpenMap({ ...openMap, [qi]: true }); }}>定位正确选项</button>}
              {q.topic && <button class="btn sm subtle" onClick={() => store.navigate('kb', { topic: q.topic })}>关联知识</button>}
            </div>
            <div class={`q-ans print-answer ${open ? 'show' : ''}`}>
              <div><b>参考答案：</b>{q.answerIndex != null ? <span class="accent-text" style="font-weight:700">{String.fromCharCode(65 + q.answerIndex)}</span> : <Rich nodes={q.answerAst} />}</div>
              {q.answerIndex != null && q.answerAst.length > 0 && <div class="muted" style="font-size:12px;margin-top:4px">原卷标注：<Rich nodes={q.answerAst} /></div>}
              <div style="margin-top:8px"><b>解析：</b><Rich nodes={q.solutionAst} /></div>
            </div>
          </div>
        );
      })}
      {!qs.length && <div class="card empty-box">本卷没有匹配搜索词的题目。</div>}
    </div>
  );
}

function buildMockFromExam(exIndex: number, shuffle: boolean): MockSession {
  const e = store.bundles.eb.exams[exIndex];
  const qs: MockQuestion[] = e.questions.map(q => ({
    id: q.id, topic: q.topic, subject: q.subject, kp: q.kp, resourceIds: q.resourceIds, qAst: q.qAst,
    optionsAst: q.optionsAst.length ? q.optionsAst : undefined,
    answerIndex: q.answerIndex,
    solutionAst: q.solutionAst, answerAst: q.answerAst,
    correctLabel: q.answerIndex != null ? String.fromCharCode(65 + q.answerIndex) : undefined
  } as any));
  const order = qs.map((_, i) => i);
  if (shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { name: e.name, qs, idx: 0, ans: {}, startTs: Date.now(), order };
}

export function MockView() {
  useStore();
  const [session, setSession] = useState<MockSession | null>(() => {
    const saved = store.state.mocksave;
    if (saved && Array.isArray(saved.qs) && saved.qs.length) return { ...saved, order: saved.order || saved.qs.map((_, i) => i) };
    return null;
  });
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState<string>(store.viewParams.subject || 'all');
  const [paperIdx, setPaperIdx] = useState(() => {
    const s = store.viewParams.subject || 'all';
    const first = store.bundles.eb.exams.findIndex(e => s === 'all' || (e.subject || 'calculus') === s);
    return first >= 0 ? first : 0;
  });
  const [count, setCount] = useState(20);
  const [mkTopic, setMkTopic] = useState('all');
  const [mkDiff, setMkDiff] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [review, setReview] = useState<MockReview | null>(() => {
    const ml = store.state.mocklast;
    return ml && ml.snapshot && Array.isArray(ml.snapshot.qs) && ml.snapshot.qs.length ? ml : null;
  });
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'right'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [, setTick] = useState(0);
  const visibleExamEntries = store.bundles.eb.exams.map((e, index) => ({ e, index })).filter(({ e }) => subject === 'all' || (e.subject || 'calculus') === subject);
  const visibleMockModules = Object.entries(store.bundles.core.modName).filter(([key]) => subject === 'all' || store.bundles.qb.questions.some(q => q.topic === key && (q.subject || 'calculus') === subject));

  const isAnswered = (a?: { sel?: number; text?: string; paperDone?: boolean } | null) =>
    !!a && (typeof a.sel === 'number' || (typeof a.text === 'string' && a.text.trim().length > 0) || a.paperDone === true);

  useEffect(() => {
    if (!session || !running || review) return;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [session, running, review]);

  // 把当前作答同步写入 C++ 内核、store.state 并调度 IndexedDB/localStorage 持久化
  async function persistMockNow(sess: MockSession) {
    await store.core.call('saveMock', { mock: sess }).catch(() => {});
    store.state.mocksave = sess;
    store.scheduleSave();
  }

  // 考试中进度自动保存（250ms 防抖）；交卷后 session=null 不再触发
  useEffect(() => {
    if (!session || review) return;
    const t = setTimeout(() => { persistMockNow(session); }, 250);
    return () => clearTimeout(t);
  }, [session, review]);

  function setPos(idx: number) {
    setSession(prev => {
      if (!prev) return prev;
      const n = prev.qs.length;
      return { ...prev, idx: Math.max(0, Math.min(n - 1, idx)) };
    });
  }

  // 闭卷选择：只记录用户选项，随时可改、不判对错、不自动跳题（函数式更新避免旧状态覆盖）
  function answerChoice(sel: number) {
    setSession(prev => {
      if (!prev || review) return prev;
      const order = prev.order || prev.qs.map((_, i) => i);
      const qi = order[prev.idx];
      return { ...prev, ans: { ...prev.ans, [qi]: { sel } } };
    });
  }

  function setAnswerText(val: string) {
    setSession(prev => {
      if (!prev || review) return prev;
      const order = prev.order || prev.qs.map((_, i) => i);
      const qi = order[prev.idx];
      const next = { ...prev.ans };
      if (val.trim()) next[qi] = { text: val };
      else delete next[qi];
      return { ...prev, ans: next };
    });
  }

  function togglePaperDone() {
    setSession(prev => {
      if (!prev || review) return prev;
      const order = prev.order || prev.qs.map((_, i) => i);
      const qi = order[prev.idx];
      const next = { ...prev.ans };
      if (next[qi]?.paperDone) delete next[qi];
      else next[qi] = { paperDone: true };
      return { ...prev, ans: next };
    });
  }

  async function submitMock() {
    if (!session || submitting) return;
    const total = session.qs.length;
    const answeredCount = Object.values(session.ans).filter(a => isAnswered(a)).length;
    if (answeredCount < total) {
      store.confirm('确认交卷？', `还有 ${total - answeredCount} 题未作答，未答题将按答错计分。交卷后会展示整张卷子的作答对照与解析。`, () => doFinish(session));
      return;
    }
    store.confirm('确认交卷？', '全部题目均已作答，确认交卷并查看整卷复盘吗？', () => doFinish(session));
  }

  async function doFinish(sess: MockSession) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const items = sess.qs.map(q => ({ id: q.id, answer: q.answerIndex ?? undefined, ans: q.ans, ansText: q.ansText }));
      const snapshot = {
        name: sess.name, qs: sess.qs, ans: sess.ans,
        order: sess.order || sess.qs.map((_, i) => i)
      };
      const data = await store.core.call<any>('finishMock', {
        items, answers: sess.ans, startTs: sess.startTs, nowMs: Date.now(), name: sess.name, snapshot
      });
      await store.refresh();
      const ml = store.state.mocklast;
      setReview(ml && ml.snapshot?.qs?.length ? ml : { ...data, paper: sess.name, snapshot });
      setSession(null);
      setRunning(false);
      setReviewFilter('all');
      window.scrollTo(0, 0);
    } catch (e: any) {
      store.toast('交卷评分失败：' + (e?.message || e), 'err');
    } finally {
      setSubmitting(false);
    }
  }

  async function discard() {
    await store.core.call('clearMockSave');
    setSession(null); setRunning(false); setReview(null);
    await store.refresh();
  }

  async function generateSmart() {
    const params: any = { subject, topic: mkTopic, diff: mkDiff, limit: 0 };
    const poolIds: string[] = (await store.core.call('filterQuestions', params)).ids;
    const allQ = store.bundles.qb.questions.filter(q => poolIds.includes(q.id));
    const choices = allQ.filter(q => q.type === 'choice');
    const others = allQ.filter(q => q.type !== 'choice');
    const shuffleArr = (a: QuestionItem[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const nc = Math.min(choices.length, Math.round(count * 0.4));
    const no = Math.min(others.length, count - nc);
    const picked = shuffleArr([...shuffleArr(choices).slice(0, nc), ...shuffleArr(others).slice(0, no)]);
    if (!picked.length) { store.toast('当前科目与筛选条件下没有可组卷题目', 'info'); return; }
    const qs: MockQuestion[] = picked.map(q => ({
      id: q.id, topic: q.topic, subject: q.subject, kp: q.kp, resourceIds: q.resourceIds, qAst: q.qAst,
      optionsAst: q.type === 'choice' ? q.optsAst : undefined,
      answerIndex: q.type === 'choice' ? (typeof q.ans === 'number' ? q.ans : null) : null,
      ans: q.ans, ansText: q.ansText, answerAst: q.ansAst, solutionAst: q.expAst
    } as any));
    const order = qs.map((_, i) => i);
    if (shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const fresh: MockSession = { name: `智能组卷（${qs.length}题）`, qs, idx: 0, ans: {}, startTs: Date.now(), order };
    setReview(null); setSession(fresh); setRunning(true); persistMockNow(fresh);
  }

  // 键盘快捷键：←/→ 切题，数字键 1~9 选/改选项
  useEffect(() => {
    if (!session || !running || review) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || store.modal) return;
      const order = session.order || session.qs.map((_, i) => i);
      const qi = order[session.idx];
      const cur = session.qs[qi];
      if (e.key === 'ArrowRight') { e.preventDefault(); setPos(session.idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setPos(session.idx - 1); }
      else if (cur.optionsAst && /^[1-9]$/.test(e.key)) {
        const j = Number(e.key) - 1;
        if (j < cur.optionsAst.length) answerChoice(j);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, running, review, store.modal]);

  async function selfGradeReview(index: number, ok: boolean) {
    try {
      await store.act('selfGradeMock', { index, ok });
      const ml = store.state.mocklast;
      if (ml) setReview({ ...ml });
      store.toast('自评已保存，整卷成绩与历史已同步更新');
    } catch { /* act 内已提示 */ }
  }

  async function addReviewWrongToBook() {
    if (!review) return;
    const qs = review.snapshot.qs;
    const perMap = new Map(review.perQuestion.map(r => [r.index, r]));
    const ids: string[] = [];
    qs.forEach((q, i) => {
      const r = perMap.get(i);
      if (q.id && r && !r.ok && !r.selfPending) ids.push(String(q.id));
    });
    if (!ids.length) { store.toast('本次没有可自动加入错题本的错题（未作答或非题库原题请自行标记）', 'info'); return; }
    const res = await store.act<any>('addMockWrong', { ids });
    if (res) store.toast(res.added > 0 ? `已将 ${res.added} 道新错题加入错题本（自动去重，不影响平时刷题记录）` : '这些错题已在错题本中，无需重复添加');
  }

  const historyBlock = (
    <div class="card" style="margin-top:16px">
      <div class="card-label">模考记录（保留最近 30 次 · C++ 计分与存储）</div>
      {store.state.mockhist.length ? (
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>日期</th><th>试卷</th><th>得分</th><th>答对</th><th>用时</th></tr></thead>
          <tbody>{[...store.state.mockhist].reverse().map((r, i) => (
            <tr key={i}><td>{r.date}</td><td>{r.paper}</td><td><b class={r.score >= 60 ? 'accent-text' : 'bad-text'}>{r.score}</b></td><td>{r.correct}/{r.total}</td><td>{fmtDuration(r.secs)}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p class="muted" style="font-size:13px">还没有模考记录，完成一套整卷后会显示在这里。</p>}
    </div>
  );

  // ===== 交卷后：整张卷子完整复盘（默认全展开，可筛选，刷新后仍可回看） =====
  if (review) {
    const qs = review.snapshot.qs;
    const ansMap = review.snapshot.ans || {};
    const perMap = new Map(review.perQuestion.map(r => [r.index, r]));
    const pendingSelfCount = review.perQuestion.filter(r => r.selfPending).length;
    const unAnsweredCount = review.perQuestion.filter(r => r.unanswered).length;
    const wrongCount = review.total - review.correct;
    const indices = qs.map((_, i) => i).filter(i => {
      const r = perMap.get(i);
      if (reviewFilter === 'all') return true;
      if (reviewFilter === 'right') return !!r?.ok;
      return !r?.ok;
    });
    return (
      <div data-view-id="mock" class="view-section mock-review-page">
        <div class="page-head">
          <div>
            <h1>整卷复盘 · {review.paper}</h1>
            <div class="sub">交卷成绩由 C++ 内核计算 · 共 {review.total} 题：答对 {review.correct}、答错 {wrongCount - pendingSelfCount}、未答 {unAnsweredCount}{pendingSelfCount ? `、待自评 ${pendingSelfCount}` : ''} · 用时 {fmtDuration(review.secs)}</div>
          </div>
          <div class="page-head-actions">
            <button class="btn" onClick={addReviewWrongToBook}>错题一键加入错题本</button>
            <button class="btn primary" onClick={() => { setReview(null); setRunning(false); }}>再来一套</button>
          </div>
        </div>

        <StatRow items={[
          { n: review.score, l: '得分（百分制）', tone: review.score >= 60 ? 'ok' : 'warn' },
          { n: `${review.correct}/${review.total}`, l: '答对题数' },
          { n: `${wrongCount}`, l: '错题/待自评', tone: wrongCount ? 'warn' : 'ok' },
          { n: fmtDuration(review.secs), l: '本次用时', tone: 'purple' }
        ]} />

        <div class="mock-review-bar card">
          <Seg options={[
            { value: 'all', label: `全部题目 (${qs.length})` },
            { value: 'wrong', label: `错题与未答 (${qs.length - review.correct})` },
            { value: 'right', label: `只看答对 (${review.correct})` }
          ]} value={reviewFilter} onChange={v => setReviewFilter(v as any)} />
          <span class="muted" style="font-size:12px">整卷已自动保存在本机，刷新或重启 App 后回来仍可查看</span>
        </div>

        {indices.length === 0 && <div class="card empty-box">当前筛选条件下没有题目。</div>}

        {indices.map(i => {
          const q = qs[i];
          const a = ansMap[i];
          const r = perMap.get(i);
          const isChoice = !!(q.optionsAst && q.optionsAst.length);
          const correctLabel = q.correctLabel || (q.answerIndex != null ? String.fromCharCode(65 + q.answerIndex) : '');
          const badgeCls = r?.selfPending ? 'review-badge pending' : r?.ok ? 'review-badge ok' : 'review-badge bad';
          const badgeText = r?.selfPending ? '待自评' : r?.ok ? '✓ 答对' : r?.unanswered ? '未作答' : '✗ 答错';
          const hasSol = (q.solutionAst && q.solutionAst.length > 0) || (q.answerAst && q.answerAst.length > 0);
          return (
            <div class={`card mock-review-item-card ${r?.selfPending ? 'is-pending' : r?.ok ? 'is-ok' : 'is-bad'}`} key={i} data-review-idx={i}>
              <div class="mock-review-head">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <b>第 {i + 1} 题</b>
                  <span class={badgeCls}>{badgeText}</span>
                  {q.topic && <span class="tag">{store.bundles.core.modName[q.topic] || q.topic}</span>}
                </div>
                {r?.selfPending && (
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button class="btn primary sm" onClick={() => selfGradeReview(i, true)}>✓ 我对照后答对了</button>
                    <button class="btn sm" onClick={() => selfGradeReview(i, false)}>✗ 我答错了</button>
                  </div>
                )}
              </div>
              <div class="q-text" style="margin-top:8px"><Rich nodes={q.qAst} /></div>

              {isChoice ? (
                <div class="q-opts review-opts">
                  {q.optionsAst!.map((o, j) => {
                    const isRight = j === q.answerIndex;
                    const isMine = a?.sel === j;
                    const cls = 'q-opt review-opt' + (isRight ? ' right' : isMine ? ' wrong' : '');
                    return (
                      <div key={j} class={cls}>
                        <b class="opt-letter">{String.fromCharCode(65 + j)}</b>
                        <span class="opt-body"><Rich nodes={o} /></span>
                        {isRight && <span class="opt-tag right-tag">正确答案{isMine ? ' · 你的选择' : ''}</span>}
                        {!isRight && isMine && <span class="opt-tag wrong-tag">你的选择</span>}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <div class="mock-compare-line">
                {isChoice ? (
                  <span>你的选择：<b class={r?.ok ? 'ok-text' : 'bad-text'}>{a?.sel != null ? String.fromCharCode(65 + a.sel) : '未作答'}</b>　·　正确答案：<b class="ok-text">{correctLabel || '见解析'}</b></span>
                ) : (
                  <div>
                    <div>你的作答：{a?.text?.trim() ? <b>{a.text}</b> : <span class="muted">{a?.paperDone ? '已在纸上作答（请对照下方答案自评）' : '未作答'}</span>}</div>
                    {(q.answerAst?.length || q.ansText) && (
                      <div style="margin-top:4px"><b>参考答案：</b>{q.answerAst?.length ? <Rich nodes={q.answerAst} /> : <span class="accent-text">{q.ansText}</span>}</div>
                    )}
                  </div>
                )}
              </div>

              {hasSol && (
                <div class="mock-sol">
                  <b>参考解析：</b>
                  {q.answerAst && q.answerAst.length > 0 && isChoice && <span><Rich nodes={q.answerAst} />　</span>}
                  <Rich nodes={q.solutionAst} />
                </div>
              )}
              {q.id && <div class="q-source-links">
                <button class="btn sm subtle" onClick={() => store.navigate('bank', { qid: q.id, subject: q.subject || 'calculus', from: 'mock' })}>题库同题</button>
                {q.topic && <button class="btn sm subtle" onClick={() => store.navigate('kb', { topic: q.topic })}>关联知识</button>}
                {(q.resourceIds || []).length > 0 && <button class="btn sm subtle" onClick={() => store.navigate('resources', { resource: q.resourceIds![0], subject: q.subject || 'calculus' })}>来源资料</button>}
              </div>}
            </div>
          );
        })}
        {historyBlock}
      </div>
    );
  }

  // ===== 闭卷考试中 =====
  if (session && running) {
    const order = session.order || session.qs.map((_, i) => i);
    const qi = order[session.idx];
    const q = session.qs[qi];
    const a = session.ans[qi];
    const answeredCount = Object.values(session.ans).filter(x => isAnswered(x)).length;
    const secs = Math.max(0, Math.floor((Date.now() - session.startTs) / 1000));
    const isChoice = !!(q.optionsAst && q.optionsAst.length);
    return (
      <div data-view-id="mock" class="view-section mock-run" data-exam-mode="closed">
        <div class="mock-topbar card">
          <div>
            <b>{session.name}</b>
            <div class="sub" data-mock-answered="true">进度 {session.idx + 1}/{session.qs.length} · 已答 <b class="accent-text">{answeredCount}</b> 题 · 未答 {session.qs.length - answeredCount} 题 · 进度已自动保存</div>
          </div>
          <div class="mock-clock">⏱ {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm" onClick={() => store.confirm('放弃本次模考？', '放弃后本次作答进度将被清除（不影响历史成绩）。', discard, true)}>放弃</button>
            <button class="btn primary sm" disabled={submitting} onClick={submitMock}>{submitting ? '正在交卷…' : '交卷评分'}</button>
          </div>
        </div>

        <div class="mock-closed-tip">闭卷考试模式：选项可随时修改，不会自动跳题、不提前显示对错；全部答完后交卷查看整卷复盘。</div>

        <div class="mock-body-layout">
          <div class="mock-q-area">
            <div class="q-card">
              <div class="q-top"><span class="q-id">第 {session.idx + 1} 题</span>{q.topic && <span class="tag">{store.bundles.core.modName[q.topic] || q.topic}</span>}</div>
              <div class="q-text"><Rich nodes={q.qAst} /></div>
              {isChoice ? (
                <div class="q-opts">
                  {q.optionsAst!.map((o, j) => (
                    <button key={j} type="button" data-mock-opt={j} class={`q-opt${a?.sel === j ? ' sel' : ''}`} onClick={() => answerChoice(j)}>
                      <b class="opt-letter">{String.fromCharCode(65 + j)}</b><span class="opt-body"><Rich nodes={o} /></span>
                    </button>
                  ))}
                </div>
              ) : (
                <div class="mock-subj-box">
                  <p class="muted" style="font-size:13px;margin-bottom:10px">非选择题请在纸上作答；填空题可直接输入最终答案自动判分，主观题点下方「已在纸上作答」，交卷后对照解析自评。</p>
                  <input class="input" placeholder="输入最终答案（选填，如数值或简单表达式）" value={a?.text || ''} onInput={e => setAnswerText((e.target as HTMLInputElement).value)} />
                  <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                    <button type="button" class={`btn ${a?.paperDone ? 'primary' : ''}`} onClick={togglePaperDone}>
                      {a?.paperDone ? '✓ 已标记「在纸上作答」（点击取消）' : '已在纸上作答，交卷后自评'}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div class="mock-nav-btns">
              <button class="btn" disabled={session.idx <= 0} onClick={() => setPos(session.idx - 1)}>← 上一题</button>
              <div style="display:flex;gap:8px">
                {session.idx < session.qs.length - 1
                  ? <button class="btn primary" onClick={() => setPos(session.idx + 1)}>下一题 →</button>
                  : <button class="btn primary" disabled={submitting} onClick={submitMock}>答完交卷 ✓</button>}
              </div>
            </div>
          </div>
          <aside class="card mock-sheet-nav">
            <div class="card-label">答题卡（已答 {answeredCount}/{session.qs.length}）</div>
            <div class="num-grid">
              {session.qs.map((_, i) => {
                const done = isAnswered(session.ans[i]);
                return <button key={i} type="button" data-sheet-cell={i} class={`num-cell ${done ? 'done' : ''} ${i === qi ? 'cur' : ''}`} onClick={() => { const pos = order.indexOf(i); if (pos >= 0) setPos(pos); }}>{i + 1}</button>;
              })}
            </div>
            <div class="mock-sheet-legend muted">
              <span><i class="dot-cell done" />已答</span>
              <span><i class="dot-cell" />未答</span>
              <span><i class="dot-cell cur" />当前</span>
            </div>
            <div class="muted" style="font-size:11px;margin-top:8px;line-height:1.7">快捷键：←/→ 切题，数字键 1~9 选选项（可反复改选）。</div>
          </aside>
        </div>
      </div>
    );
  }

  // ===== 模考大厅 =====
  return (
    <div data-view-id="mock" class="view-section">
      <div class="page-head"><div><h1>模拟考场</h1><div class="sub">闭卷考试 · 选项随时可改 · 交卷后查看整张卷子完整对照与解析</div></div></div>
      <SubjectTabs value={subject} onChange={v => {
        setSubject(v); setMkTopic('all');
        const first = store.bundles.eb.exams.findIndex(e => v === 'all' || (e.subject || 'calculus') === v);
        setPaperIdx(first >= 0 ? first : 0);
      }} />
      <div class="settings-col">
        {store.state.mocklast && store.state.mocklast.snapshot?.qs?.length ? (
          <div class="card resume-card" data-last-review="true">
            <h3>最近一次整卷复盘</h3>
            <p class="muted">{store.state.mocklast.paper} · 得分 <b class="accent-text">{store.state.mocklast.score}</b>（答对 {store.state.mocklast.correct}/{store.state.mocklast.total}）· 用时 {fmtDuration(store.state.mocklast.secs)}</p>
            <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
              <button class="btn primary" onClick={() => { setReviewFilter('all'); setReview(store.state.mocklast!); }}>查看上次整张卷子复盘</button>
            </div>
          </div>
        ) : null}
        {session && (
          <div class="card resume-card">
            <h3>继续上次未完成的模考</h3>
            <p class="muted">{session.name} · 已完成 {Object.values(session.ans).filter(x => isAnswered(x)).length}/{session.qs.length} 题</p>
            <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn primary" onClick={() => { setReview(null); setRunning(true); }}>继续作答</button><button class="btn" onClick={() => store.confirm('放弃未完成模考', '确定丢弃这份未交卷进度吗？', discard, true)}>放弃这份进度</button></div>
          </div>
        )}
        <div class="card">
          <h3>真题整卷模考</h3>
          <p class="muted" style="margin-bottom:12px">全站共 {store.bundles.eb.exams.length} 套，当前科目显示 {visibleExamEntries.length} 套。闭卷作答期间可自由改选选项、不显示答案，交卷后统一出分并展示整张卷子。</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <select class="select grow" value={paperIdx} onChange={e => setPaperIdx(Number((e.target as HTMLSelectElement).value))}>
              {visibleExamEntries.map(({ e, index }) => <option key={e.id || index} value={index}>{e.name}（{e.questions.length} 题）</option>)}
            </select>
            <label class="checkbox-label"><input type="checkbox" checked={shuffle} onChange={e => setShuffle((e.target as HTMLInputElement).checked)} /> 打乱顺序</label>
            <button class="btn primary" disabled={!visibleExamEntries.length} onClick={() => { if (!store.bundles.eb.exams[paperIdx]) return; const fresh = buildMockFromExam(paperIdx, shuffle); setReview(null); setSession(fresh); setRunning(true); persistMockNow(fresh); }}>⏱ 开始模考</button>
          </div>
        </div>

        <div class="card">
          <h3>智能组卷（C++ 筛选 + 题库 {store.bundles.qb.questions.length} 题）</h3>
          <p class="muted" style="margin:6px 0 12px">约 40% 选择题 + 60% 填空/解答题。闭卷作答、交卷评分后可整卷复盘、一键收录错题。</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <select class="select" value={count} onChange={e => setCount(Number((e.target as HTMLSelectElement).value))}>
              {[10, 15, 20, 30].map(n => <option key={n} value={n}>{n} 题</option>)}
            </select>
            <select class="select" value={mkTopic} onChange={e => setMkTopic((e.target as HTMLSelectElement).value)}>
              <option value="all">全部模块</option>
              {visibleMockModules.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select class="select" value={mkDiff} onChange={e => setMkDiff(Number((e.target as HTMLSelectElement).value))}>
              <option value={0}>全部难度</option><option value={1}>基础</option><option value={2}>中等</option><option value={3}>困难</option>
            </select>
            <button class="btn primary" onClick={generateSmart}>生成专属卷</button>
          </div>
        </div>
        {historyBlock}
      </div>
    </div>
  );
}

export function PapersView() {
  useStore();
  const media = store.bundles.media;
  const papers = media.papers;
  const [key, setKey] = useState(papers[0]?.key || '');
  const [mode, setMode] = useState<'img' | 'text'>('img');
  const [kw, setKw] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const p = papers.find(x => x.key === key) || papers[0];
  const kinds = Array.from(new Set(papers.map(x => x.kind || '试卷')));
  const filtered = papers.filter(x => (kindFilter === 'all' || x.kind === kindFilter) && (!kw.trim() || (x.name + x.text).toLowerCase().includes(kw.toLowerCase())));

  function viewPage(idx: number) {
    const pages = p?.pageCount ? Array.from({ length: p.pageCount }, (_, i) => `media/papers/${p.key}-${i + 1}.webp`) : [];
    // 兼容文件名扩展名来自 manifest：直接从 media.json 的 paperPages 拿精确路径
    const exact: string[] = (store.bundles.media as any).paperPages?.[p.key]?.map((x: any) => x.src) || pages;
    const items = exact.map((s, k) => ({ src: s, title: `${p.name} 第${k + 1}页` }));
    store.openModal({
      title: `${p.name} · 原卷阅读`,
      xl: true,
      bodyClass: 'iv-modal-body',
      render: () => <ImageViewer items={items} initialIndex={idx} defaultFit="width" />
    });
  }

  const exactImgs = p ? ((store.bundles.media as any).paperPages?.[p.key]?.map((x: any) => x.src) || p.images) : [];

  return (
    <div data-view-id="papers" class="view-section">
      <div class="page-head">
        <div><h1>真题原卷</h1><div class="sub">{papers.length} 份真题/模拟卷 · 原卷高清 WebP · 支持适应宽度/整页/100% 原图缩放与拖拽平移</div></div>
        <div class="page-head-actions">
          <Seg options={[{ value: 'img', label: '原卷图片' }, { value: 'text', label: '提取文本' }]} value={mode} onChange={v => setMode(v as any)} />
        </div>
      </div>
      <div class="papers-layout">
        <aside class="card papers-list">
          <div style="padding:10px 10px 6px"><input class="input" placeholder="搜索试卷…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} /></div>
          <div style="display:flex;gap:4px;padding:0 10px 8px;flex-wrap:wrap">
            <button class={`chip ${kindFilter === 'all' ? 'on' : ''}`} onClick={() => setKindFilter('all')}>全部</button>
            {kinds.map(k => <button key={k} class={`chip ${kindFilter === k ? 'on' : ''}`} onClick={() => setKindFilter(k)}>{k}</button>)}
          </div>
          {filtered.map(x => (
            <button key={x.key} class={`paper-item ${x.key === p?.key ? 'active' : ''}`} onClick={() => setKey(x.key)}>
              <b>{x.name}</b><small>{x.kind} · {x.pageCount} 页图</small>
            </button>
          ))}
        </aside>
        <div>
          {p ? (
            mode === 'img' ? (
              exactImgs.length ? (
                <div class="paper-pages-grid">
                  {exactImgs.map((src: string, i: number) => (
                    <figure key={i} class="card paper-page-card" onClick={() => viewPage(i)}>
                      <img src={mediaUrl(src)} alt={`${p.name} 第${i + 1}页`} loading="lazy" />
                      <figcaption>第 {i + 1} 页 · 点击放大</figcaption>
                    </figure>
                  ))}
                </div>
              ) : <div class="card empty-box">该卷暂无原卷图片，可切换「提取文本」查看题目文本</div>
            ) : (
              <div class="card">
                <div style="display:flex;justify-content:space-between;margin-bottom:10px"><b>{p.name}</b><button class="btn sm" onClick={async () => { await copyText(p.text); store.toast('已复制试卷文本'); }}>复制全文</button></div>
                <pre class="paper-text">{p.text || '暂无文本'}</pre>
              </div>
            )
          ) : <div class="card empty-box">未找到试卷</div>}
        </div>
      </div>
    </div>
  );
}
