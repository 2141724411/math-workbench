import { useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { MathTex } from '../components/ui';
import { SymbolHelp } from '../components/SymbolHelp';
import type { Derivation, DerivationStep } from '../types';

const STATUS_TEXT: Record<string, string> = { ok: '已核对', unverified: '未逐个核对', invalid: '已失效' };

export function VideoView() {
  useStore();
  const videos = (store.bundles as any).videos?.items || [];
  const subjects = store.bundles.core.subjects;
  const [subject, setSubject] = useState('all');
  const [kw, setKw] = useState('');
  const kps = (store.bundles as any).kp?.items || [];
  const kpName = (id: string) => kps.find((k: any) => k.id === id)?.name || id;
  const kpSubject = (id: string) => kps.find((k: any) => k.id === id)?.subject || '';
  const list = videos.filter((v: any) => {
    if (subject !== 'all' && kpSubject(v.kpId) !== subject) return false;
    if (kw.trim() && !(v.title + ' ' + kpName(v.kpId)).toLowerCase().includes(kw.trim().toLowerCase())) return false;
    return true;
  });
  const byKp: Record<string, any[]> = {};
  for (const v of list) (byKp[v.kpId] = byKp[v.kpId] || []).push(v);
  return (
    <div data-view-id="videos" class="view-section">
      <div class="page-head">
        <div><h1>视频讲解</h1><div class="sub">{videos.length} 条讲解入口 · 新窗口打开 · 链接统一配置在 videos.json，可随时增删或标记失效</div></div>
      </div>
      <div class="seg">
        <button class={subject === 'all' ? 'active' : ''} onClick={() => setSubject('all')}>全部科目</button>
        {subjects.map(s => <button key={s.id} class={subject === s.id ? 'active' : ''} onClick={() => setSubject(s.id)}>{s.name}</button>)}
      </div>
      <input class="input search-input full" style="margin:12px 0" placeholder="搜索视频标题或知识点…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
      {!videos.length && <div class="card empty-box">暂无视频配置</div>}
      {Object.entries(byKp).map(([kp, list2]) => (
        <div key={kp} class="card" style="margin-bottom:12px">
          <div class="card-label">{kpName(kp)}</div>
          {list2.map((v: any) => (
            <div key={v.id} class="video-row" data-video-id={v.id}>
              <a class={`btn sm ${v.status === 'invalid' ? 'is-invalid' : 'primary'}`} href={v.status === 'invalid' ? undefined : v.url} target="_blank" rel="noopener noreferrer">{v.status === 'invalid' ? '已验证失效' : '↗ ' + v.title}</a>
              <span class="tag">{v.kind === 'search' ? 'B站搜索' : '视频'}</span>
              <span class={`tag ${v.status === 'ok' ? 's1' : v.status === 'invalid' ? 's2' : ''}`}>{STATUS_TEXT[v.status] || v.status}</span>
              {v.note && <span class="muted" style="font-size:12px">{v.note}</span>}
            </div>
          ))}
        </div>
      ))}
      {videos.length > 0 && list.length === 0 && <div class="card empty-box">没有匹配的视频</div>}
    </div>
  );
}

/** 交互式推导：逐步展开、上一步/下一步高亮、可回退、可重置 */
export function DerivationStepper({ derivation }: { derivation: Derivation }) {
  const [step, setStep] = useState(0);
  const total = derivation.steps.length;
  const cur = derivation.steps[step];
  return (
    <div class="deriv" data-derivation={derivation.id}>
      <div class="deriv-head">
        <b>交互推导 · {derivation.title}</b>
        <span class="deriv-progress">{step + 1} / {total}</span>
      </div>
      <div class="deriv-steps">
        {derivation.steps.map((s: DerivationStep, i: number) => {
          const state = i < step ? 'done' : i === step ? 'current' : 'todo';
          return (
            <button key={i} type="button" class={`deriv-step ${state}`} data-step={i} onClick={() => setStep(i)}>
              <span class="deriv-idx">{i + 1}</span>
              <span class="deriv-t">{s.title}</span>
              {state === 'current' && <span class="deriv-arrow" aria-hidden="true">●</span>}
            </button>
          );
        })}
      </div>
      {cur && (
        <div class="deriv-body" data-current-step={step}>
          <div class="deriv-title">{cur.title}</div>
          {cur.formula && <div class="deriv-formula"><MathTex tex={cur.formula} display /></div>}
          {cur.explain && <div class="deriv-explain">{cur.explain}</div>}
          {cur.symbols && <SymbolHelp symbols={cur.symbols} />}
        </div>
      )}
      <div class="deriv-actions">
        <button type="button" class="btn sm" disabled={step <= 0} onClick={() => setStep(s => Math.max(0, s - 1))}>← 上一步</button>
        <button type="button" class="btn primary sm" disabled={step >= total - 1} onClick={() => setStep(s => Math.min(total - 1, s + 1))}>下一步 →</button>
        <button type="button" class="btn sm subtle" onClick={() => setStep(0)}>重置</button>
      </div>
    </div>
  );
}

/* ================= V5 分析 / 薄弱点 / 推荐 / 复习 / 收藏 ================= */
import { useEffect, useMemo } from 'preact/hooks';
import { getAllAttempts, getAllDaily, type AttemptEvent } from '../lib/progressStore';
import { computeKpStats, recommendQuestions, dailySeries, type KpStat, type QuestionLike } from '../lib/recommend';
import { StatRow } from '../components/ui';
import { SubjectTabs } from '../components/SubjectTabs';

function useProgressData() {
  const [attempts, setAttempts] = useState<AttemptEvent[]>([]);
  const [daily, setDaily] = useState<{ day: string; seconds: number; attempts: number; correct: number; hints: number }[]>([]);
  useEffect(() => {
    let alive = true;
    Promise.all([getAllAttempts(), getAllDaily()]).then(([a, d]) => { if (alive) { setAttempts(a); setDaily(d); } });
    return () => { alive = false; };
  }, [store.state.revision]);
  return { attempts, daily };
}

function useKpStats(attempts: AttemptEvent[]) {
  useStore();
  const kps = (store.bundles as any).kp?.items || [];
  const qs: QuestionLike[] = store.bundles.qb.questions as any;
  return useMemo(() => {
    const qById = new Map(qs.map(q => [q.id, q]));
    return computeKpStats(attempts as any, kps, store.state.wrong, qById);
  }, [attempts, store.state.wrong, kps, qs]);
}

/** 自绘 SVG 柱状图/折线：不引第三方图表库 */
function MiniBars({ data, labelOf, valueOf, tone = 'primary' }: { data: any[]; labelOf: (d: any) => string; valueOf: (d: any) => number; tone?: string }) {
  const max = Math.max(1, ...data.map(valueOf));
  return (
    <div class="chart-bars" role="img" aria-label="柱状图">
      {data.map((d, i) => {
        const v = valueOf(d);
        return (
          <div key={i} class={`chart-bar-col ${tone}`} title={`${labelOf(d)}: ${v}`}>
            <div class="chart-bar-value">{v > 0 ? v : ''}</div>
            <div class="chart-bar-track"><div class="chart-bar-fill" style={{ height: `${Math.round((v / max) * 100)}%` }} /></div>
            <div class="chart-bar-label">{labelOf(d)}</div>
          </div>
        );
      })}
    </div>
  );
}

function AccuracyLine({ data }: { data: { day: string; attempts: number; correct: number; accurate: boolean }[] }) {
  const W = 340, H = 110, pad = 8;
  const pts = data.map((d, i) => ({ x: pad + (i * (W - 2 * pad)) / Math.max(1, data.length - 1), y: pad + (1 - (d.accurate ? d.correct / Math.max(1, d.attempts) : 0)) * (H - 2 * pad), a: d.accurate ? d.correct / Math.max(1, d.attempts) : 0 }));
  const path = pts.filter((_, i) => data[i].accurate).map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return (
    <div class="chart-line" role="img" aria-label="正确率变化">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="110" preserveAspectRatio="none">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="var(--border)" stroke-width="1" />
        <line x1={pad} y1={pad} x2={W - pad} y2={pad} stroke="var(--border)" stroke-width="1" stroke-dasharray="3 3" />
        {path && <path d={path} fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />}
        {pts.filter((_, i) => data[i].accurate).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3.2" fill="var(--accent)" />)}
      </svg>
      <div class="chart-axis"><span>{data[0]?.day?.slice(5)}</span><span>{data[data.length - 1]?.day?.slice(5)}</span></div>
    </div>
  );
}

function MasteryHeat({ stats, onGo }: { stats: KpStat[]; onGo: (kpId: string) => void }) {
  const list = stats.filter(s => s.attempts > 0 || s.activeWrong > 0).slice(0, 24);
  if (!list.length) return <div class="chart-empty">还没有练习数据，先去做 5 道题吧。<button class="btn sm primary" onClick={() => store.navigate('bank', { from: 'analysis' })}>去练 5 题</button></div>;
  return (
    <div class="heat-list" role="list" aria-label="知识点掌握度">
      {list.map(s => {
        const acc = Math.round(s.accuracy * 100);
        return (
          <button key={s.kpId} type="button" class={`heat-item ${acc >= 80 ? 'ok' : acc >= 50 ? 'mid' : 'low'}`} onClick={() => onGo(s.kpId)} title={`${s.kpName}：${s.attempts} 次练对 ${s.correct} 次（${acc}%）`}>
            <span class="heat-name">{s.kpName}</span>
            <span class="heat-bar"><i style={{ width: `${acc}%` }} /></span>
            <span class="heat-val">{acc}%</span>
          </button>
        );
      })}
    </div>
  );
}

export function AnalysisView() {
  useStore();
  const { attempts, daily } = useProgressData();
  const stats = useKpStats(attempts);
  const series = useMemo(() => dailySeries(daily, 7), [daily]);
  const weak = stats.filter(s => s.need > 0.15).slice(0, 3);
  const todaySeconds = daily.find(d => d.day === series[series.length - 1]?.day)?.seconds || 0;
  const [tab, setTab] = useState('overview');
  const goKp = (kpId: string) => {
    const kp = (store.bundles as any).kp?.items?.find((k: any) => k.id === kpId);
    store.navigate('bank', { query: kp?.name || '', from: 'analysis', fromKpName: kp?.name || '' });
  };
  return (
    <div data-view-id="analysis" class="view-section">
      <div class="page-head"><div><h1>学习分析</h1><div class="sub">学习时长 · 练习量 · 正确率 · 掌握度 · 错题分布（本地记录，刷新不丢）</div></div></div>
      <StatRow items={[
        { n: attempts.length, l: '累计练习记录' },
        { n: `${Math.min(100, Math.round((attempts.filter(a => a.isCorrect).length / Math.max(1, attempts.length)) * 100))}%`, l: '总正确率', tone: 'purple' },
        { n: Math.round(todaySeconds / 60), l: '今日学习（分钟）', tone: 'accent' },
        { n: store.state.wrong.length, l: '待订正错题', tone: 'warn' }
      ]} />
      {attempts.length === 0 && (
        <div class="card empty-box">还没有练习记录。完成任意一道题后，这里的趋势图、掌握度和推荐就会根据你的真实数据生成。<button class="btn sm primary" onClick={() => store.navigate('bank', { from: 'analysis' })}>去练 5 题</button></div>
      )}
      {attempts.length > 0 && (
        <>
          <div class="card chart-card">
            <div class="card-label">近 7 天练习量（题）</div>
            <MiniBars data={series} labelOf={d => d.day.slice(5)} valueOf={d => d.attempts} />
          </div>
          <div class="card chart-card">
            <div class="card-label">正确率变化（有练习的日子才有折点）</div>
            <AccuracyLine data={series} />
          </div>
          <div class="card chart-card">
            <div class="card-label">知识点掌握度（点一条去定向练题）</div>
            <MasteryHeat stats={stats} onGo={goKp} />
          </div>
          <div class="card chart-card">
            <div class="card-label">最该补的 3 个知识点</div>
            {weak.length === 0 ? <div class="muted" style="font-size:13px">当前掌握得不错，可以去做综合卷了。</div> : weak.map((w, i) => (
              <div key={w.kpId} class="weak-row">
                <div><b>{i + 1}. {w.kpName}</b><div class="muted" style="font-size:12.5px">{w.reasons.join('；')}</div></div>
                <button class="btn sm" onClick={() => goKp(w.kpId)}>去练 →</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function WeakView() {
  useStore();
  const { attempts } = useProgressData();
  const stats = useKpStats(attempts);
  const [subject, setSubject] = useState('all');
  const list = stats.filter(s => (subject === 'all' || s.subject === subject) && (s.attempts > 0 || s.activeWrong > 0));
  const untested = stats.filter(s => s.attempts === 0 && s.activeWrong === 0);
  return (
    <div data-view-id="weak" class="view-section">
      <div class="page-head"><div><h1>薄弱知识点</h1><div class="sub">按「正确率 + 错题数 + 多久没练 + 提示依赖」排序，每条都有原因</div></div></div>
      <SubjectTabs value={subject} onChange={setSubject} />
      {list.length === 0 && <div class="card empty-box">还没有练习数据，练几道题后这里会给出排序。</div>}
      {list.map((s, i) => (
        <div key={s.kpId} class="card weak-row" style="margin-bottom:10px">
          <div>
            <b>{i + 1}. {s.kpName}</b>
            <div class="muted" style="font-size:12.5px">{s.reasons.join('；')}</div>
            <div class="muted" style="font-size:12px">需求分 {s.need.toFixed(2)} · 提示依赖 {s.hintTrend.toFixed(1)} 级</div>
          </div>
          <button class="btn sm primary" onClick={() => store.navigate('bank', { query: s.kpName, from: 'weak' })}>去练 →</button>
        </div>
      ))}
      {untested.length > 0 && <div class="list-count" style="margin-top:14px">还有 {untested.length} 个知识点没练过（未参与排序）</div>}
    </div>
  );
}

export function RecommendView() {
  useStore();
  const { attempts } = useProgressData();
  const stats = useKpStats(attempts);
  const qs: QuestionLike[] = store.bundles.qb.questions as any;
  const [refreshKey, setRefreshKey] = useState(0);
  const recs = useMemo(() => {
    const attempted = new Set(attempts.map(a => a.questionId));
    const wrong = new Set(store.state.wrong);
    const list = recommendQuestions(stats, qs, attempted, wrong, 5);
    // 若都没有，给未练过的基础题兜底，并给出可解释理由
    if (list.length === 0) {
      const pool = qs.filter(q => !attempted.has(q.id)).sort((a, b) => a.diff - b.diff).slice(0, 5);
      return pool.map(q => ({ question: q, kpId: (q.kpIds || [])[0] || '', kpName: q.kp, score: 0.1, reasonCode: 'NEW_KP', reasonText: '这个知识点你还没练过，先做一道基础题', evidence: {} }));
    }
    return list;
  }, [attempts, store.state.wrong, stats]);
  return (
    <div data-view-id="recommend" class="view-section">
      <div class="page-head"><div><h1>推荐练习</h1><div class="sub">基于你的正确率和薄弱点，每题都写明为什么推荐</div></div><button class="btn sm" onClick={() => setRefreshKey(k => k + 1)}>换一批</button></div>
      {recs.length === 0 && <div class="card empty-box">暂无推荐，先去题库练几题。</div>}
      {recs.map((r, i) => (
        <div key={r.question.id} class="card" style="margin-bottom:10px">
          <div class="rec-reason"><span class="tag accent-tag">{r.reasonCode}</span> {r.reasonText}</div>
          <div style="margin-top:8px"><b>#{r.question.id}</b> · {r.kpName} · 难度 {r.question.diff}</div>
          <p class="muted" style="font-size:13px;margin:6px 0">{plainText(r.question.qAst).slice(0, 60)}</p>
          <button class="btn sm primary" onClick={() => store.navigate('bank', { qid: r.question.id, from: 'recommend' })}>去做这道题 →</button>
        </div>
      ))}
    </div>
  );
}

function plainText(nodes: any[]): string {
  return (nodes || []).map(n => n.t === 'text' ? n.v : n.t === 'math' ? n.tex : ' ').join('');
}

export function ReviewView() {
  useStore();
  const { daily } = useProgressData();
  const series = useMemo(() => dailySeries(daily, 7), [daily]);
  return (
    <div data-view-id="review" class="view-section">
      <div class="page-head"><div><h1>复习计划</h1><div class="sub">错题间隔复习：1 / 3 / 7 / 15 / 30 天；今日到期优先</div></div></div>
      <div class="card">
        <div class="card-label">今日待复习</div>
        {store.state.wrong.length === 0 ? <div class="muted" style="font-size:13px">当前没有到期错题，保持得不错！</div> : (
          <div class="video-row">
            <b>{store.state.wrong.length} 道错题待重做</b>
            <button class="btn sm primary" onClick={() => store.navigate('collection', { train: 1 })}>开始错题重练 →</button>
            <button class="btn sm" onClick={() => store.navigate('collection')}>查看错题本</button>
          </div>
        )}
      </div>
      <div class="card chart-card" style="margin-top:12px">
        <div class="card-label">近 7 天学习时长（分钟）</div>
        <MiniBars data={series} labelOf={d => d.day.slice(5)} valueOf={d => Math.round(d.seconds / 60)} tone="accent" />
      </div>
    </div>
  );
}

export function FavoritesView() {
  useStore();
  const favorites = store.state.fav;
  return (
    <div data-view-id="favorites" class="view-section">
      <div class="page-head"><div><h1>我的收藏</h1><div class="sub">收藏的题目 · 共 {favorites.length} 道</div></div></div>
      {favorites.length === 0 && <div class="card empty-box">还没有收藏。在题目右上角点 ☆ 即可收藏。</div>}
      {favorites.map(id => (
        <div key={id} class="card fav-row"><b>#{id}</b><button class="btn sm" onClick={() => store.navigate('bank', { qid: id, from: 'favorites' })}>打开 →</button></div>
      ))}
    </div>
  );
}
