import { useEffect, useMemo, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { MathTex, Progress, Rich, Seg, StatRow } from '../components/ui';
import { QuestionCard } from '../components/QuestionCard';
import { LEVEL_NAMES, REASON_NAMES, mediaUrl } from '../lib/utils';
import type { FlashCard, QuestionItem } from '../types';

export function FlashView() {
  useStore();
  const deck = store.bundles.qb.flashDeck;
  const [group, setGroup] = useState<string>(store.viewParams.group || 'all');
  const groups = useMemo(() => Array.from(new Set(deck.map(c => c.group))), [deck]);
  const deckMap = useMemo(() => new Map(deck.map(c => [c.id, c])), [deck]);

  const [queue, setQueue] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  async function buildQueue(nextGroup: string) {
    const ids = deck.filter(c => nextGroup === 'all' || c.group === nextGroup).map(c => c.id);
    const res = await store.core.call<{ queue: string[] }>('buildFlashQueue', { ids });
    setQueue(res.queue); setPos(0); setShown(false); setSessionDone(false);
  }

  useEffect(() => { buildQueue(group); }, [group]);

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

  const scopedDeck = group === 'all' ? deck : deck.filter(c => c.group === group);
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
          <div class="fc-progress-text">队列第 {Math.min(pos + 1, queue.length)} / {queue.length} 张 · 当前等级：{LEVEL_NAMES[store.state.fc[curCard.id]?.lvl || 0]}</div>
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

  return (
    <div data-view-id="collection" class="view-section">
      <div class="page-head">
        <div><h1>错题 · 收藏</h1><div class="sub">错题本 {train ? '重练中（连对 2 次自动移出）' : '普通模式'} · 错因诊断与复习计划</div></div>
        <div class="page-head-actions">
          <Seg options={[{ value: 'wrong', label: `错题本（${store.state.wrong.length}）` }, { value: 'fav', label: `收藏夹（${store.state.fav.length}）` }]} value={tab} onChange={v => { setTab(v as any); setTrain(false); }} />
          {tab === 'wrong' && store.state.wrong.length > 0 && !train && <button class="btn primary sm" onClick={() => setTrain(true)}>🎯 错题重练（连对 2 次移出）</button>}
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
        {items.map(q => <QuestionCard key={q.id} q={q} mode={tab === 'wrong' ? 'wrong' : 'bank'} />)}
        {!items.length && <div class="card empty-box">{tab === 'wrong' ? '错题本是空的，继续保持！' : '还没有收藏题目，去题库点击 ☆ 收藏经典好题吧。'}</div>}
      </div>
    </div>
  );
}

function filterMapTree(node: { t: string; c?: any[] }, kw: string): any {
  if (!kw) return node;
  const kids = (node.c || []).map(k => filterMapTree(k, kw)).filter(Boolean);
  if (node.t.toLowerCase().includes(kw.toLowerCase()) || kids.length) return { ...node, c: kids };
  return null;
}

export function MapsView() {
  useStore();
  const mb = store.bundles.mb;
  const media = store.bundles.media;
  const [mode, setMode] = useState('map');
  const [mapIdx, setMapIdx] = useState(0);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({});
  const [kw, setKw] = useState('');
  const [docId, setDocId] = useState(mb.lectureDocs[0]?.id || '');
  const [shotGroup, setShotGroup] = useState('all');

  const lm = mb.lectureMaps[mapIdx];
  const filteredTree = lm ? filterMapTree(lm.tree, kw) : null;

  function renderNode(node: any, path: string, depth: number): any {
    const kids = node.c || [];
    const hasKids = kids.length > 0;
    const open = kw ? true : (openNodes[path] !== undefined ? openNodes[path] : depth < 2);
    return (
      <li key={path} class={`map-node depth-${Math.min(depth, 5)} ${hasKids ? 'has-kids' : 'leaf'}`}>
        <div class={`map-label ${hasKids ? 'branch' : ''}`} onClick={() => hasKids && setOpenNodes({ ...openNodes, [path]: !open })}>
          {hasKids && <span class="map-caret">{open ? '▾' : '▸'}</span>}
          {(() => { const txt = typeof node === 'string' ? node : node.t; const ast = mb.mindmapRich?.[txt]; return <span>{ast ? <Rich nodes={ast} /> : txt}</span>; })()}
        </div>
        {hasKids && open && <ul class="map-children">{kids.map((k: any, i: number) => renderNode(typeof k === 'string' ? { t: k } : k, `${path}-${i}`, depth + 1))}</ul>}
      </li>
    );
  }

  const shots = media.lectureShots.filter(s => shotGroup === 'all' || s.g === shotGroup);
  const shotGroups = Array.from(new Set(media.lectureShots.map(s => s.g)));
  const doc = mb.lectureDocs.find(d => d.id === docId) || mb.lectureDocs[0];

  function lightbox(shotIdx: number) {
    const render = (idx: number) => (
      <div class="lightbox-body">
        <img src={mediaUrl(shots[idx].src)} alt={shots[idx].g} />
        <div class="lightbox-bar">
          <button class="btn" disabled={idx <= 0} onClick={() => openAt(idx - 1)}>上一张</button>
          <span>{idx + 1} / {shots.length}</span>
          <button class="btn" disabled={idx >= shots.length - 1} onClick={() => openAt(idx + 1)}>下一张</button>
        </div>
      </div>
    );
    const openAt = (idx: number) => store.openModal({ title: `讲义原图 ${shots[idx].i} · ${shots[idx].g}`, wide: true, render: () => render(idx) });
    openAt(shotIdx);
  }

  return (
    <div data-view-id="maps" class="view-section">
      <div class="page-head">
        <div><h1>讲义导图</h1><div class="sub">思维导图 · 公式精编讲义 · 85 张讲义原图（独立 WebP）</div></div>
        <Seg options={[{ value: 'map', label: '思维导图' }, { value: 'docs', label: '讲义精编' }, { value: 'shots', label: `讲义原图(${media.lectureShots.length})` }, { value: 'netdisk', label: '网盘脑图' }]} value={mode} onChange={setMode} />
      </div>

      {mode === 'map' && (
        <div>
          <div class="seg wrap-seg" style="margin-bottom:12px">
            {mb.lectureMaps.map((m, i) => <button key={m.key} class={i === mapIdx ? 'active' : ''} onClick={() => { setMapIdx(i); setOpenNodes({}); setKw(''); }}>{m.title}</button>)}
          </div>
          {lm && (
            <div class="card map-card">
              <div class="toolbar-wrap" style="margin-bottom:8px">
                <input class="input search-input" placeholder="搜索导图节点…" value={kw} onInput={e => setKw((e.target as HTMLInputElement).value)} />
                <button class="btn sm" onClick={() => setOpenNodes({})}>默认层级</button>
                <span class="tag">{lm.tag}</span>
              </div>
              {filteredTree ? <ul class="map-tree root-tree">{renderNode(filteredTree, '0', 0)}</ul> : <div class="empty-box">未找到匹配节点</div>}
            </div>
          )}
        </div>
      )}

      {mode === 'docs' && doc && (
        <div>
          <div class="seg wrap-seg" style="margin-bottom:14px">
            {mb.lectureDocs.map(d => <button key={d.id} class={d.id === doc.id ? 'active' : ''} onClick={() => setDocId(d.id)}>{d.title.slice(0, 10)}</button>)}
          </div>
          <div class="card doc-card">
            <div class="doc-head"><h2>{doc.title}</h2><span class="tag accent-tag">{doc.tag}</span></div>
            <ol class="doc-items">{doc.items.map((it, i) => <li key={i}><Rich nodes={it} /></li>)}</ol>
          </div>
        </div>
      )}

      {mode === 'shots' && (
        <div>
          <div class="seg wrap-seg" style="margin-bottom:14px">
            <button class={shotGroup === 'all' ? 'active' : ''} onClick={() => setShotGroup('all')}>全部 ({media.lectureShots.length})</button>
            {shotGroups.map(g => <button key={g} class={shotGroup === g ? 'active' : ''} onClick={() => setShotGroup(g)}>{g}</button>)}
          </div>
          <div class="shots-grid">
            {shots.map((s, i) => (
              <figure key={s.i} class="card shot-card" onClick={() => lightbox(i)}>
                <img src={mediaUrl(s.src)} loading="lazy" alt={`讲义图 ${s.i}`} />
                <figcaption>#{s.i} · {s.g}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {mode === 'netdisk' && (
        <div class="card">
          <div class="card-label">网盘手写/讲义大纲文本（缩进层级）</div>
          <pre class="mindmap-text">{mb.netdiskMindmap}</pre>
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
  const nodeColor = (t: string) => t === 'root' ? '#0288D1' : t === 'cond' ? '#E84C88' : t === 'act' ? '#0d9488' : '#7c3aed';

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
        <div class="svg-scroll">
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
        </div>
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
