import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import type { MockQuestion, MockSession, QuestionItem } from '../types';
import { MathTex, Progress, Rich, Seg, StatRow } from '../components/ui';
import { QuestionCard } from '../components/QuestionCard';
import { copyText, DIFF_NAMES, fmtDuration, mediaUrl, openExternal } from '../lib/utils';

const PAGE_SIZE = 24;

export function BankView() {
  useStore();
  const initialTopic = store.viewParams.topic || 'all';
  const [topic, setTopic] = useState<string>(initialTopic);
  const [diff, setDiff] = useState<number>(0);
  const [type, setType] = useState<string>('all');
  const [course, setCourse] = useState<string>('all');
  const [queryInput, setQueryInput] = useState<string>(store.viewParams.query || '');
  const [query, setQuery] = useState<string>(store.viewParams.query || '');
  const [wrongOnly, setWrongOnly] = useState(!!store.viewParams.wrongOnly);
  const [favOnly, setFavOnly] = useState(!!store.viewParams.favOnly);
  const [randomId, setRandomId] = useState<string | null>(store.viewParams.qid || null);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ total: number; ids: string[] }>({ total: 0, ids: [] });

  useEffect(() => {
    const t = setTimeout(() => { setQuery(queryInput); setPage(0); }, 180);
    return () => clearTimeout(t);
  }, [queryInput]);

  const filterKey = JSON.stringify({ topic, diff, type, course, query, wrongOnly, favOnly, randomId, page });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params: any = {
        topic, diff, type, course, query,
        wrongOnly, favOnly,
        offset: randomId ? 0 : page * PAGE_SIZE,
        limit: randomId ? 1 : PAGE_SIZE
      };
      if (randomId) params.ids = [randomId];
      const r = await store.core.call<{ total: number; ids: string[] }>('filterQuestions', params);
      if (!cancelled) setResult(r);
    })();
    return () => { cancelled = true; };
  }, [filterKey, store.state.revision]);

  const qMap = useMemo(() => new Map(store.bundles.qb.questions.map(q => [q.id, q])), []);
  const items = result.ids.map(id => qMap.get(id)).filter(Boolean) as QuestionItem[];
  const st = store.stats;
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  function pickRandom() {
    const all = store.bundles.qb.questions;
    const pool = result.total > 0 && !randomId ? result.ids : all.map(q => q.id);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setRandomId(pick); setPage(0);
  }

  return (
    <div data-view-id="bank" class="view-section">
      <div class="page-head">
        <div><h1>题库练习</h1><div class="sub">654 道题 · C++ 内核筛选与判分 · 做错自动进错题本</div></div>
        <div class="page-head-actions">
          <button class="btn primary sm" onClick={pickRandom}>🎲 随机练一题</button>
          {randomId && <button class="btn sm" onClick={() => setRandomId(null)}>返回列表</button>}
          <button class="btn sm" onClick={() => store.confirm('清空刷题进度', '将清空所有题目的作答记录、错题本和连对计数（保留收藏、笔记与考点勾选），确定吗？', async () => { await store.act('clearRecords', { confirm: true, clearWrong: true }); setRandomId(null); store.toast('刷题进度已清空'); }, true)}>清空进度</button>
        </div>
      </div>

      <StatRow items={[
        { n: st.totalQ, l: '题库总数' }, { n: st.done, l: '已练习', tone: 'ok' },
        { n: st.right, l: '答对', tone: 'purple' }, { n: `${st.rate}%`, l: '正确率', tone: 'accent' }
      ]} />

      <div class="toolbar-wrap">
        <input class="input search-input" placeholder="搜索题干、编号或知识点…" value={queryInput} onInput={e => { setQueryInput((e.target as HTMLInputElement).value); setRandomId(null); }} />
        <div class="seg wrap-seg">
          <button class={topic === 'all' ? 'active' : ''} onClick={() => { setTopic('all'); setPage(0); setRandomId(null); }}>全部</button>
          {Object.entries(store.bundles.core.modName).map(([k, v]) => <button key={k} class={topic === k ? 'active' : ''} onClick={() => { setTopic(k); setPage(0); setRandomId(null); }}>{v}</button>)}
        </div>
        <Seg options={[{ value: 0, label: '全部难度' }, { value: 1, label: '基础' }, { value: 2, label: '中等' }, { value: 3, label: '困难' }]} value={diff} onChange={v => { setDiff(Number(v)); setPage(0); }} />
        <Seg options={[{ value: 'all', label: '全部题型' }, { value: 'choice', label: '选择题' }, { value: 'fill', label: '填空题' }, { value: 'solve', label: '解答题' }]} value={type} onChange={v => { setType(String(v)); setPage(0); }} />
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button class={`btn sm ${course !== 'all' ? 'primary' : ''}`} onClick={() => { setCourse(course === 'all' ? 's1' : course === 's1' ? 's2' : 'all'); setPage(0); }}>{course === 'all' ? '全部数类' : course === 's1' ? '数一' : '数二'}</button>
          <button class={`chip ${wrongOnly ? 'on' : ''}`} onClick={() => { setWrongOnly(!wrongOnly); setPage(0); }}>只看错题（{store.state.wrong.length}）</button>
          <button class={`chip ${favOnly ? 'on' : ''}`} onClick={() => { setFavOnly(!favOnly); setPage(0); }}>只看收藏（{store.state.fav.length}）</button>
        </div>
      </div>

      <div class="list-count">显示 {result.total} 道匹配题目{randomId ? '（随机抽题模式）' : ` · 第 ${page + 1}/${totalPages} 页`}</div>

      <div class="question-list">
        {items.map(q => <QuestionCard key={q.id} q={q} mode="bank" />)}
        {!items.length && <div class="card empty-box">没有匹配的题目，试试放宽筛选条件</div>}
      </div>

      {!randomId && result.total > PAGE_SIZE && (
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
  const [showAll, setShowAll] = useState(false);
  const [openMap, setOpenMap] = useState<Record<number, boolean>>({});
  const [kw, setKw] = useState('');

  if (idx < 0 || !exams[idx]) {
    return (
      <div data-view-id="exam" class="view-section">
        <div class="page-head"><div><h1>期末真题</h1><div class="sub">14 套期末 / 考研真题精编 · LaTeX 公式经 KaTeX 严检 · 全部答案已修复字母映射</div></div></div>
        <div class="exam-grid">
          {exams.map((e, i) => (
            <button key={i} class="card exam-card" onClick={() => { setIdx(i); setOpenMap({}); }}>
              <div class="exam-kind">真题精编 #{i + 1}</div>
              <h3>{e.name}</h3>
              <p class="muted">{e.source || '内置真题库'}</p>
              <div class="exam-foot"><span class="tag accent-tag">{e.questions.length} 道题</span><span class="accent-text">开始练习 →</span></div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const paper = exams[idx];
  const qs = paper.questions.map((q, qi) => ({ q, qi })).filter(({ q }) => !kw.trim() || JSON.stringify(q.qAst).toLowerCase().includes(kw.toLowerCase()));
  return (
    <div data-view-id="exam" class="view-section">
      <div class="page-head">
        <div><h1>{paper.name}</h1><div class="sub">{paper.source} · 共 {paper.questions.length} 题 · 字母答案已正确映射为选项下标</div></div>
        <div class="page-head-actions">
          <button class="btn sm" onClick={() => setIdx(-1)}>← 返回套卷列表</button>
          <button class="btn sm" onClick={() => setShowAll(!showAll)}>{showAll ? '收起全部答案' : '显示全部答案'}</button>
          <button class="btn sm" onClick={() => { document.body.classList.add('printing-all'); setTimeout(() => window.print(), 100); }}>打印</button>
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
        <input class="input search-input" placeholder="本卷内搜索题干…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
        <select class="select" value={idx} onChange={e => { setIdx(Number((e.target as HTMLSelectElement).value)); setOpenMap({}); }}>
          {exams.map((ex, i) => <option key={i} value={i}>{ex.name}（{ex.questions.length}题）</option>)}
        </select>
      </div>
      {qs.map(({ q, qi }) => {
        const open = showAll || !!openMap[qi];
        return (
          <div key={qi} class="q-card">
            <div class="q-top"><span class="q-id">第 {qi + 1} 题</span><span class="tag">{store.bundles.core.modName[q.topic] || q.topic || '综合'}</span></div>
            <div class="q-text"><Rich nodes={q.qAst} /></div>
            {q.optionsAst.length > 0 && <div class="q-opts static-opts">{q.optionsAst.map((o, oi) => <div key={oi} class="q-opt"><b class="opt-letter">{String.fromCharCode(65 + oi)}</b><span class="opt-body"><Rich nodes={o} /></span></div>)}</div>}
            <div class="q-actions">
              <button class="btn sm" onClick={() => setOpenMap({ ...openMap, [qi]: !openMap[qi] })}>{open ? '收起解析' : '查看答案与解析'}</button>
              {q.answerIndex != null && <button class={`btn sm ${showAll || openMap[qi] ? 'success-soft' : ''}`} onClick={() => { setOpenMap({ ...openMap, [qi]: true }); }}>定位正确选项</button>}
            </div>
            <div class={`q-ans print-answer ${open ? 'show' : ''}`}>
              <div><b>参考答案：</b>{q.answerIndex != null ? <span class="accent-text" style="font-weight:700">{String.fromCharCode(65 + q.answerIndex)}</span> : <Rich nodes={q.answerAst} />}</div>
              {q.answerIndex != null && q.answerAst.length > 0 && <div class="muted" style="font-size:12px;margin-top:4px">原卷标注：<Rich nodes={q.answerAst} /></div>}
              <div style="margin-top:8px"><b>解析：</b><Rich nodes={q.solutionAst} /></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function buildMockFromExam(exIndex: number, shuffle: boolean): MockSession {
  const e = store.bundles.eb.exams[exIndex];
  const qs: MockQuestion[] = e.questions.map(q => ({
    id: q.id, topic: q.topic, qAst: q.qAst,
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
  const [paperIdx, setPaperIdx] = useState(0);
  const [count, setCount] = useState(20);
  const [mkTopic, setMkTopic] = useState('all');
  const [mkDiff, setMkDiff] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [result, setResult] = useState<{ session: MockSession; data: any } | null>(null);
  const [, setTick] = useState(0);
  const advanceTimer = useRef<any>(null);

  useEffect(() => {
    if (!session || result) return;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [session, result]);

  useEffect(() => {
    if (!session || result) return;
    const t = setTimeout(() => { store.core.call('saveMock', { mock: session }).catch(() => {}); }, 250);
    return () => clearTimeout(t);
  }, [session, result]);

  useEffect(() => () => clearTimeout(advanceTimer.current), []);

  function setPos(idx: number) {
    if (!session) return;
    const n = session.qs.length;
    const next = Math.max(0, Math.min(n - 1, idx));
    setSession({ ...session, idx: next });
    setRevealed(false);
  }

  async function answerChoice(sel: number) {
    if (!session) return;
    const order = session.order || session.qs.map((_, i) => i);
    const qi = order[session.idx];
    if (session.ans[qi]) return;
    const q = session.qs[qi];
    const g = await store.core.call<{ ok: boolean }>('judgeMockAnswer', { item: { answer: q.answerIndex }, answerGiven: { sel } });
    const nextAns = { ...session.ans, [qi]: { sel, ok: g.ok } };
    setSession({ ...session, ans: nextAns });
    store.core.call('saveMock', { mock: { ...session, ans: nextAns } }).catch(() => {});
    clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => { setPos(session.idx + 1); }, 650);
  }

  async function selfJudge(ok: boolean) {
    if (!session) return;
    const order = session.order || session.qs.map((_, i) => i);
    const qi = order[session.idx];
    const nextAns = { ...session.ans, [qi]: { ok } };
    setSession({ ...session, ans: nextAns });
    store.core.call('saveMock', { mock: { ...session, ans: nextAns } }).catch(() => {});
    clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => { setPos(session.idx + 1); }, 450);
  }

  async function submitMock(auto = false) {
    if (!session) return;
    const answered = Object.keys(session.ans).length;
    if (!auto && answered < session.qs.length) {
      store.confirm('确认交卷？', `还有 ${session.qs.length - answered} 题未作答，确定现在交卷评分吗？`, () => doFinish(session), false);
      return;
    }
    await doFinish(session);
  }

  async function doFinish(sess: MockSession) {
    clearTimeout(advanceTimer.current);
    const items = sess.qs.map(q => ({ answer: q.answerIndex ?? undefined, ans: q.ans, ansText: q.ansText }));
    const data = await store.core.call('finishMock', { items, answers: sess.ans, startTs: sess.startTs, nowMs: Date.now(), name: sess.name });
    await store.refresh();
    setResult({ session: sess, data });
    setSession(null); setRunning(false);
    window.scrollTo(0, 0);
  }

  async function discard() {
    clearTimeout(advanceTimer.current);
    await store.core.call('clearMockSave');
    setSession(null); setRunning(false); setResult(null);
    await store.refresh();
  }

  async function generateSmart() {
    const params: any = { topic: mkTopic, diff: mkDiff, limit: 0 };
    const poolIds: string[] = (await store.core.call('filterQuestions', params)).ids;
    const allQ = store.bundles.qb.questions.filter(q => poolIds.includes(q.id));
    const choices = allQ.filter(q => q.type === 'choice');
    const others = allQ.filter(q => q.type !== 'choice');
    const shuffleArr = (a: QuestionItem[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const nc = Math.min(choices.length, Math.round(count * 0.4));
    const no = Math.min(others.length, count - nc);
    const picked = shuffleArr([...shuffleArr(choices).slice(0, nc), ...shuffleArr(others).slice(0, no)]);
    const qs: MockQuestion[] = picked.map(q => ({
      id: q.id, topic: q.topic, qAst: q.qAst,
      optionsAst: q.type === 'choice' ? q.optsAst : undefined,
      answerIndex: q.type === 'choice' ? (typeof q.ans === 'number' ? q.ans : null) : null,
      ans: q.ans, ansText: q.ansText, answerAst: q.ansAst, solutionAst: q.expAst
    } as any));
    const order = qs.map((_, i) => i);
    if (shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    setResult(null); setSession({ name: `智能组卷（${count}题）`, qs, idx: 0, ans: {}, startTs: Date.now(), order }); setRunning(true);
    setRevealed(false);
  }

  useEffect(() => {
    if (!session || result) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || store.modal) return;
      const order = session.order || session.qs.map((_, i) => i);
      const qi = order[session.idx];
      const cur = session.qs[qi];
      const a = session.ans[qi];
      if (e.key === 'ArrowRight') { e.preventDefault(); setPos(session.idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setPos(session.idx - 1); }
      else if (cur.optionsAst && /^[1-9]$/.test(e.key) && !a) {
        const j = Number(e.key) - 1;
        if (j < cur.optionsAst.length) answerChoice(j);
      } else if (!cur.optionsAst) {
        if ((e.key === 'Enter' || e.key === ' ') && !revealed && !a) { e.preventDefault(); setRevealed(true); }
        else if (!a && ['y', 'Y', '1'].includes(e.key) && revealed) { e.preventDefault(); selfJudge(true); }
        else if (!a && ['n', 'N', '2'].includes(e.key) && revealed) { e.preventDefault(); selfJudge(false); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, revealed, result]);

  // 模考历史组件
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

  if (result) {
    const r = result.data, sess = result.session;
    const wrongIdx = r.perQuestion.map((x: any, i: number) => ({ ...x, i })).filter((x: any) => !x.ok).map((x: any) => x.i);
    return (
      <div data-view-id="mock" class="view-section">
        <div class="page-head"><div><h1>模考成绩单 · {r.paper}</h1><div class="sub">成绩已由 C++ 内核计算并写入模考历史</div></div>
          <div class="page-head-actions"><button class="btn primary" onClick={() => setResult(null)}>再来一套</button><button class="btn" onClick={() => store.navigate('bank')}>去题库补练</button></div>
        </div>
        <StatRow items={[
          { n: r.score, l: '得分（百分制）', tone: r.score >= 60 ? 'ok' : 'warn' },
          { n: `${r.correct}/${r.total}`, l: '答对题数' },
          { n: fmtDuration(r.secs), l: '用时', tone: 'purple' }
        ]} />
        <div class="card" style="margin-top:16px">
          <div class="card-label">错题与未答分析（{wrongIdx.length} 题）</div>
          {!wrongIdx.length && <div class="ok-text" style="padding:14px 0;font-weight:600">🎉 全部答对，太出色了！</div>}
          {wrongIdx.map((i: number) => {
            const q = sess.qs[i];
            const a = sess.ans[i];
            return (
              <div class="mock-review-item" key={i}>
                <b>第 {i + 1} 题</b> <Rich nodes={q.qAst} />
                {q.optionsAst && <div class="muted" style="font-size:13px;margin-top:4px">你的选择：{a?.sel != null ? String.fromCharCode(65 + a.sel) : '未答'} · 正确答案：{q.correctLabel || (q.answerIndex != null ? String.fromCharCode(65 + q.answerIndex) : '见解析')}</div>}
                <div class="mock-sol"><b>参考解析：</b>{q.answerAst && q.answerAst.length > 0 && <span><Rich nodes={q.answerAst} />　</span>}<Rich nodes={q.solutionAst} /></div>
              </div>
            );
          })}
        </div>
        {historyBlock}
      </div>
    );
  }

  if (session && running && !result) {
    const order = session.order || session.qs.map((_, i) => i);
    const qi = order[session.idx];
    const q = session.qs[qi];
    const a = session.ans[qi];
    const secs = Math.max(0, Math.floor((Date.now() - session.startTs) / 1000));
    return (
      <div data-view-id="mock" class="view-section mock-run">
        <div class="mock-topbar card">
          <div><b>{session.name}</b><div class="sub">进度 {session.idx + 1}/{session.qs.length} · 已答 {Object.keys(session.ans).length} 题 · 进度已自动保存</div></div>
          <div class="mock-clock">⏱ {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</div>
          <div style="display:flex;gap:8px">
            <button class="btn sm" onClick={() => store.confirm('放弃本次模考？', '放弃后本次作答进度将被清除（不影响历史成绩）。', discard, true)}>放弃</button>
            <button class="btn primary sm" onClick={() => submitMock(false)}>交卷评分</button>
          </div>
        </div>

        <div class="mock-body-layout">
          <div class="mock-q-area">
            <div class="q-card">
              <div class="q-top"><span class="q-id">第 {session.idx + 1} 题</span>{q.topic && <span class="tag">{store.bundles.core.modName[q.topic] || q.topic}</span>}</div>
              <div class="q-text"><Rich nodes={q.qAst} /></div>
              {q.optionsAst ? (
                <div class="q-opts">
                  {q.optionsAst.map((o, j) => {
                    let cls = 'q-opt';
                    if (a) {
                      if (j === q.answerIndex) cls += ' right';
                      else if (j === a.sel && !a.ok) cls += ' wrong';
                      else if (j === a.sel) cls += ' sel';
                    }
                    return <button key={j} class={cls} onClick={() => answerChoice(j)}><b class="opt-letter">{String.fromCharCode(65 + j)}</b><span class="opt-body"><Rich nodes={o} /></span></button>;
                  })}
                </div>
              ) : (
                <div class="mock-subj-box">
                  <p class="muted" style="font-size:13px;margin-bottom:10px">请在纸上作答，完成后点「对照答案」并自评，系统会自动跳到下一题。</p>
                  {!revealed && !a && <button class="btn primary sm" onClick={() => setRevealed(true)}>对照答案（Enter）</button>}
                  {(revealed || a) && !a && (
                    <div class="mock-self-row">
                      <button class="btn primary" onClick={() => selfJudge(true)}>✓ 答对了（Y）</button>
                      <button class="btn" onClick={() => selfJudge(false)}>✗ 答错了（N）</button>
                    </div>
                  )}
                </div>
              )}
              {(revealed || a) && (
                <div class="q-ans show">
                  <b>参考答案：</b>{q.answerAst && q.answerAst.length > 0 ? <Rich nodes={q.answerAst} /> : <span class="accent-text">{q.correctLabel || (q.answerIndex != null ? String.fromCharCode(65 + q.answerIndex) : '见解析')}</span>}
                  <div style="margin-top:6px"><Rich nodes={q.solutionAst} /></div>
                </div>
              )}
            </div>
            <div class="mock-nav-btns">
              <button class="btn" disabled={session.idx <= 0} onClick={() => setPos(session.idx - 1)}>← 上一题</button>
              <button class="btn primary" disabled={session.idx >= session.qs.length - 1} onClick={() => setPos(session.idx + 1)}>下一题 →</button>
            </div>
          </div>
          <aside class="card mock-sheet-nav">
            <div class="card-label">答题卡</div>
            <div class="num-grid">
              {session.qs.map((_, i) => {
                const na = session.ans[i];
                return <button key={i} class={`num-cell ${i === qi ? 'cur' : ''} ${na ? (na.ok ? 'right' : 'wrong') : ''}`} onClick={() => { const pos = order.indexOf(i); if (pos >= 0) setPos(pos); }}>{i + 1}</button>;
              })}
            </div>
            <div class="muted" style="font-size:11px;margin-top:10px;line-height:1.7">快捷键：←/→ 切题，数字键选选项，Y/N 自评主观题。</div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div data-view-id="mock" class="view-section">
      <div class="page-head"><div><h1>模拟考场</h1><div class="sub">真题整卷 / 智能组卷 · 主观题自评后自动进入下一题 · 进度自动保存刷新不丢</div></div></div>
      <div class="settings-col">
        {session && !result && (
          <div class="card resume-card">
            <h3>继续上次未完成的模考</h3>
            <p class="muted">{session.name} · 已完成 {Object.keys(session.ans).length}/{session.qs.length} 题</p>
            <div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" onClick={() => { setRevealed(false); setRunning(true); }}>继续作答</button><button class="btn" onClick={() => store.confirm('放弃未完成模考', '确定丢弃这份未交卷进度吗？', discard, true)}>放弃这份进度</button></div>
          </div>
        )}
        <div class="card">
          <h3>📄 真题整卷模考</h3>
          <p class="muted" style="margin-bottom:12px">共 {store.bundles.eb.exams.length} 套试卷可选。选择题点选即判，主观题对照答案自评。</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <select class="select grow" value={paperIdx} onChange={e => setPaperIdx(Number((e.target as HTMLSelectElement).value))}>
              {store.bundles.eb.exams.map((e, i) => <option key={i} value={i}>{e.name}（{e.questions.length} 题）</option>)}
            </select>
            <label class="checkbox-label"><input type="checkbox" checked={shuffle} onChange={e => setShuffle((e.target as HTMLInputElement).checked)} /> 打乱顺序</label>
            <button class="btn primary" onClick={() => { setResult(null); setSession(buildMockFromExam(paperIdx, shuffle)); setRevealed(false); setRunning(true); }}>⏱ 开始模考</button>
          </div>
        </div>

        <div class="card">
          <h3>🎲 智能组卷（C++ 筛选 + 题库 654 题）</h3>
          <p class="muted" style="margin:6px 0 12px">约 40% 选择题 + 60% 填空/解答题，作答流程与真题模考一致，成绩计入模考记录。</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <select class="select" value={count} onChange={e => setCount(Number((e.target as HTMLSelectElement).value))}>
              {[10, 15, 20, 30].map(n => <option key={n} value={n}>{n} 题</option>)}
            </select>
            <select class="select" value={mkTopic} onChange={e => setMkTopic((e.target as HTMLSelectElement).value)}>
              <option value="all">全部模块</option>
              {Object.entries(store.bundles.core.modName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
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
    const exact = (store.bundles.media as any).paperPages?.[p.key]?.map((x: any) => x.src) || pages;
    const renderLightbox = (i: number) => (
      <div class="lightbox-body">
        <img src={mediaUrl(exact[i])} alt={`${p.name} 第${i + 1}页`} />
        <div class="lightbox-bar">
          <button class="btn" disabled={i <= 0} onClick={() => renderInModal(i - 1)}>上一页</button>
          <span>第 {i + 1} / {exact.length} 页</span>
          <button class="btn" disabled={i >= exact.length - 1} onClick={() => renderInModal(i + 1)}>下一页</button>
        </div>
      </div>
    );
    const renderInModal = (i: number) => {
      store.openModal({ title: `${p.name} · 原图`, wide: true, render: () => renderLightbox(i) });
    };
    renderInModal(idx);
  }

  const exactImgs = p ? ((store.bundles.media as any).paperPages?.[p.key]?.map((x: any) => x.src) || p.images) : [];

  return (
    <div data-view-id="papers" class="view-section">
      <div class="page-head">
        <div><h1>真题原卷</h1><div class="sub">14 份真题/模拟卷 · 原卷 WebP 已从 base64 还原为独立文件 · 支持放大翻阅与文本检索</div></div>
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
