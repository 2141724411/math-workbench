import { useEffect, useMemo, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { Blocks, Icon, MathTex, Progress, Rich, Seg, StatRow } from '../components/ui';
import { QuestionCard } from '../components/QuestionCard';
import { ImageViewer } from '../components/ImageViewer';
import { PanZoom } from '../components/PanZoom';
import { SubjectTabs } from '../components/SubjectTabs';
import { LEVEL_NAMES, REASON_NAMES, mediaUrl } from '../lib/utils';
import type { FlashCard, Inline, LectureCard, MindNode, QuestionItem } from '../types';

export function FlashView() {
  useStore();
  const deck = store.bundles.qb.flashDeck;
  const [subject, setSubject] = useState<string>(store.viewParams.subject || 'all');
  const [group, setGroup] = useState<string>(store.viewParams.group || 'all');
  const subjectDeck = useMemo(() => deck.filter(c => subject === 'all' || (c.subject || 'calculus') === subject), [deck, subject]);
  const groups = useMemo(() => Array.from(new Set(subjectDeck.map(c => c.group))), [subjectDeck]);
  const deckMap = useMemo(() => new Map(deck.map(c => [c.id, c])), [deck]);

  const [queue, setQueue] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  async function buildQueue(nextGroup: string, nextSubject: string = subject) {
    const ids = deck.filter(c => (nextSubject === 'all' || (c.subject || 'calculus') === nextSubject) && (nextGroup === 'all' || c.group === nextGroup)).map(c => c.id);
    const res = await store.core.call<{ queue: string[] }>('buildFlashQueue', { ids });
    setQueue(res.queue); setPos(0); setShown(false); setSessionDone(false);
  }

  useEffect(() => { buildQueue(group, subject); }, [group, subject]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (store.view !== 'flash' || store.modal) return;
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setShown(s => !s); }
      else if (e.key === '1') grade(0);
      else if (e.key === '2') grade(1);
      else if (e.key === '3') grade(3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queue, pos, shown, sessionDone]);

  async function grade(g: number) {
    const id = queue[pos];
    if (!id || sessionDone) return;
    const res = await store.act<any>('gradeCard', { id, grade: g });
    let nq = [...queue];
    if (res?.requeue) nq.push(id);
    const np = pos + 1;
    setShown(false);
    if (np >= nq.length) {
      setQueue(nq); setPos(np); setSessionDone(true);
    } else {
      setQueue(nq); setPos(np);
    }
    if (g === 3 && res?.lvl >= 4) store.toast('🎉 这张卡已掌握！');
  }

  const scopedDeck = group === 'all' ? subjectDeck : subjectDeck.filter(c => c.group === group);
  const mastered = scopedDeck.filter(c => (store.state.fc[c.id]?.lvl || 0) >= 4).length;
  const newCount = scopedDeck.filter(c => !store.state.fc[c.id]).length;
  const curCard: FlashCard | undefined = deckMap.get(queue[pos]);
  const st = store.stats;

  return (
    <div data-view-id="flash" class="view-section">
      <div class="page-head">
        <div><h1>闪卡速记</h1><div class="sub">{deck.length} 张卡片（{st ? '公式 + 核心结论/易错坑' : ''}）· 间隔重复 · 评分逻辑由 C++ 内核执行</div></div>
        <div class="page-head-actions">
          <button class="btn sm" onClick={() => buildQueue(group)}>重新整理队列</button>
          <button class="btn sm" onClick={() => store.confirm('重置全部闪卡记忆', '将清空所有卡片的等级与复习时间（不影响做题记录），确定吗？', async () => { await store.act('resetFlash', { confirm: true }); buildQueue(group); store.toast('闪卡记忆已重置'); }, true)}>重置记忆</button>
        </div>
      </div>

      <StatRow items={[
        { n: scopedDeck.length, l: '当前牌组' },
        { n: mastered, l: '已掌握', tone: 'ok' },
        { n: `${scopedDeck.length ? Math.round(mastered / scopedDeck.length * 100) : 0}%`, l: '掌握率', tone: 'purple' },
        { n: newCount, l: '未学新卡', tone: 'warn' }
      ]} />

      <div class="card fc-levels-card">
        {LEVEL_NAMES.map((n, i) => <div key={n} class="fc-lv-item"><span>{n}</span><div class="mini-bar"><span style={{ width: `${Math.min(100, ((st.fcLevels?.[i] || 0) / Math.max(1, st.fcLearned || 1)) * 100)}%` }} /></div><b>{st.fcLevels?.[i] || 0}</b></div>)}
      </div>

      <SubjectTabs value={subject} onChange={v => { setSubject(v); setGroup('all'); }} />
      <div class="seg wrap-seg" style="margin-bottom:16px">
        <button class={group === 'all' ? 'active' : ''} onClick={() => setGroup('all')}>全部卡片</button>
        {groups.map(g => <button key={g} class={group === g ? 'active' : ''} onClick={() => setGroup(g)}>{g}</button>)}
      </div>

      {sessionDone || !curCard ? (
        <div class="card fc-complete">
          <div class="fc-big">🎉</div>
          <h2>本轮闪卡练习完成！</h2>
          <p class="muted">模糊与忘记的卡片已在本轮重新穿插，等级进度已保存。</p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
            <button class="btn primary" onClick={() => buildQueue(group)}>再来一轮</button>
            <button class="btn" onClick={() => setGroup(group)}>返回牌组</button>
          </div>
        </div>
      ) : (
        <div class="flash-stage">
          <div class="fc-progress-text">队列第 {Math.min(pos + 1, queue.length)} / {queue.length} 张 · 当前等级：{LEVEL_NAMES[store.state.fc[curCard.id]?.lvl || 0]}
            <button type="button" class="btn xs" data-testid="flash-see-knowledge" onClick={() => {
              // V5.1：按卡片标题/牌组名在知识库里找对应节
              const kb: any[] = store.bundles.core.kb || [];
              const needle = curCard.title.replace(/[？?（）()]/g, '').slice(0, 8);
              let hit: { ch: number; sec: number } | null = null;
              for (let ci = 0; ci < kb.length && !hit; ci++) {
                const secs = kb[ci].secs || [];
                for (let si = 0; si < secs.length; si++) {
                  if (String(secs[si].t).includes(needle) || (secs[si].kpIds && secs[si].kpIds.some((id: string) => id.includes(curCard.subject || 'calculus')))) { hit = { ch: ci, sec: si }; break; }
                }
              }
              store.navigate('kb', hit ? { ch: hit.ch, sec: hit.sec, fromCard: curCard.id } : { fromCard: curCard.id });
            }}>看知识点</button>
          </div>
          <div class={`flash-card ${shown ? 'flipped' : ''}`} onClick={() => setShown(!shown)} role="button" tabIndex={0} aria-label="点击翻转闪卡">
            {!shown ? (
              <div class="fc-front">
                <span class="tag accent-tag">{curCard.group}</span>
                <div class="fc-title">{curCard.title}</div>
                <div class="fc-hint">{curCard.kind === 'formula' ? '在心中默写公式，点击卡片查看答案' : '尝试口述要点，点击卡片核对结论'}（空格翻面）</div>
              </div>
            ) : (
              <div class="fc-back">
                <span class="tag accent-tag">{curCard.title}</span>
                {curCard.kind === 'formula' && curCard.tex && (
                  <>
                    <div class="fc-formula"><MathTex tex={curCard.tex} display /></div>
                    {curCard.note && curCard.note.length > 0 && <div class="fc-note">💡 <Rich nodes={curCard.note} /></div>}
                  </>
                )}
                {curCard.kind === 'concept' && curCard.points && (
                  <ul class="fc-points">{curCard.points.map((p, i) => <li key={i}><Rich nodes={p} /></li>)}</ul>
                )}
              </div>
            )}
          </div>
          <div class="fc-grade">
            <button class="btn grade-ok" onClick={() => grade(3)}>😊 记得（升级）<small>3</small></button>
            <button class="btn" onClick={() => grade(1)}>🤔 模糊（再练）<small>2</small></button>
            <button class="btn grade-bad" onClick={() => grade(0)}>😵 忘了（重来）<small>1</small></button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CollectionView() {
  useStore();
  const [tab, setTab] = useState<'wrong' | 'fav'>(store.viewParams.tab || 'wrong');
  const [train, setTrain] = useState(false);
  const [items, setItems] = useState<QuestionItem[]>([]);
  const ids = tab === 'wrong' ? store.state.wrong : store.state.fav;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!ids.length) { setItems([]); return; }
      const r = await store.core.call<{ ids: string[] }>('filterQuestions', { ids, limit: 0 });
      const map = new Map(store.bundles.qb.questions.map(q => [q.id, q]));
      if (!cancelled) setItems(r.ids.map(id => map.get(id)).filter(Boolean) as QuestionItem[]);
    })();
    return () => { cancelled = true; };
  }, [JSON.stringify(ids), store.state.wrong.length, tab]);

  const st = store.stats;
  const maxReason = Math.max(1, ...Object.values(st.reasonDist || {}));
  // V5.1：错题「下一道」单题模式（currentIdx 为空时显示全部）
  const [onlyIdx, setOnlyIdx] = useState<number | null>(null);
  const nextWrong = () => {
    if (!items.length) return;
    setOnlyIdx(i => (i == null ? 0 : (i + 1) % items.length));
  };

  return (
    <div data-view-id="collection" class="view-section">
      <div class="page-head">
        <div><h1>错题 · 收藏</h1><div class="sub">错题本 {train ? '重练中（连对 2 次自动移出）' : '普通模式'} · 错因诊断与复习计划</div></div>
        <div class="page-head-actions">
          <Seg options={[{ value: 'wrong', label: `错题本（${store.state.wrong.length}）` }, { value: 'fav', label: `收藏夹（${store.state.fav.length}）` }]} value={tab} onChange={v => { setTab(v as any); setTrain(false); }} />
          {tab === 'wrong' && store.state.wrong.length > 0 && !train && <button class="btn primary sm" onClick={() => setTrain(true)}>🎯 错题重练（连对 2 次移出）</button>}
          {tab === 'wrong' && items.length > 0 && <button class="btn sm" data-testid="wrong-next" onClick={nextWrong}>下一道错题 →{onlyIdx != null ? ` (${onlyIdx + 1}/${items.length})` : ''}</button>}
          {tab === 'wrong' && onlyIdx != null && <button class="btn sm" onClick={() => setOnlyIdx(null)}>查看全部错题</button>}
          {train && <button class="btn sm" onClick={() => setTrain(false)}>退出重练模式</button>}
          {tab === 'wrong' && store.state.wrong.length > 0 && <button class="btn sm" onClick={() => store.confirm('清空错题本', '确定清空所有错题吗？做题记录和笔记仍保留。', async () => { await store.act('clearWrong', { confirm: true }); store.toast('错题本已清空'); }, true)}>清空错题</button>}
        </div>
      </div>

      <StatRow items={[
        { n: store.state.wrong.length, l: '待订正错题', tone: 'warn' },
        { n: store.state.fav.length, l: '已收藏题目' },
        { n: st.wrongCount ? `${Object.values(st.reasonDist).filter(x => x > 0).length} 类` : '0 类', l: '错因标签种类', tone: 'purple' },
        { n: st.done, l: '累计刷题', tone: 'ok' }
      ]} />

      <div class="insight-grid">
        <div class="card">
          <div class="card-label">🤔 错因分布（点错题卡片下方标签记录）</div>
          {Object.entries(REASON_NAMES).map(([k, label]) => (
            <div key={k} class="bar-row"><span>{label}</span><div class="bar-track"><span style={{ width: `${((st.reasonDist?.[k] || 0) / maxReason) * 100}%` }} /></div><b>{st.reasonDist?.[k] || 0}</b></div>
          ))}
        </div>
        <div class="card">
          <div class="card-label">📊 模块正确率（来自 C++ 统计）</div>
          {st.moduleStats.filter(m => m.total > 0).map(m => (
            <div key={m.topic} class="bar-row clickable" onClick={() => store.navigate('bank', { topic: m.topic })}>
              <span>{m.name}</span><div class="bar-track"><span style={{ width: `${m.rate}%` }} /></div><b>{m.rate}%</b>
            </div>
          ))}
        </div>
      </div>

      <div class="question-list">
        {(onlyIdx == null ? items : items.slice(onlyIdx, onlyIdx + 1)).map(q => <QuestionCard key={q.id} q={q} mode={tab === 'wrong' ? 'wrong' : 'bank'} />)}
        {!items.length && <div class="card empty-box">{tab === 'wrong' ? '错题本是空的，继续保持！' : '还没有收藏题目，去题库点击 ☆ 收藏经典好题吧。'}</div>}
      </div>
    </div>
  );
}

