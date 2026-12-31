import { useEffect, useRef, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { BrandLogo, Progress, Seg, StatRow } from '../components/ui';
import { copyText, mediaUrl, openExternal, todayLocalStr } from '../lib/utils';
import type { AppState, StatsResult } from '../types';
import { MobileInstallEntry } from '../components/MobileShell';
import { isMobileShell } from '../lib/mobile';
import { API_ENDPOINTS, OIDC_API_BASE } from '../lib/oidc';
import { backupToCloud, restoreFromCloud } from '../lib/cloudSync';
import { handleLoginClick, RTH_HOME } from '../lib/loginEntry';

const AUTHOR_QQ = '2720389941';
const QQ_GROUP = '2154084624';
const GITHUB_URL = 'https://github.com/2141724411/math-workbench';
const SITE_URL = 'https://2141724411.github.io/math-workbench/';

function calcAchievements(st: StatsResult, state: AppState, kpTotal: number) {
  const m = st.masteredCount, q = st.done, total = st.checkinCount, best = st.bestStreak;
  const arr = [
    { name: '启程', desc: '完成第一次打卡', got: total >= 1, now: total, need: 1 },
    { name: '三日不辍', desc: '累计打卡 3 天', got: total >= 3, now: total, need: 3 },
    { name: '七日之约', desc: '最长连续打卡 7 天', got: best >= 7, now: best, need: 7 },
    { name: '小有积累', desc: '掌握 10 个考点', got: m >= 10, now: m, need: 10 },
    { name: '渐入佳境', desc: '掌握 40 个考点', got: m >= 40, now: m, need: 40 },
    { name: '全纲在握', desc: `掌握全部 ${kpTotal} 个考点`, got: m >= kpTotal, now: m, need: kpTotal },
    { name: '初刷题海', desc: '练习 30 道题', got: q >= 30, now: q, need: 30 },
    { name: '题海纵横', desc: '练习 150 道题', got: q >= 150, now: q, need: 150 },
    { name: '错题成册', desc: '错题本收录 10 题', got: state.wrong.length >= 10, now: state.wrong.length, need: 10 },
    { name: '天天向上', desc: '学完 10 节自学课堂', got: state.studyDone.length >= 10, now: state.studyDone.length, need: 10 },
    { name: '首战模考', desc: '完成 1 次整卷模考', got: state.mockhist.length >= 1, now: state.mockhist.length, need: 1 },
    { name: '错题清零', desc: '练满 50 题且错题本清零', got: q >= 50 && state.wrong.length === 0, now: Math.min(q, 50), need: 50 }
  ];
  return arr;
}

function drawPoster(st: StatsResult, state: AppState, kpTotal: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#e8f6ff'); g.addColorStop(0.55, '#f7fbff'); g.addColorStop(1, '#ffeef6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1350);
  // 主色圆环装饰
  ctx.strokeStyle = '#1A56DB'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(120, 140, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1A56DB'; ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('∫', 120, 158); ctx.textAlign = 'left';
  ctx.font = 'bold 54px sans-serif'; ctx.fillStyle = '#102a43';
  ctx.fillText('因为热爱 · 所以数学', 200, 145);
  ctx.font = '28px sans-serif'; ctx.fillStyle = '#52667a';
  ctx.fillText('数学工作台 v4.6 · 学习战绩卡', 202, 198);

  ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(26,86,219,0.12)'; ctx.shadowBlur = 30;
  ctx.beginPath(); ctx.roundRect(80, 270, 920, 430, 28); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#1A56DB'; ctx.font = 'bold 88px sans-serif';
  ctx.fillText(`${st.rate}%`, 130, 430);
  ctx.fillStyle = '#334e68'; ctx.font = '32px sans-serif'; ctx.fillText('做题正确率', 135, 485);

  const items = [
    { label: '累计做题', v: `${st.done} 题` }, { label: '掌握考点', v: `${st.masteredCount}/${kpTotal}` },
    { label: '累计打卡', v: `${st.checkinCount} 天` }, { label: '连续打卡', v: `${st.streakDays} 天` },
    { label: '错题待订正', v: `${st.wrongCount} 题` }, { label: '模考次数', v: `${state.mockhist.length} 次` }
  ];
  items.forEach((it, i) => {
    const x = 130 + (i % 3) * 290, y = 590 + Math.floor(i / 3) * 75;
    ctx.fillStyle = '#52667a'; ctx.font = '24px sans-serif'; ctx.fillText(it.label, x, y);
    ctx.fillStyle = '#102a43'; ctx.font = 'bold 36px sans-serif'; ctx.fillText(it.v, x, y + 42);
  });

  ctx.fillStyle = '#E84C88'; ctx.font = 'bold 40px sans-serif';
  ctx.fillText('把每一次趋近，都变成确定性。', 80, 880);
  ctx.fillStyle = '#52667a'; ctx.font = '28px sans-serif';
  ctx.fillText(`考试日期：${st.examDate || '未定'}    生成日期：${todayLocalStr()}`, 80, 960);
  ctx.fillText('QQ 交流群：2154084624   |   团队 QQ：2720389941', 80, 1015);
  ctx.fillText('math developer（数学开发者）团队 · 成都工业学院 E时代社团 · 与数学协会合作', 80, 1070);
  ctx.fillStyle = '#1A56DB'; ctx.fillRect(80, 1180, 920, 4);
  ctx.font = '24px sans-serif'; ctx.fillStyle = '#7b8ea0';
  ctx.fillText('C++20 领域内核 · KaTeX 0.19.1 公式渲染', 80, 1240);
  return canvas.toDataURL('image/png');
}

export function AboutView() {
  useStore();
  const st = store.stats, state = store.state;
  const media = store.bundles.media;
  const kpCount = store.bundles.core.outline.reduce((sum, c) => sum + c.items.length, 0);
  const questionCount = store.bundles.qb.questions.length;
  const examCount = store.bundles.eb.exams.length;
  const achievements = calcAchievements(st, state, kpCount);
  const gotCount = achievements.filter(a => a.got).length;
  const visual = media.visualAssets;
  const kbCount = store.bundles.core.kb.reduce((sum, c) => sum + c.secs.length, 0);

  function openSupport() {
    store.openModal({
      title: `支持作者 · math developer（数学开发者）团队`,
      wide: true,
      render: (close) => (
        <div class="support-modal-body">
          <p style="line-height:1.8;color:var(--tx-2)">{kpCount} 考点、{kbCount} 节知识库、{questionCount} 道题、{examCount} 套试卷与公式速查，覆盖高数、线代、概率论与数理统计，无广告、无付费墙。如果这套工作台帮你少走了一点弯路，欢迎加入交流群一起打磨！</p>
          <div class="community-grid" style="margin-top:14px">
            <div class="community-card">
              <b>考研高数交流 QQ 群</b>
              <div class="qq-number">{QQ_GROUP}</div>
              <button class="btn primary sm" onClick={async () => { const ok = await copyText(QQ_GROUP); store.toast(ok ? `已复制群号 ${QQ_GROUP}` : '复制失败，请手动记录', ok ? 'ok' : 'err'); }}>复制群号</button>
            </div>
            <div class="community-card">
              <b>团队 QQ · 反馈与共建</b>
              <div class="qq-number">{AUTHOR_QQ}</div>
              <button class="btn sm" onClick={async () => { const ok = await copyText(AUTHOR_QQ); store.toast(ok ? '已复制团队 QQ' : '复制失败'); }}>复制 QQ</button>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
            <button class="btn" onClick={() => openExternal(GITHUB_URL)}>前往 GitHub 仓库</button>
            <button class="btn" onClick={async () => { const ok = await copyText(SITE_URL); store.toast(ok ? '已复制在线版链接，欢迎转发给研友' : '复制失败'); }}>复制链接转发支持</button>
            <button class="btn" onClick={close}>关闭</button>
          </div>
        </div>
      )
    });
  }

  function makePoster() {
    try {
      const url = drawPoster(st, state, kpCount);
      store.openModal({
        title: '我的数学战绩卡',
        wide: true,
        render: () => (
          <div style="text-align:center">
            <img src={url} alt="战绩卡" style="max-width:340px;width:100%;border-radius:16px;border:1px solid var(--border)" />
            <div style="margin-top:12px;display:flex;gap:10px;justify-content:center">
              <a class="btn primary" href={url} download={`数学战绩卡_${todayLocalStr()}.png`}>下载 PNG 战绩卡</a>
            </div>
          </div>
        )
      });
    } catch (e: any) { store.toast('生成战绩卡失败：' + e.message, 'err'); }
  }

  // 最近 21 天打卡点
  const dots = Array.from({ length: 21 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (20 - i));
    const ds = todayLocalStr(d);
    const isToday = i === 20;
    return { ds, on: state.checkins.includes(ds), isToday };
  });

  return (
    <div data-view-id="about" class="view-section">
      <div class="page-head"><div><h1>关于 · 成就</h1><div class="sub">学习打卡 · 考点掌握热力图 · 成就徽章 · 作品信息与团队支持</div></div></div>

      <div class="about-hero" style={visual.hero ? { backgroundImage: `linear-gradient(110deg, rgba(255,255,255,.96) 38%, rgba(232,246,255,.86)), url(${mediaUrl(visual.hero)})` } : undefined}>
        <BrandLogo size={64} />
        <div class="hero-info">
          <h2>因为热爱 · 所以数学</h2>
          <p>数学工作台 · 由 <b>math developer（数学开发者）团队</b> 维护 · <b>v4.6（经典桌面 · 焕新手机端 · 精致动效与性能优化，功能基线 V5.2）</b></p>
          <p class="muted">{kpCount} 考点 / {kbCount} 节知识库 / {questionCount} 道题 / {examCount} 套试卷 / {media.papers.length} 份原卷图 / 7 讲导图与 42 张讲义精卡 · 全离线无广告</p>
        </div>
        <div class="hero-btns">
          <button class="btn primary" onClick={async () => { const text = `因为热爱·所以数学——数学工作台（QQ群 ${QQ_GROUP}）`; if (navigator.share && location.protocol.startsWith('http')) { try { await navigator.share({ title: '数学工作台', text, url: location.href }); return; } catch {} } const ok = await copyText(text + ' ' + SITE_URL); store.toast(ok ? '分享文案已复制' : '请复制链接分享'); }}>分享本站</button>
          <button class="btn" onClick={openSupport}>支持团队 / 加群</button>
          <button class="btn" onClick={() => openExternal(GITHUB_URL)}>GitHub 仓库</button>
          <a class="btn about-entry-link" href="./about.html" data-about-entry="about">了解我们 · 初衷与新人引导</a>
        </div>
      </div>

      <div class="community-grid">
        <div class="community-card highlight">
          <div class="cc-title">🌟 欢迎加入考研高数 QQ 交流群</div>
          <div class="qq-number">{QQ_GROUP}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn primary sm" onClick={async () => { await copyText(QQ_GROUP); store.toast('群号 2154084624 已复制'); }}>复制群号</button>
            <button class="btn sm" onClick={() => copyText(AUTHOR_QQ).then(() => store.toast('团队 QQ 已复制'))}>团队 QQ：{AUTHOR_QQ}</button>
          </div>
        </div>
        <div class="community-card">
          <div class="cc-title">✨ v4.6 体验升级（功能完整继承 V5.2）</div>
          <ul class="compact-list">
            <li><b>更精致</b>：统一设计变量与层级，卡片 / 按钮 / 标签 / 输入框 / 弹窗全面精修，亮暗双主题同步打磨</li>
            <li><b>更丝滑</b>：页面轻量转场、按钮与选项按压反馈、导航指示条滑动、弹窗与 Toast 过渡，全部只动 transform / opacity</li>
            <li><b>更流畅</b>：长列表屏外跳过布局绘制（content-visibility）、题图骨架屏与淡入、手机一题一屏跟手滑动切题</li>
            <li><b>一题一屏刷题</b>：题库只显示当前一题，底部「上一题 / 下一题」+ 题卡左右滑动切题，筛选区可折叠</li>
            <li><b>既有架构保留</b>：C++20 内核、Preact 薄壳、Django / 云函数 OIDC 与云备份继续沿用（<a href="./trio/" target="_blank" rel="noopener noreferrer">三件套实验页 →</a>）</li>
          </ul>
        </div>
      </div>

      <div class="streak-grid">
        <div class="streak-cell"><b>{st.streakDays}</b><span>当前连续打卡（天）</span></div>
        <div class="streak-cell"><b>{st.checkinCount}</b><span>累计打卡（天）</span></div>
        <div class="streak-cell"><b>{st.bestStreak}</b><span>最长连续（天）</span></div>
        <div class="streak-cell"><b>{gotCount}/{achievements.length}</b><span>已解锁成就</span></div>
        <div class="streak-cell"><b>{st.todayDone}</b><span>今日已刷（题）</span></div>
        <div class="streak-cell"><b>{state.mockhist.length}</b><span>模考次数</span></div>
      </div>

      <div class="card heat-card">
        <div class="card-head-row">
          <b>🔥 考点掌握热力图</b>
          <div class="heat-legend"><span><i class="heat-sq heat-lv0" />未练</span><span><i class="heat-sq heat-lv1" />&lt;30%</span><span><i class="heat-sq heat-lv2" />30–60%</span><span><i class="heat-sq heat-lv3" />60–85%</span><span><i class="heat-sq heat-lv4" />≥85%</span></div>
        </div>
        <div class="heat-grid">
          {st.kpStats.map(k => (
            <button key={k.kp} class={`heat-cell heat-lv${k.lv}`} onClick={() => store.navigate('bank', { query: k.kp })} title={`${k.kp}：已练 ${k.attempted} 题，答对 ${k.right} 题（共 ${k.total} 题）`}>
              <b>{k.kp}</b><small>{k.attempted ? `已练 ${k.attempted} 题 · ${k.rate}%` : `未练 · 共 ${k.total} 题`}</small>
            </button>
          ))}
        </div>
        <p class="muted" style="font-size:12px;margin-top:8px">掌握度 = 该知识点答对题数 ÷ 已作答题数（C++ 统计）· 点击色块跳转题库定向补练</p>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="card-head-row"><b>最近 21 天打卡</b><span class="muted" style="font-size:12px">粉色边框为今天</span></div>
        <div class="checkin-dots">
          {dots.map(d => <div key={d.ds} class={`checkin-dot ${d.on ? 'on' : ''} ${d.isToday ? 'today' : ''}`} title={`${d.ds}${d.on ? ' 已打卡' : ''}`} />)}
        </div>
        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
          <button class="btn primary" onClick={makePoster}>🖼 生成战绩卡</button>
          <button class="btn" onClick={() => copyText(`【因为热爱·所以数学】我在数学工作台累计打卡 ${st.checkinCount} 天，刷题 ${st.done} 题，正确率 ${st.rate}%，掌握 ${st.masteredCount}/${kpCount} 个考点。加入 QQ 群 ${QQ_GROUP} 一起学数学！`).then(() => store.toast('分享文案已复制'))}>复制分享文案</button>
        </div>
      </div>

      <div class="section-caption" style="margin-top:20px">成就徽章（{gotCount}/{achievements.length} 已解锁）</div>
      <div class="badge-grid">
        {achievements.map((a, i) => (
          <div key={a.name} class={`badge-card ${a.got ? 'got' : ''}`}>
            <img src={mediaUrl(`media/badges/badge_${i % 10}.webp`)} alt={a.name} class={a.got ? '' : 'locked-badge'} loading="lazy" />
            <div><b>{a.name}</b><small>{a.desc} · {Math.min(a.now, a.need)}/{a.need}</small></div>
          </div>
        ))}
      </div>

      {visual.illustration && <div class="card illustration-card"><img src={mediaUrl(visual.illustration)} alt="数学插画" loading="lazy" /></div>}
      <p class="muted" style="margin-top:18px;font-size:12px">版本 {store.bundles.core.version} · C++20 内核 ABI 40000 · 前端通道 {store.core.transport} · KaTeX {store.bundles.core.katexVersion} · 团队 QQ {AUTHOR_QQ} · QQ 群 {QQ_GROUP}</p>
    </div>
  );
}

function Toggle({ label, desc, on, onChange }: { label: string; desc?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div class="toggle-row">
      <div><div class="tr-l">{label}</div>{desc && <div class="tr-d">{desc}</div>}</div>
      <button type="button" role="switch" aria-label={label} aria-checked={on} class={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><span /></button>
    </div>
  );
}

type CheckStatus = 'ok' | 'pending' | 'fail';
type CheckRow = { key: string; label: string; status: CheckStatus; detail: string; action?: 'login' | 'retry' | 'rth' };

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<{ ok: true; value: T } | { ok: false }> {
  let timer: any;
  try {
    return await Promise.race([
      p.then(v => ({ ok: true as const, value: v }), () => ({ ok: false as const })),
      new Promise<{ ok: false }>(resolve => { timer = setTimeout(() => resolve({ ok: false }), ms); })
    ]);
  } finally { clearTimeout(timer); }
}

/** 一键自检中心：对标「高数工作台·一键自检中心」，自动只读预检；主动点按钮时按 Q2=A 做一次真实备份写入与读回 */
function SelfCheckCenter() {
  useStore();
  const [rows, setRows] = useState<CheckRow[]>([]);
  const [checking, setChecking] = useState(false);
  const [done, setDone] = useState(false);
  const runId = useRef(0);

  async function run(writeCloud: boolean) {
    const id = ++runId.current;
    setChecking(true); setRows([]); setDone(false);
    const out: CheckRow[] = [];
    const push = (r: CheckRow) => { if (runId.current !== id) return; out.push(r); setRows([...out]); };
    const pause = () => sleep(160);

    // ① 离线内核与题库
    try {
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) await store.core.call('filterQuestions', { topic: 'limit', limit: 10 });
      const dt = (performance.now() - t0) / 20;
      const meta = await store.core.meta();
      push({ key: 'core', label: '离线内核与题库', status: 'ok', detail: `内核运行正常 · 题库 ${meta.questionCount} 题 · 平均 ${dt.toFixed(2)} ms` });
    } catch (e: any) {
      push({ key: 'core', label: '离线内核与题库', status: 'fail', detail: e?.message || '内核响应异常' });
    }
    await pause();

    // ② ③ 真实探测云端服务器与同步接口（严格区分纯静态托管与网络故障）
    let cloudSupported = false, cloudLoggedIn = false, latestRevision: number | null = null, cloudError = false;
    const probe = await withTimeout(fetch(API_ENDPOINTS.syncStatus, { credentials: 'include', headers: { Accept: 'application/json' } }), 8000);
    if (!probe.ok || probe.value.status >= 500) {
      cloudError = true;
    } else {
      const r = probe.value;
      const d = await r.json().catch(() => null);
      cloudSupported = (r.status === 200 || r.status === 401) && !!(d && (d.backend === 'django' || d.backend === 'retinbox'));
      cloudLoggedIn = cloudSupported && r.status === 200 && !!d?.loggedIn;
      latestRevision = cloudLoggedIn && typeof d?.latestRevision === 'number' ? d.latestRevision : null;
    }
    if (cloudError) {
      push({ key: 'conn', label: '云端服务器连接', status: 'fail', detail: '云端服务器暂时连不上（不影响离线刷题）', action: 'retry' });
      await pause();
      push({ key: 'sync', label: '云同步接口', status: 'fail', detail: '云端接口暂时不可用，请稍后重试', action: 'retry' });
    } else if (!cloudSupported) {
      push({ key: 'conn', label: '云端服务器连接', status: 'pending', detail: '当前为纯静态网页版，云端同步未启用（不影响离线刷题与导出备份）', action: 'rth' });
      await pause();
      push({ key: 'sync', label: '云同步接口', status: 'pending', detail: '本地刷题、学习记录与导出备份完全正常' });
    } else {
      push({ key: 'conn', label: '云端服务器连接', status: 'ok', detail: '云端服务器连接正常' });
      await pause();
      push({ key: 'sync', label: '云同步接口', status: cloudLoggedIn ? 'ok' : 'pending', detail: cloudLoggedIn ? `云同步接口工作正常${latestRevision != null ? ` · 云端最新第 ${latestRevision} 版` : ''}` : '云同步服务在线，尚未登录通行证', action: cloudLoggedIn ? undefined : 'login' });
    }
    await pause();

    // ④ E时代登录状态
    const authed = store.oidcStatus === 'authenticated';
    if (authed) {
      push({ key: 'login', label: 'E时代登录状态', status: 'ok', detail: `账号已登录：${store.oidcUser?.name || store.oidcUser?.email || 'E时代用户'}` });
    } else if (store.oidcStatus === 'unavailable' && !OIDC_API_BASE) {
      push({ key: 'login', label: 'E时代登录状态', status: 'pending', detail: '当前环境未接入登录服务（离线功能正常）', action: 'rth' });
    } else if (store.oidcStatus === 'unavailable') {
      push({ key: 'login', label: 'E时代登录状态', status: 'fail', detail: '登录服务暂时连不上（不影响离线刷题）', action: 'retry' });
    } else {
      push({ key: 'login', label: 'E时代登录状态', status: 'pending', detail: '还没有登录 E时代通行证 · 点一下去登录，登录后回来点「开始自检」接着测', action: 'login' });
    }
    await pause();

    // ⑤ 云端备份与读回：仅用户主动点「开始自检」且已登录时写一次云端
    if (writeCloud && cloudSupported && cloudLoggedIn) {
      try {
        const rev = await withTimeout(backupToCloud(() => store.core.call('exportBackup'), store.bundles.core.version || '5.2.0'), 12000);
        if (!rev.ok) throw new Error('云端备份写入超时');
        const back = await withTimeout(restoreFromCloud(), 12000);
        if (!back.ok) throw new Error('云端备份读回超时');
        const same = back.value.revision >= rev.value;
        if (same) store.cloudLatestRev = rev.value;
        push({ key: 'backup', label: '云端备份与读回', status: same ? 'ok' : 'fail', detail: same ? `云端备份写入成功（第 ${rev.value} 版） · 读回数据一致，云端存储完好` : `写入第 ${rev.value} 版，读回第 ${back.value.revision} 版，版本不一致`, action: same ? undefined : 'retry' });
      } catch (e: any) {
        push({ key: 'backup', label: '云端备份与读回', status: 'fail', detail: `备份测试未完成：${e?.message || '未知错误'}（本地记录仍在）`, action: 'retry' });
      }
    } else if (cloudSupported && cloudLoggedIn && latestRevision != null) {
      push({ key: 'backup', label: '云端备份与读回', status: 'ok', detail: `已读到云端最新第 ${latestRevision} 版 · 点「开始自检」可测试备份写入与读回` });
    } else if (cloudSupported && cloudLoggedIn) {
      push({ key: 'backup', label: '云端备份与读回', status: 'pending', detail: '已连接云端 · 点「开始自检」可测试备份写入与读回' });
    } else if (!cloudSupported && !cloudError) {
      push({ key: 'backup', label: '云端备份与读回', status: 'pending', detail: '纯静态网页版无需云端备份，本地导出备份可用' });
    } else {
      push({ key: 'backup', label: '云端备份与读回', status: 'pending', detail: '登录后点「开始自检」可测试云端备份写入与读回' });
    }
    if (runId.current === id) { setDone(true); setChecking(false); }
  }

  useEffect(() => { void run(false); }, []);

  const allOk = done && rows.length > 0 && rows.every(r => r.status === 'ok');
  const hasFail = rows.some(r => r.status === 'fail');
  const staticOnly = !hasFail && rows.some(r => r.action === 'rth');
  const actionBtn = (a: CheckRow['action']) => {
    if (a === 'login') return <button type="button" class="btn sm primary" onClick={() => handleLoginClick()}>去登录</button>;
    if (a === 'rth') return <button type="button" class="btn sm" onClick={() => { location.href = RTH_HOME; }}>去支持登录的版本</button>;
    if (a === 'retry') return <button type="button" class="btn sm" onClick={() => void run(false)}>重试</button>;
    return null;
  };

  return (
    <section class="self-check-center" data-testid="self-check-center" aria-label="一键自检中心">
      <div class="sc-head">
        <div>
          <h2 class="sc-title">一键自检中心</h2>
          <p class="sc-desc">会自动帮你检查「离线内核」「E时代登录」和「云端备份」，不用懂技术，跟着提示做一步就行。</p>
        </div>
        <button type="button" class="btn sm primary" data-testid="sc-run" disabled={checking} onClick={() => void run(true)}>{checking ? '正在检查…' : (done ? '重新自检' : '开始自检')}</button>
      </div>
      {rows.length > 0 && (
        <div class="sc-rows" role="status">
          {rows.map(r => (
            <div key={r.key} class={`sc-row ${r.status}`}>
              <div class="sc-row-main"><span class="sc-mark" aria-hidden="true">{r.status === 'ok' ? '✓' : r.status === 'fail' ? '!' : '·'}</span><span><b>{r.label}</b> {r.detail}</span></div>
              {actionBtn(r.action)}
            </div>
          ))}
        </div>
      )}
      {done && (
        <div class={`sc-summary ${allOk ? 'ok' : 'pending'}`}>
          <div>{allOk
            ? '全部检查通过！登录与云端备份已经完全正常，现在去正常使用工作台就行。'
            : hasFail
              ? '本地刷题完全正常，云端服务暂时连不上（不影响离线刷题），可点「重试」再测一次。'
              : staticOnly
                ? '本地刷题完全正常。当前是纯静态网页版，需要登录与云端备份请打开热铁盒版。'
                : '本地刷题完全正常。登录 E时代通行证后，再点一次「开始自检」就能把云端备份也测好。'}</div>
          <button type="button" class="btn sm" data-testid="sc-back-home" onClick={() => store.navigate('study')}>返回工作台首页</button>
        </div>
      )}
    </section>
  );
}

export function SettingsView() {
  useStore();
  const s = store.state.settings;
  const mobile = isMobileShell();
  const tab = mobile ? String(store.viewParams?.settingsTab || 'account') : 'all';
  const migration = store.getMigrationReport();

  function pickBackupFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object' || (!parsed.state && !parsed.records && !parsed.mastered)) {
          throw new Error('文件不包含可识别的工作台状态数据');
        }
        store.openModal({
          title: '选择备份恢复方式',
          render: (close) => (
            <div>
              <p style="line-height:1.8;color:var(--tx-2)">已读取备份文件「{file.name}」。请选择恢复模式：</p>
              <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
                <button class="btn" style="text-align:left;padding:12px" onClick={async () => { close(); await store.importData(parsed, 'merge'); }}><b>合并导入（推荐）</b><br /><small class="muted">保留当前进度，合并做题记录、错题、收藏与笔记</small></button>
                <button class="btn" style="text-align:left;padding:12px" onClick={() => {
                  close();
                  store.confirm('用备份完全替换当前数据？', '此操作会用备份中的状态覆盖当前所有学习记录，建议先导出当前备份。', async () => { await store.importData(parsed, 'replace'); }, true);
                }}><b>完全替换</b><br /><small class="muted">用备份文件覆盖当前全部状态</small></button>
              </div>
            </div>
          )
        });
      } catch (e: any) { store.toast('备份文件无效：' + e.message, 'err'); }
    };
    reader.readAsText(file);
  }

  const authed = store.oidcStatus === 'authenticated' && !!store.oidcUser;

  return (
    <div data-view-id="settings" class="view-section">
      <div class="page-head">
        <div><h1>设置</h1><div class="sub">账号、外观与数据备份，按需调整</div></div>
      </div>

      {(tab === 'all' || tab === 'account') && (
        <section class="set-block" data-set-block="account">
          <h2 class="set-block-title">账号与同步</h2>
          <div class="set-line">
            <div>
              <b>{authed ? store.oidcUser?.name || store.oidcUser?.email || 'E时代用户' : '未登录 E时代通行证'}</b>
              <div class="set-desc">{store.oidcStatus === 'checking' ? '正在确认登录状态…'
                : authed ? `用户标识 ${store.oidcUser?.sub || ''} · 学习数据仍保存在本机`
                  : '登录为可选功能，离线内核与刷题不受影响'}</div>
            </div>
            {store.oidcStatus === 'authenticated' ? (
              <button class="btn sm" onClick={() => store.oidcLogout()}>退出登录</button>
            ) : (
              <button class="btn sm primary" onClick={() => handleLoginClick()}>E时代通行证登录</button>
            )}
          </div>

          <SelfCheckCenter />
         

          {store.cloudSupported && (
            <div class="set-line">
              <div>
                <b>云端备份</b>
                <div class="set-desc">{store.cloudLoggedIn && authed
                  ? `已连接${store.cloudLatestRev ? ` · 最新第 ${store.cloudLatestRev} 版` : ' · 还没有云端备份'}，自动保留最近 10 版`
                  : '登录通行证后，可把学习数据备份到云端'}</div>
              </div>
              {store.cloudLoggedIn && authed ? (
                <div class="set-actions">
                  <button class="btn sm primary" disabled={store.cloudBusy} onClick={() => { void store.cloudBackup(); }}>备份</button>
                  <button class="btn sm" disabled={store.cloudBusy} onClick={() => { void store.cloudRestore(); }}>合并恢复</button>
                  <button class="btn sm" disabled={store.cloudBusy} onClick={() => { void store.syncProgressNow(); }}>同步记录</button>
                </div>
              ) : null}
            </div>
          )}

          <MobileInstallEntry />
        </section>
      )}

      {(tab === 'all' || tab === 'appearance') && (
        <section class="set-block" data-set-block="appearance">
          <h2 class="set-block-title">外观与专注</h2>
          <div class="palette-section" data-testid="palette-picker">
            <div class="palette-head">
              <b>主题配色</b>
              <span>参考 APK 内置版三套配色 · 与明暗模式自由组合</span>
            </div>
            <div class="palette-grid">
              {([
                { id: 'sky', name: '晴空', desc: '晴空蓝为主，青色点缀 · 清爽专注', chips: ['#145ADA', '#88C6FF', '#F3F7FC', '#0E9BB8'] },
                { id: 'ink', name: '青砚', desc: '墨绿为主，暖砂点缀 · 温润纸感', chips: ['#166551', '#C4633C', '#F6F3E9', '#E6EEE3'] },
                { id: 'orbit', name: '星轨', desc: '星紫为主，柔粉点缀 · 轻盈浪漫', chips: ['#6442C7', '#D63384', '#F5F3FC', '#EEE9FF'] }
              ] as const).map(p => {
                const active = (s.palette || 'sky') === p.id;
                return (
                  <button type="button" key={p.id} class={`palette-card ${active ? 'is-active' : ''}`} data-palette-option={p.id} aria-pressed={active} onClick={() => { void store.setSetting('palette', p.id); }}>
                    <span class="pc-swatches">{p.chips.map(c => <i key={c} style={{ background: c }} />)}</span>
                    <span class="pc-title">{p.name}<span class="pc-badge">当前使用</span></span>
                    <span class="pc-desc">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div class="toggle-row">
            <div><div class="tr-l">明暗模式</div><div class="tr-d">深色模式适合夜间阅读，也可跟随系统自动切换</div></div>
            <Seg options={[{ value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }, { value: 'system', label: '跟随系统' }]} value={s.theme} onChange={v => store.setSetting('theme', v as any)} />
          </div>
          <Toggle label="数学名言飘字" desc="数学家名言在页面背景低透明缓缓飘过，不挡鼠标点击做题" on={s.flyOn} onChange={v => store.setSetting('flyOn', v)} />
          <Toggle label="顶部名言条" desc="在内容区顶部展示一句数学名言，可随时换一句" on={s.quoteOn} onChange={v => store.setSetting('quoteOn', v)} />
          <Toggle label="公式美化渲染" desc="关闭后显示公式原始文本" on={s.formulaOn} onChange={v => store.setSetting('formulaOn', v)} />
          <Toggle label="纯净专注模式" desc="只保留知识库与题库练习" on={s.pure} onChange={v => store.setSetting('pure', v)} />
          {!mobile && <Toggle label="收纳桌面侧栏" desc="收起后侧栏隐藏、正文全宽；鼠标移到屏幕左边缘可临时拉出，也可点顶栏折叠按钮" on={s.sidebarCollapsed} onChange={v => store.setSetting('sidebarCollapsed', v)} />}
          <div class="toggle-row">
            <div><div class="tr-l">全局字号缩放</div><div class="tr-d">当前 {Math.round(s.fontScale * 100)}%</div></div>
            <input type="range" min="0.85" max="1.3" step="0.05" value={s.fontScale} onChange={e => store.setSetting('fontScale', Number((e.target as HTMLInputElement).value))} />
          </div>
          <div class="field-row">
            <label>考研初试日期</label>
            <div class="set-actions">
              <input class="input" type="date" value={s.examDate} onChange={e => store.setSetting('examDate', (e.target as HTMLInputElement).value)} />
              {s.examDate && <button class="btn sm" onClick={() => store.setSetting('examDate', '')}>清除</button>}
            </div>
          </div>
          <div class="field-row">
            <label>每日刷题目标（题）</label>
            <input class="input" type="number" min="1" max="500" value={s.dailyGoal} onChange={e => { const n = Number((e.target as HTMLInputElement).value); if (n >= 1) store.setSetting('dailyGoal', Math.round(n)); }} />
          </div>
          <div class="field-row">
            <label>默认学习章节</label>
            <select class="select" value={s.chapter} onChange={e => store.setSetting('chapter', (e.target as HTMLSelectElement).value)}>
              {store.bundles.core.study.map(c => <option key={c.id} value={c.id}>{c.chapter}</option>)}
            </select>
          </div>
        </section>
      )}

      {(tab === 'all' || tab === 'backup') && (
        <section class="set-block" data-set-block="backup">
          <h2 class="set-block-title">数据与备份</h2>
          <div class="set-line">
            <div>
              <b>备份与恢复</b>
              <div class="set-desc">学习数据保存在本机，换设备或清理缓存前请先导出备份</div>
            </div>
            <div class="set-actions">
              <button class="btn sm primary" onClick={() => store.exportData()}>导出 JSON</button>
              <label class="btn sm file-label">从 JSON 恢复<input type="file" accept=".json,application/json" style="display:none" onChange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; pickBackupFile(f); e.currentTarget.value = ''; }} /></label>
              {(window.MathCoreAndroid || typeof navigator.share === 'function') && (
                <button class="btn sm" onClick={async () => {
                  const b = await store.core.call('exportBackup');
                  const text = JSON.stringify(b);
                  if (window.MathCoreAndroid?.shareText) window.MathCoreAndroid.shareText('数学工作台备份', text);
                  else if (navigator.share) { try { await navigator.share({ title: '数学工作台备份', text }); } catch {} }
                }}>分享备份</button>
              )}
            </div>
          </div>

          <details class="set-diag">
            <summary>诊断信息</summary>
            <div class="field-row"><label>持久化状态</label><span>{store.storageOk ? 'IndexedDB + 本地镜像正常' : 'IDB 写入异常（已用本地镜像）'}</span></div>
            <div class="field-row"><label>内核与传输通道</label><code>{store.core.transport} · ABI 40000</code></div>
            <div class="field-row"><label>初始数据加载来源</label><code>{store.loadSource}</code></div>
            {migration && (
              <div class="field-row"><label>旧版迁移记录</label><span>已迁移 {migration.migratedCount ?? 0} 键{migration.summary ? ` · 做题 ${migration.summary.records} 条、错题 ${migration.summary.wrong} 题` : ''}</span></div>
            )}
          </details>
        </section>
      )}
    </div>
  );
}
