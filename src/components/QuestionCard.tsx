import { useEffect, useState } from 'preact/hooks';
import type { QuestionItem } from '../types';
import { store } from '../store';
import { Rich } from './ui';
import { DIFF_NAMES, REASON_NAMES } from '../lib/utils';
import { recordHint, recordAttempt } from '../lib/progressStore';

export function QuestionCard({ q, mode = 'bank', extraTags = [], showAnswer = false, hideExamLink = false }: { q: QuestionItem; mode?: 'bank' | 'wrong'; extraTags?: string[]; showAnswer?: boolean; hideExamLink?: boolean }) {
  const [revealed, setRevealed] = useState(false);
  const answerVisible = revealed || showAnswer;
  const [selResult, setSelResult] = useState<{ ok: boolean; correctIndex: number; chosen: number } | null>(null);
  const [fillText, setFillText] = useState('');
  const [judgeResult, setJudgeResult] = useState<{ ok: boolean } | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(store.state?.notes?.[q.id] || '');
  const [altOpen, setAltOpen] = useState(false);
  // V5 三级提示：hintLevel 0=未解锁 1=思路 2=关键步骤 3=完整解答（作答后自动解锁 3）
  const [hintLevel, setHintLevel] = useState(0);

  useEffect(() => {
    setNoteDraft(store.state?.notes?.[q.id] || '');
    setRevealed(false); setSelResult(null); setJudgeResult(null); setFillText('');
    setHintLevel(0);
  }, [q.id]);
  const showHints = mode === 'bank' || mode === 'wrong';

  const rec = store.state.records[q.id];
  const isFav = store.state.fav.includes(q.id);
  const note = (store.state.notes[q.id] || '').trim();
  const reason = store.state.reasons[q.id]?.r;
  const wrongHit = store.state.wronghits[q.id] || 0;
  const correctIdx = q.type === 'choice' ? (typeof q.ans === 'number' ? q.ans : -1) : -1;
  const linkedExam = store.bundles.eb.exams.find(e => e.questions.some(qq => qq.id === q.id));
  const primaryResource = (q.resourceIds || [])[0];

  async function choose(idx: number) {
    try {
      const res = await store.act<any>('submitAnswer', { id: q.id, choice: idx, mode });
      setSelResult({ ok: !!res.ok, correctIndex: res.correctIndex, chosen: idx });
      setRevealed(true);
      setHintLevel(3);
      recordAttempt({ questionId: q.id, kp: q.kp || '', kpIds: q.kpIds || [], subject: q.subject || 'calculus', mode, isCorrect: !!res.ok, elapsedMs: null, hintLevel: Math.max(hintLevel, 0) }).catch(() => {});
      store.toast(res.ok ? '✓ 答对了' : (mode === 'wrong' ? '✗ 答错了，连对计数清零' : '✗ 答错了，已收入错题本'), res.ok ? 'ok' : 'err');
    } catch { /* store 已提示 */ }
  }

  async function submitFill() {
    if (!fillText.trim()) { store.toast('请先填写答案，或选择自评', 'info'); return; }
    try {
      const res = await store.act<any>('submitAnswer', { id: q.id, text: fillText.trim(), mode });
      setJudgeResult({ ok: !!res.ok });
      setRevealed(true);
      setHintLevel(3);
      recordAttempt({ questionId: q.id, kp: q.kp || '', kpIds: q.kpIds || [], subject: q.subject || 'calculus', mode, isCorrect: !!res.ok, elapsedMs: null, hintLevel }).catch(() => {});
      store.toast(res.ok ? '✓ 填空正确！' : '✗ 答案不一致，可对照解析', res.ok ? 'ok' : 'err');
    } catch {}
  }

  async function selfGrade(ok: boolean) {
    try {
      const res = await store.act<any>('submitAnswer', { id: q.id, ok, mode });
      setJudgeResult({ ok: !!res.ok });
      setRevealed(true);
      setHintLevel(3);
      recordAttempt({ questionId: q.id, kp: q.kp || '', kpIds: q.kpIds || [], subject: q.subject || 'calculus', mode, isCorrect: ok, elapsedMs: null, hintLevel }).catch(() => {});
      store.toast(ok ? '已记为答对' : '已记入错题，稍后再练', ok ? 'ok' : 'info');
    } catch {}
  }

  const correctLabel = () => {
    if (q.type === 'choice' && correctIdx >= 0) {
      return <span><b>{String.fromCharCode(65 + correctIdx)}</b>{q.optsAst[correctIdx] ? <>：<Rich nodes={q.optsAst[correctIdx]} /></> : null}</span>;
    }
    if (q.ansAst?.length) return <Rich nodes={q.ansAst} />;
    if (Array.isArray(q.ans)) return <span>{q.ans.join(' 或 ')}</span>;
    return q.ansText ? <span>{q.ansText}</span> : <span class="muted">见解析</span>;
  };

  return (
    <div class="q-card" data-qid={q.id}>
      <div class="q-top">
        <span class="q-id">#{q.id}</span>
        <span class="tag">{store.bundles.core.modName[q.topic] || q.topic || '综合'}</span>
        <span class="tag">{DIFF_NAMES[q.diff] || '中等'}</span>
        {q.kp && <span class="tag">{q.kp}</span>}
        {q.course === 's1' && <span class="tag s1">数一专属</span>}
        {q.src && q.src !== '原题库' && <span class="tag">{q.src}</span>}
        {q.inExams && q.inExams.length > 0 && <span class="tag accent-tag" title={`跨库同源标记（真题卷不重复删改）：亦见于 ${q.inExams.join('、')}`}>真题同源</span>}
        {extraTags.map((t, i) => <span key={i} class="tag purple">{t}</span>)}
        {mode === 'wrong' && <span class={`tag ${wrongHit > 0 ? 's1' : 's2'}`}>连对 {wrongHit}/2 次移出</span>}
        {rec && <span class={`tag ${rec.ok ? 's1' : 's2'}`} data-q-status={rec.ok ? 'done-correct' : 'done-wrong'}>{rec.ok ? '✓ 已做·对' : '✗ 已做·错'}</span>}
        {!rec && <span class="tag q-untried-tag" data-q-status="untried">未做</span>}
        <div class="q-top-actions">
          <button type="button" class={`icon-btn ${note || noteDraft ? 'accent' : ''}`} title="我的笔记" onClick={() => setNoteOpen(!noteOpen)}>记</button>
          <button type="button" class={`icon-btn ${isFav ? 'warn' : ''}`} title={isFav ? '取消收藏' : '收藏'} onClick={() => store.act('toggleFav', { id: q.id })}>
            {isFav ? '★' : '☆'}
          </button>
        </div>
      </div>

      <div class="q-text"><Rich nodes={q.qAst} /></div>

      {q.type === 'choice' && q.optsAst.length > 0 && (
        <div class="q-opts">
          {q.optsAst.map((o, i) => {
            let cls = 'q-opt';
            if (selResult) {
              if (i === selResult.correctIndex) cls += ' right';
              else if (i === selResult.chosen) cls += ' wrong';
            }
            return (
              <button type="button" key={i} class={cls} onClick={() => choose(i)}>
                <b class="opt-letter">{String.fromCharCode(65 + i)}</b>
                <span class="opt-body"><Rich nodes={o} /></span>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'fill' && (
        <div class="fill-row" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitFill(); } }}>
          <input class="input" value={fillText} placeholder="输入你的答案（如 1/2、0.5 或表达式）" onInput={e => setFillText((e.target as HTMLInputElement).value)} />
          <button type="button" class="btn primary" onClick={submitFill}>提交</button>
        </div>
      )}

      {noteOpen && (
        <div class="note-editor">
          <textarea class="textarea" rows={3} value={noteDraft} placeholder="记下这道题的思路、易错点或二刷提醒…" onInput={e => setNoteDraft((e.target as HTMLTextAreaElement).value)} />
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
            <button class="btn sm" onClick={() => { setNoteDraft(store.state.notes[q.id] || ''); setNoteOpen(false); }}>取消</button>
            <button class="btn sm primary" onClick={async () => { await store.act('setNote', { id: q.id, text: noteDraft.trim() }); setNoteOpen(false); store.toast('笔记已保存'); }}>保存笔记</button>
          </div>
        </div>
      )}
      {!noteOpen && note && <div class="my-note">{note}</div>}

      {showHints && q.hints && (
        <div class="q-hints" data-hints-for={q.id}>
          <button type="button" class={`btn sm ${hintLevel >= 1 ? 'primary' : ''}`} aria-expanded={hintLevel >= 1} onClick={() => { setHintLevel(l => Math.max(l, 1)); if (hintLevel < 1) recordHint(q.id, 1); }}>思路提示</button>
          <button type="button" class={`btn sm ${hintLevel >= 2 ? 'primary' : ''}`} disabled={hintLevel < 1} aria-expanded={hintLevel >= 2} onClick={() => { setHintLevel(l => Math.max(l, 2)); if (hintLevel < 2) recordHint(q.id, 2); }}>关键步骤</button>
          <button type="button" class={`btn sm ${hintLevel >= 3 ? 'primary' : ''}`} disabled={hintLevel < 2} onClick={() => { setHintLevel(3); setRevealed(true); recordHint(q.id, 3); }}>完整解答</button>
        </div>
      )}
      {showHints && q.hints && hintLevel >= 1 && (
        <div class="hint-box" data-hint-level="1"><b>思路提示：</b><Rich nodes={q.hints.l1} /></div>
      )}
      {showHints && q.hints && hintLevel >= 2 && (
        <div class="hint-box" data-hint-level="2"><b>关键步骤：</b><Rich nodes={q.hints.l2} /></div>
      )}

      <div class="q-actions">
        {!showAnswer && !showHints && <button type="button" class="btn sm" onClick={() => { setRevealed(!revealed); if (!revealed) recordHint(q.id, 3); }}>{revealed ? '收起答案' : '显示答案'}</button>}
        {q.type !== 'choice' && (
          <>
            <button type="button" class="btn sm" onClick={() => selfGrade(true)}>✓ 我答对了</button>
            <button type="button" class="btn sm" onClick={() => selfGrade(false)}>✗ 我答错了</button>
          </>
        )}
        {q.hasMulti && (
          <button type="button" class="btn sm purple-text" onClick={() => { setAltOpen(!altOpen); if (!revealed) setRevealed(true); }}>{altOpen ? '收起解法二' : '解法二'}</button>
        )}
        <button type="button" data-action="reason" class={`btn sm subtle ${reason ? 'has-reason' : ''}`} onClick={() => { const el = document.getElementById(`rp-${q.id}`); if (el) el.classList.toggle('open'); }}>{reason ? REASON_NAMES[reason] : '错因'}</button>
        {q.topic && <button type="button" class="btn sm subtle" data-action="goto-knowledge" onClick={() => {
          // V5.1：优先按题目 kpIds 找知识库中对应那一节，找不到再退回章节级 topic
          const kb: any[] = store.bundles.core.kb || [];
          const targetIds: string[] = q.kpIds || [];
          let hit: { ci: number; si: number } | null = null;
          for (let ci = 0; ci < kb.length && !hit; ci++) {
            const secs = kb[ci].secs || [];
            for (let si = 0; si < secs.length; si++) {
              const ids: string[] = secs[si].kpIds || [];
              if (ids.length && targetIds.length && ids.some((id: string) => targetIds.includes(id))) { hit = { ci, si }; break; }
            }
          }
          if (hit) store.navigate('kb', { ch: hit.ci, sec: hit.si, fromQ: q.id, subject: q.subject || 'calculus' });
          else store.navigate('kb', { topic: q.topic, fromQ: q.id, subject: q.subject || 'calculus' });
        }}>看这题的知识</button>}
        {primaryResource && <button type="button" class="btn sm subtle" onClick={() => store.navigate('resources', { resource: primaryResource, subject: q.subject || 'calculus' })}>来源资料{(q.resourceIds || []).length > 1 ? `（${q.resourceIds!.length}）` : ''}</button>}
        {!hideExamLink && linkedExam && <button type="button" class="btn sm subtle" onClick={() => store.navigate('exam', { exam: linkedExam.index, subject: linkedExam.subject || 'calculus' })}>同步真题</button>}
      </div>

      <div id={`rp-${q.id}`} class={`reason-pick ${judgeResult && !judgeResult.ok ? 'open' : ''}`}>
        <span class="rp-t">这次错在哪儿？</span>
        {Object.entries(REASON_NAMES).map(([k, label]) => (
          <button key={k} type="button" class={`chip ${reason === k ? 'on' : ''}`} onClick={() => store.act('setReason', { id: q.id, reason: reason === k ? '' : k })}>{label}</button>
        ))}
      </div>

      {answerVisible && (
        <div class="q-ans show">
          <div><b>答案：</b>{correctLabel()}{selResult && <span class={`ans-badge ${selResult.ok ? 'ok' : 'bad'}`}>{selResult.ok ? '回答正确' : '回答错误'}</span>}{judgeResult && !selResult && <span class={`ans-badge ${judgeResult.ok ? 'ok' : 'bad'}`}>{judgeResult.ok ? '自评：已掌握' : '自评：需巩固'}</span>}</div>
          <div style="margin-top:8px"><b>解析：</b><Rich nodes={q.expAst} /></div>
          {altOpen && q.hasMulti && store.bundles.qb.multiSolAst[q.id] && (
            <div class="alt-sol"><b class="purple-text">解法二</b><div style="margin-top:6px"><Rich nodes={store.bundles.qb.multiSolAst[q.id]} /></div></div>
          )}
        </div>
      )}
    </div>
  );
}