// ===================== 讲义导图 v2：思维导图 · 讲义精卡 · 经典公式 =====================
const SCOPE_TEXT: Record<string, string> = {
  all: '数一二三通用', math1: '仅数学一', math12: '数一二', math3: '仅数学三', mixed: '含公共考点'
};

function scopeAllowed(itemScope: string | undefined, target: string): boolean {
  if (!target || target === 'all') return true;
  const s = itemScope || 'all';
  if (s === 'all' || s === 'mixed') return true;
  if (s === 'math12') return target === 'math1' || target === 'math2';
  if (s === 'math1') return target === 'math1';
  if (s === 'math3') return target === 'math3';
  return true;
}

function visibleInSyllabus(n: MindNode, target: string): boolean {
  if (target === 'all') return true;
  if (scopeAllowed(n.scope, target)) return true;
  return (n.c || []).some(c => visibleInSyllabus(c, target));
}

function nodeMatches(n: MindNode, kw: string): boolean {
  if (!kw) return true;
  const k = kw.toLowerCase();
  if (n.t.toLowerCase().includes(k)) return true;
  if (n.d && n.d.toLowerCase().includes(k)) return true;
  return (n.c || []).some(c => nodeMatches(c, kw));
}

function countDesc(n: MindNode): number {
  return 1 + (n.c || []).reduce((acc, c) => acc + countDesc(c), 0);
}

function collectCardsFromNode(n: MindNode, out: string[] = []): string[] {
  for (const id of n.cards || []) if (!out.includes(id)) out.push(id);
  for (const c of n.c || []) collectCardsFromNode(c, out);
  return out;
}

function nodePathLabels(root: MindNode, targetPath: string): string[] {
  const parts = targetPath.split('-').map(Number); // root children path like "0", "0-2"
  let cur: MindNode | undefined = root;
  const out: string[] = [];
  for (const idx of parts) {
    cur = cur?.c?.[idx];
    if (!cur) break;
    out.push(cur.t);
  }
  return out;
}

function RichHl({ nodes, kw }: { nodes: Inline[]; kw?: string }) {
  const q = (kw || '').trim().toLowerCase();
  return (
    <span class="rich">
      {nodes.map((n, i) => {
        if (n.t === 'math') return <MathTex key={i} tex={n.tex} display={n.display} />;
        if (n.t === 'br') return <br key={i} />;
        if (n.t === 'link') return <a key={i} class="kb-link" href={n.href} target="_blank" rel="noopener noreferrer">{n.text}</a>;
        if (n.t === 'img') return null;
        const text = n.v;
        if (!q || !text.toLowerCase().includes(q)) {
          return <span key={i} style={{ fontWeight: n.b ? 600 : undefined, fontStyle: n.i ? 'italic' : undefined }}>{text}</span>;
        }
        const lower = text.toLowerCase();
        const segs: any[] = [];
        let pos = 0, idx = 0;
        while (true) {
          const hit = lower.indexOf(q, pos);
          if (hit < 0) { if (pos < text.length) segs.push(<span key={idx++}>{text.slice(pos)}</span>); break; }
          if (hit > pos) segs.push(<span key={idx++}>{text.slice(pos, hit)}</span>);
          segs.push(<mark key={idx++} class="mm-hl">{text.slice(hit, hit + q.length)}</mark>);
          pos = hit + q.length;
        }
        return <span key={i} style={{ fontWeight: n.b ? 600 : undefined }}>{segs}</span>;
      })}
    </span>
  );
}

export function MapsView() {
  useStore();
  const mb = store.bundles.mb;
  const cards = mb.lectureCards || [];
  const maps = mb.lectureMaps || [];
  const docs = mb.lectureDocs || [];

  const cardById = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards]);

  // 顶层三个子模块
  const [mode, setMode] = useState<'map' | 'cards' | 'docs'>(store.viewParams.tab === 'cards' || store.viewParams.tab === 'docs' ? store.viewParams.tab : 'map');

  // ---------- 思维导图状态 ----------
  const initMapKey = (store.viewParams.map as string) || (maps.some(m => m.key === 'lec5') ? 'lec5' : maps[0]?.key);
  const [mapKey, setMapKey] = useState<string>(initMapKey || 'lec1');
  const [expandMode, setExpandMode] = useState<'main' | 'all' | 'none'>('main');
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<'cards' | 'outline'>('cards');
  const [syllabus, setSyllabus] = useState<string>('all');
  const [kw, setKw] = useState('');
  const [selPath, setSelPath] = useState<string | null>(null);

  // ---------- 精卡状态 ----------
  const [cardLec, setCardLec] = useState<string>('all');
  const [cardSec, setCardSec] = useState<string>('all');
  const [cardScope, setCardScope] = useState<string>('all');
  const [cardKw, setCardKw] = useState('');
  const [showOrig, setShowOrig] = useState<Record<string, boolean>>({});
  const [focusCardId, setFocusCardId] = useState<string | null>(null);

  // ---------- 经典公式状态 ----------
  const [docId, setDocId] = useState(docs[0]?.id || '');
  const [docKw, setDocKw] = useState('');

  const lm = maps.find(m => m.key === mapKey) || maps[0];
  const qTrim = kw.trim();

  // 统计当前导图节点与公式节点
  const lmStats = useMemo(() => {
    if (!lm) return { total: 0, mathNodes: 0, cards: 0, l1: 0 };
    let total = 0, mathNodes = 0;
    const cardSet = new Set<string>();
    const walk = (n: MindNode) => {
      total++;
      if (mb.mindmapRich && (mb.mindmapRich[n.t] || (n.d && mb.mindmapRich[n.d]))) mathNodes++;
      collectCardsFromNode(n).forEach(id => cardSet.add(id));
      (n.c || []).forEach(walk);
    };
    walk(lm.tree);
    return { total, mathNodes, cards: cardSet.size, l1: lm.tree.c?.length || 0 };
  }, [lm, mb.mindmapRich]);

  function isOpen(path: string, depth: number, n: MindNode): boolean {
    if (qTrim) return nodeMatches(n, qTrim);
    if (openOverrides[path] !== undefined) return openOverrides[path];
    if (expandMode === 'all') return true;
    if (expandMode === 'none') return false;
    return depth === 1; // 默认只展开第 1 级专题，二级深层折叠
  }

  function toggleNode(path: string, depth: number, n: MindNode) {
    const cur = isOpen(path, depth, n);
    setOpenOverrides(prev => ({ ...prev, [path]: !cur }));
  }

  function blockPlainText(blocks: LectureCard['blocks']): string {
    let out = '';
    for (const b of blocks) {
      const arr: Inline[] = 'c' in b ? b.c : ('items' in b ? b.items.flat() : []);
      for (const it of arr) {
        if (it.t === 'text') out += it.v + ' ';
        else if (it.t === 'math') out += it.tex + ' ';
      }
      if (b.t === 'table') for (const r of b.rows) for (const cell of r) for (const it of cell) {
        if (it.t === 'text') out += it.v + ' ';
        else if (it.t === 'math') out += it.tex + ' ';
      }
    }
    return out;
  }

  const filteredCards = useMemo(() => {
    return cards.filter(c => {
      if (cardLec !== 'all' && c.lecture !== Number(cardLec)) return false;
      if (cardSec !== 'all' && c.sectionKey !== cardSec) return false;
      if (cardScope === 'pub') { if (c.scope !== 'all') return false; } else if (!scopeAllowed(c.scope, cardScope)) return false;
      if (cardKw.trim()) {
        const k = cardKw.trim().toLowerCase();
        if (!(c.title.toLowerCase().includes(k) || c.sectionTitle.toLowerCase().includes(k) || blockPlainText(c.blocks).toLowerCase().includes(k))) return false;
      }
      return true;
    });
  }, [cards, cardLec, cardSec, cardScope, cardKw]);

  const secOptions = useMemo(() => {
    const secs = mb.lectureSections || [];
    return secs.filter(s => cardLec === 'all' || s.lecture === Number(cardLec));
  }, [mb.lectureSections, cardLec]);

  function goBank(topic?: string, query?: string) {
    // V5.1：带 from=map 与节点标题，题库页可「返回导图」
    store.navigate('bank', { ...(topic ? { topic } : {}), ...(query ? { query } : {}), from: 'map', mapFrom: query || topic || '' });
  }

  function openCardInCardsTab(id: string) {
    const c = cardById.get(id);
    if (!c) return;
    setCardLec('all');
    setCardSec('all');
    setCardScope('all');
    setCardKw('');
    setFocusCardId(id);
    setMode('cards');
    setTimeout(() => {
      document.getElementById(`lcard-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function openSingleImageModal(title: string, src: string, list?: { title: string; src: string }[], idx = 0) {
    const items = list ? list.map(x => ({ src: x.src, title: x.title })) : [{ src, title }];
    store.openModal({
      title: list ? `${title} · 精卡原图对照` : `${title} · 原图`,
      xl: true,
      bodyClass: 'iv-modal-body',
      render: () => <ImageViewer items={items} initialIndex={list ? idx : 0} defaultFit="width" />
    });
  }

  function openFullMapModal() {
    if (!lm?.mapImage) return;
    store.openModal({
      title: `${lm.title} · 思维导图原图参考`,
      xl: true,
      bodyClass: 'iv-modal-body',
      render: () => <ImageViewer items={[{ src: lm.mapImage!, title: lm.title + ' · 思维导图原图全图' }]} initialIndex={0} defaultFit="width" />
    });
  }

  // 渲染节点详情速览卡
  function renderDetail(path: string, n: MindNode, crumb: string[]) {
    const linkedIds = collectCardsFromNode(n);
    const linkedCards = linkedIds.map(id => cardById.get(id)).filter(Boolean) as LectureCard[];
    const depth = path.split('-').length;
    return (
      <div class="mm-detail-panel" onClick={e => e.stopPropagation()}>
        <div class="mm-detail-top">
          <span class="mm-detail-kicker">节点速览 · 第 {depth} 层</span>
          <button class="icon-btn sm" aria-label="关闭详情" onClick={() => setSelPath(null)}><Icon name="close" size={16} /></button>
        </div>
        <div class="mm-crumb">{[lm?.shortTitle || lm?.title || '', ...crumb.slice(0, -1)].filter(Boolean).join(' › ')}</div>
        <div class="mm-detail-title">
          {mb.mindmapRich?.[n.t] ? <RichHl nodes={mb.mindmapRich[n.t]} kw={qTrim} /> : n.t}
        </div>
        {n.d && (
          <div class="mm-detail-desc">
            {mb.mindmapRich?.[n.d] ? <RichHl nodes={mb.mindmapRich[n.d]} kw={qTrim} /> : n.d}
          </div>
        )}
        <div class="mm-detail-badges">
          <span class={`mm-badge scope-${n.scope || 'all'}`}>{SCOPE_TEXT[n.scope || 'all'] || '通用'}</span>
          {linkedCards.length > 0 && <span class="mm-badge neutral">关联 {linkedCards.length} 张精卡</span>}
        </div>
        {linkedCards.length > 0 && (
          <div class="mm-linked-cards">
            <div class="mm-linked-label">直达精卡与教材原图：</div>
            <div class="mm-chip-wrap">
              {linkedCards.slice(0, 8).map(c => (
                <button key={c.id} class="mm-chip" onClick={() => openCardInCardsTab(c.id)} title={c.title}>
                  <Icon name="book" size={13} /> <span>{c.title.length > 16 ? c.title.slice(0, 16) + '…' : c.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div class="mm-detail-actions">
          <button class="btn primary sm" onClick={() => goBank(n.topic || lm?.bankTopic, n.q)}><Icon name="pen" size={14} /> 去练同类题</button>
          {lm?.mapImage && <button class="btn sm" onClick={openFullMapModal}><Icon name="map" size={14} /> 整图参考</button>}
        </div>
      </div>
    );
  }

  // 递归渲染导图树节点
  function renderNode(n: MindNode, path: string, depth: number): any {
    // 过滤：节点本身不可考且没有可考子节点时不显示（默认 syllabus='all' 全显示）
    const kidsAll = n.c || [];
    const kids = syllabus === 'all' ? kidsAll : kidsAll.filter(c => visibleInSyllabus(c, syllabus));
    if (!visibleInSyllabus(n, syllabus)) return null;

    const hasKids = kids.length > 0;
    const open = hasKids && isOpen(path, depth, n);
    const matchKw = qTrim && nodeMatches(n, qTrim);
    const selected = selPath === path;
    const astT = mb.mindmapRich?.[n.t];
    const astD = n.d ? mb.mindmapRich?.[n.d] : undefined;
    const crumb = nodePathLabels(lm.tree, path);

    return (
      <div key={path} class={`mm-node depth-${Math.min(depth, 4)} ${selected ? 'is-selected' : ''} ${matchKw ? 'is-hit' : ''}`} data-mm-depth={depth}>
        <div class={`mm-node-card ${depth === 1 ? 'is-l1' : ''} ${hasKids ? 'has-kids' : 'is-leaf'}`}>
          <div class="mm-node-main" role={hasKids ? 'button' : undefined} tabIndex={hasKids ? 0 : undefined}
            onClick={() => { setSelPath(selected ? null : path); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelPath(selected ? null : path); } }}>
            {hasKids ? (
              <button type="button" class={`mm-caret-btn ${open ? 'open' : ''}`} aria-label={open ? '收起分支' : '展开分支'}
                onClick={e => { e.stopPropagation(); toggleNode(path, depth, n); }}>
                <span class="mm-caret" />
              </button>
            ) : <span class="mm-dot" aria-hidden="true" />}
            <div class="mm-node-text">
              <div class={`mm-node-t ${depth === 1 ? 'l1-title' : ''}`}>
                {astT ? <RichHl nodes={astT} kw={qTrim} /> : (qTrim ? <RichHl nodes={[{ t: 'text', v: n.t }]} kw={qTrim} /> : n.t)}
              </div>
              {n.d && (depth >= 2) && viewMode === 'cards' && (
                <div class="mm-node-d">{astD ? <RichHl nodes={astD} kw={qTrim} /> : n.d}</div>
              )}
            </div>
            <div class="mm-node-right" onClick={e => e.stopPropagation()}>
              {n.scope && n.scope !== 'all' && depth <= 2 && <span class={`mm-mini-scope scope-${n.scope}`}>{SCOPE_TEXT[n.scope]}</span>}
              {hasKids && !open && (
                <button type="button" class="mm-plus-badge" onClick={() => toggleNode(path, depth, n)} title={`展开该分支（下级共 ${kids.reduce((a, c) => a + countDesc(c), 0)} 个节点）`}>
                  +{kids.length}
                </button>
              )}
              {hasKids && open && <span class="mm-open-tag">{kids.length} 项</span>}
            </div>
          </div>
        </div>
        {selected && renderDetail(path, n, crumb)}
        {hasKids && open && (
          <div class={`mm-children mm-depth-${Math.min(depth + 1, 4)}`}>
            {kids.map((c, i) => renderNode(c, `${path}-${i}`, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  // 大纲笔记视图
  function renderOutlineNode(n: MindNode, path: string, depth: number, idx: number): any {
    const kidsAll = n.c || [];
    const kids = syllabus === 'all' ? kidsAll : kidsAll.filter(c => visibleInSyllabus(c, syllabus));
    if (!visibleInSyllabus(n, syllabus)) return null;
    const astT = mb.mindmapRich?.[n.t];
    const astD = n.d ? mb.mindmapRich?.[n.d] : undefined;
    const hasKids = kids.length > 0;
    const open = hasKids && isOpen(path, depth, n);
    return (
      <li key={path} class={`mm-ol-item mm-ol-d${Math.min(depth, 4)} ${selPath === path ? 'sel' : ''}`}>
        <div class="mm-ol-row" onClick={() => setSelPath(selPath === path ? null : path)}>
          {hasKids && (
            <button type="button" class={`mm-caret-btn sm ${open ? 'open' : ''}`} onClick={e => { e.stopPropagation(); toggleNode(path, depth, n); }} aria-label="展开折叠">
              <span class="mm-caret" />
            </button>
          )}
          <span class="mm-ol-num">{depth === 1 ? `${idx + 1}` : ''}</span>
          <div class="mm-ol-body">
            <span class="mm-ol-t">{astT ? <RichHl nodes={astT} kw={qTrim} /> : n.t}</span>
            {n.d && <div class="mm-ol-d">{astD ? <RichHl nodes={astD} kw={qTrim} /> : n.d}</div>}
          </div>
          {hasKids && !open && <span class="mm-plus-badge" onClick={e => { e.stopPropagation(); toggleNode(path, depth, n); }}>+{kids.length}</span>}
        </div>
        {selPath === path && renderDetail(path, n, nodePathLabels(lm.tree, path))}
        {hasKids && open && <ol class="mm-ol-children">{kids.map((c, i) => renderOutlineNode(c, `${path}-${i}`, depth + 1, i))}</ol>}
      </li>
    );
  }

  const doc = docs.find(d => d.id === docId) || docs[0];

  return (
    <div data-view-id="maps" class="view-section mm-view">
      <div class="page-head">
        <div>
          <h1>讲义导图</h1>
          <div class="sub">7 讲全新结构化思维导图 · 42 张 KaTeX 精卡与教材原图对照 · 13 篇经典公式</div>
        </div>
        <Seg options={[
          { value: 'map', label: `思维导图 (${maps.length})` },
          { value: 'cards', label: `讲义精卡 (${cards.length})` },
          { value: 'docs', label: `经典公式 (${docs.length})` }
        ]} value={mode} onChange={v => setMode(v as any)} />
      </div>

      {/* ================= 思维导图 ================= */}
      {mode === 'map' && lm && (
        <div>
          <div class="seg wrap-seg mm-lecture-pills">
            {maps.map((m, i) => (
              <button key={m.key} class={m.key === lm.key ? 'active' : ''} onClick={() => { setMapKey(m.key); setOpenOverrides({}); setSelPath(null); setKw(''); }}>
                第{i + 1}讲 · {m.shortTitle || m.title}
                {i >= 4 && <span class="mm-new-tag" title="本次全新升级导图">新</span>}
              </button>
            ))}
          </div>

          <div class="mm-root-banner">
            <div class="mm-root-left">
              <div class="mm-root-kicker">知识主干 · {lm.tag}</div>
              <h2>{lm.title}</h2>
              <p>{lm.desc}</p>
            </div>
            <div class="mm-root-stats">
              <div><b>{lmStats.l1}</b><span>一级专题</span></div>
              <div><b>{lmStats.total}</b><span>精炼节点</span></div>
              <div><b>{lmStats.mathNodes}</b><span>含公式节点</span></div>
              <div><b>{lmStats.cards}</b><span>关联精卡</span></div>
            </div>
          </div>

          <div class="card mm-toolbar-card">
            <div class="mm-toolbar-row">
              <div class="mm-search-box">
                <Icon name="search" size={16} />
                <input class="input search-input" placeholder="搜索公式、方法或专题（自动展开并高亮）…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
                {kw && <button type="button" class="mm-clear-kw" onClick={() => setKw('')} aria-label="清空搜索">×</button>}
              </div>
              <Seg className="mm-view-seg" options={[{ value: 'cards', label: '导图卡片' }, { value: 'outline', label: '大纲笔记' }]} value={viewMode} onChange={v => setViewMode(v as any)} />
            </div>
            <div class="mm-toolbar-row wrap">
              <div class="mm-btn-group" role="group" aria-label="展开层级控制">
                <button type="button" class={`btn sm ${expandMode === 'main' && !Object.keys(openOverrides).length ? 'primary-soft' : ''}`} onClick={() => { setExpandMode('main'); setOpenOverrides({}); }}>展开主干</button>
                <button type="button" class={`btn sm ${expandMode === 'all' && !Object.keys(openOverrides).length ? 'primary-soft' : ''}`} onClick={() => { setExpandMode('all'); setOpenOverrides({}); }}>展开全部</button>
                <button type="button" class={`btn sm ${expandMode === 'none' && !Object.keys(openOverrides).length ? 'primary-soft' : ''}`} onClick={() => { setExpandMode('none'); setOpenOverrides({}); }}>全部收起</button>
              </div>
              <div class="mm-syllabus-group">
                <span class="mm-filter-label">考纲筛选</span>
                <Seg options={[{ value: 'all', label: '全部' }, { value: 'math1', label: '数一' }, { value: 'math2', label: '数二' }, { value: 'math3', label: '数三' }]} value={syllabus} onChange={setSyllabus} />
              </div>
              {lm.mapImage && (
                <button type="button" class="btn sm ghost-btn" onClick={openFullMapModal}>
                  <Icon name="file" size={14} /> 教材导图原图全图
                </button>
              )}
            </div>
          </div>

          <div class="mm-tree-stage card">
            <div class="v5-map-zoom">
              <PanZoom label="讲义导图" height={460}>
                {viewMode === 'cards' ? (
                  <div class="mm-roots" style="width:100%">
                    {(lm.tree.c || []).map((n, i) => renderNode(n, `${i}`, 1))}
                  </div>
                ) : (
                  <ol class="mm-ol-root" style="width:100%">
                    {(lm.tree.c || []).map((n, i) => renderOutlineNode(n, `${i}`, 1, i))}
                  </ol>
                )}
              </PanZoom>
            </div>

          </div>
        </div>
      )}

      {/* ================= 讲义精卡 ================= */}
      {mode === 'cards' && (
        <div>
          <div class="card mm-card-filter-card">
            <div class="mm-toolbar-row wrap">
              <Seg options={[
                { value: 'all', label: `全部 (${cards.length})` },
                ...[5, 6, 7].map(l => ({ value: String(l), label: `第${l}讲 (${cards.filter(c => c.lecture === l).length})` }))
              ]} value={cardLec} onChange={v => { setCardLec(v as string); setCardSec('all'); }} />
              <Seg options={[{ value: 'all', label: '全部范围' }, { value: 'pub', label: '仅公共考点' }, { value: 'math1', label: '数一可考' }, { value: 'math3', label: '数三可考' }]}
                value={cardScope} onChange={v => setCardScope(v as string)} />
            </div>
            {cardSec !== undefined && (
              <div class="seg wrap-seg mm-sec-pills">
                <button class={cardSec === 'all' ? 'active' : ''} onClick={() => setCardSec('all')}>全部专题</button>
                {secOptions.map(s => (
                  <button key={s.key} class={cardSec === s.key ? 'active' : ''} onClick={() => setCardSec(s.key)}>{s.title.replace(/\s*\[.*?\]/g, '')}</button>
                ))}
              </div>
            )}
            <div class="mm-search-box full">
              <Icon name="search" size={16} />
              <input class="input search-input" placeholder="在 42 张精卡的标题、正文公式中检索（如：阿贝尔、换限、斯托克斯）…" value={cardKw} onInput={e => setCardKw((e.target as HTMLInputElement).value)} />
              {cardKw && <button type="button" class="mm-clear-kw" onClick={() => setCardKw('')} aria-label="清空搜索">×</button>}
            </div>
          </div>

          <div class="mm-card-count-line">共显示 <b>{filteredCards.length}</b> / {cards.length} 张精卡 · 每张均含 KaTeX 公式转录与教材原图切片，原图默认折叠、点击即可对照</div>

          <div class="lcard-list">
            {filteredCards.map(c => {
              const origOn = !!showOrig[c.id];
              const focus = focusCardId === c.id;
              const listForModal = filteredCards.map(x => ({ title: x.title, src: x.src }));
              return (
                <article key={c.id} id={`lcard-${c.id}`} class={`card lcard-v2 ${focus ? 'is-focus' : ''}`}>
                  <div class="lcard-v2-head">
                    <div class="lcard-v2-meta">
                      <span class="lcard-v2-crumb">第{c.lecture}讲 · {c.sectionTitle.replace(/\s*\[.*?\]/g, '')}</span>
                      <h3>{c.title}</h3>
                      <div class="lcard-v2-tags">
                        <span class={`mm-badge scope-${c.scope}`}>{SCOPE_TEXT[c.scope] || '通用'}</span>
                        <span class="mm-badge neutral">精卡 #{c.seq}</span>
                      </div>
                    </div>
                    <div class="lcard-v2-actions">
                      <button type="button" class={`btn sm ${origOn ? 'primary-soft' : ''}`} onClick={() => setShowOrig(s => ({ ...s, [c.id]: !s[c.id] }))}>
                        <Icon name="file" size={14} /> {origOn ? '收起原图' : '原图对照'}
                      </button>
                      <button type="button" class="btn sm" onClick={() => openSingleImageModal(c.title, c.src, listForModal, filteredCards.indexOf(c))}>放大</button>
                      <button type="button" class="btn sm primary-soft" onClick={() => goBank(c.bankTopic)}>去练同类题</button>
                    </div>
                  </div>
                  <div class={`lcard-v2-body ${origOn ? 'with-orig' : ''}`}>
                    <div class="lcard-v2-transcript">
                      <div class="lcard-col-label">结构化公式精编（KaTeX 离线严检渲染）</div>
                      {/* 复用 Blocks 组件，零运行时 innerHTML */}
                      <Blocks blocks={c.blocks} />
                    </div>
                    {origOn && (
                      <div class="lcard-v2-orig">
                        <div class="lcard-col-label">
                          <span>教材原图无损切片（宽 {c.width}px）</span>
                          <button type="button" class="link-btn" onClick={() => openSingleImageModal(c.title, c.src, listForModal, filteredCards.indexOf(c))}>全屏放大</button>
                        </div>
                        <div class="lcard-orig-img-wrap" onClick={() => openSingleImageModal(c.title, c.src, listForModal, filteredCards.indexOf(c))}>
                          <img src={mediaUrl(c.src)} loading="lazy" alt={c.title} />
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            {!filteredCards.length && <div class="card empty-box">没有匹配的精卡，试试清空搜索词或切换讲次筛选。</div>}
          </div>
        </div>
      )}

      {/* ================= 经典公式 13 ================= */}
      {mode === 'docs' && doc && (
        <div>
          <div class="card mm-card-filter-card">
            <div class="seg wrap-seg">
              {docs.map(d => <button key={d.id} class={d.id === doc.id ? 'active' : ''} onClick={() => setDocId(d.id)}>{d.title}</button>)}
            </div>
            <div class="mm-search-box full" style={{ marginTop: 10 }}>
              <Icon name="search" size={16} />
              <input class="input search-input" placeholder="筛选本篇要点关键词…" value={docKw} onInput={e => setDocKw((e.target as HTMLInputElement).value)} />
            </div>
          </div>
          <div class="card doc-card v2-doc-card">
            <div class="doc-head">
              <div><div class="card-label">经典公式精编 · 保留自原有 13 篇精华</div><h2>{doc.title}</h2></div>
              <span class="tag accent-tag">{doc.tag}</span>
            </div>
            <ol class="doc-items">
              {doc.items.filter(it => !docKw.trim() || it.some(n => (n.t === 'text' && n.v.includes(docKw.trim())) || (n.t === 'math' && n.tex.toLowerCase().includes(docKw.trim().toLowerCase())))).map((it, i) => <li key={i}><Rich nodes={it} /></li>)}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export function TreeView() {
  useStore();
  const trees = store.bundles.core.trees;
  const keys = Object.keys(trees);
  const [key, setKey] = useState(keys[0] || 'limit');
  const [selId, setSelId] = useState<string | null>(null);
  const [sysIdx, setSysIdx] = useState(0);
  const tree = trees[key] || trees[keys[0]];
  const sel = tree.nodes.find(n => n.id === (selId || tree.nodes[0]?.id)) || tree.nodes[0];

  const xs = tree.nodes.map(n => n.x), ys = tree.nodes.map(n => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const colW = 200, rowH = 105;
  const W = (maxX - minX + 1) * colW + 40;
  const H = (maxY + 1) * rowH + 30;
  const posOf = (id: string) => {
    const n = tree.nodes.find(x => x.id === id);
    if (!n) return { cx: 0, cy: 0 };
    return { cx: (n.x - minX) * colW + colW / 2 + 20, cy: n.y * rowH + 45 };
  };
  const nodeColor = (t: string) => t === 'root' ? '#1A56DB' : t === 'cond' ? '#E84C88' : t === 'act' ? '#0d9488' : '#E84C88';

  const sys = store.bundles.core.sys[sysIdx];
  const kbCh = store.bundles.core.kb[sysIdx];

  return (
    <div data-view-id="tree" class="view-section">
      <div class="page-head">
        <div><h1>决策树 · 体系导图</h1><div class="sub">解题决策流程图 + 8 章知识脉络主线（点击节点看详情）</div></div>
      </div>
      <div class="seg chapter-pills">
        {keys.map(k => <button key={k} class={k === key ? 'active' : ''} onClick={() => { setKey(k); setSelId(null); }}>{trees[k].name}</button>)}
      </div>
      <p class="muted" style="margin-bottom:12px">{tree.desc}</p>
      <div class="card tree-stage-card">
        <PanZoom label="解题决策流程图" height={460}>
          <svg viewBox={`0 0 ${W} ${H}`} width={Math.min(W, 1400)} height={H * Math.min(1, 1400 / W)} class="tree-svg" style={{ minWidth: '640px' }}>
            <defs>
              <marker id="tree-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" class="arrow-color" />
              </marker>
            </defs>
            {tree.edges.map((e, i) => {
              const p1 = posOf(e.from), p2 = posOf(e.to);
              const midY = (p1.cy + 34 + p2.cy - 34) / 2;
              return (
                <g key={i}>
                  <path d={`M ${p1.cx} ${p1.cy + 34} C ${p1.cx} ${midY}, ${p2.cx} ${midY}, ${p2.cx} ${p2.cy - 34}`} fill="none" stroke="var(--border-2)" stroke-width="1.8" marker-end="url(#tree-arrow)" />
                  {e.label && <text x={(p1.cx + p2.cx) / 2 + 6} y={midY} font-size="11" fill="var(--tx-3)">{e.label}</text>}
                </g>
              );
            })}
            {tree.nodes.map(n => {
              const { cx, cy } = posOf(n.id);
              const col = nodeColor(n.type);
              const active = sel?.id === n.id;
              return (
                <g key={n.id} onClick={() => setSelId(n.id)} style="cursor:pointer">
                  <rect x={cx - 82} y={cy - 34} width="164" height="68" rx="10" fill={active ? col : 'var(--panel)'} stroke={col} stroke-width={active ? 3 : 1.6} />
                  <text x={cx} y={cy - 5} text-anchor="middle" font-size="14" font-weight="700" fill={active ? '#fff' : col}>{(store.bundles.core.treesPlain?.[n.label] || n.label).slice(0, 10)}</text>
                  <text x={cx} y={cy + 16} text-anchor="middle" font-size="10.5" fill={active ? 'rgba(255,255,255,.88)' : 'var(--tx-3)'}>{(store.bundles.core.treesPlain?.[n.sub] || n.sub).slice(0, 16)}</text>
                </g>
              );
            })}
          </svg>
        </PanZoom>
        {sel && (
          <div class="tree-detail">
            <div><b>{store.bundles.core.treesRich?.[sel.label] ? <Rich nodes={store.bundles.core.treesRich![sel.label]} /> : sel.label}</b> <span class="tag">{sel.type === 'cond' ? '判断分支' : sel.type === 'act' ? '执行步骤' : '起点/汇合'}</span></div>
            <p style="margin-top:6px">{store.bundles.core.treesRich?.[sel.sub] ? <Rich nodes={store.bundles.core.treesRich![sel.sub]} /> : sel.sub}</p>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
              {tree.edges.filter(e => e.from === sel.id).map((e, i) => {
                const target = tree.nodes.find(n => n.id === e.to);
                return target ? <button key={i} class="chip" onClick={() => setSelId(target.id)}>{e.label ? `${e.label} → ` : '下一步：'}{store.bundles.core.treesRich?.[target.label] ? <Rich nodes={store.bundles.core.treesRich![target.label]} /> : target.label}</button> : null;
              })}
            </div>
          </div>
        )}
      </div>

      <div class="section-caption" style="margin-top:28px">全书体系脉络（SYS 章节主线）</div>
      <div class="seg chapter-pills">
        {store.bundles.core.sys.map((s, i) => <button key={i} class={i === sysIdx ? 'active' : ''} onClick={() => setSysIdx(i)}>第{i + 1}章</button>)}
      </div>
      {sys && (
        <div class="card" style="margin-top:12px">
          <h3>{sys.ch}</h3>
          <div class="plan-banner ok-banner" style="margin-top:10px"><b>主线：</b>{sys.lineAst ? <Rich nodes={sys.lineAst} /> : sys.line}</div>
          <div class="sys-layers">
            {sys.map.map((m, i) => (
              <div key={i} class="sys-layer-card">
                <b class="accent-text">{m.t}</b>
                <p style="font-size:13px;margin:6px 0 10px">{m.dAst ? <Rich nodes={m.dAst} /> : m.d}</p>
                <div style="display:flex;gap:5px;flex-wrap:wrap">
                  {m.s.map(si => kbCh?.secs[si] ? <button key={si} class="chip sm-chip" onClick={() => store.navigate('kb', { ch: sysIdx, sec: si })}>{kbCh.secs[si].t.slice(0, 12)}</button> : null)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
