import { useEffect, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { BrandLogo, Progress, Seg, StatRow } from '../components/ui';
import { copyText, mediaUrl, openExternal, todayLocalStr } from '../lib/utils';
import type { AppState, StatsResult } from '../types';
import { MobileInstallEntry } from '../components/MobileShell';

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
  ctx.strokeStyle = '#0288D1'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(120, 140, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#0288D1'; ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('∫', 120, 158); ctx.textAlign = 'left';
  ctx.font = 'bold 54px sans-serif'; ctx.fillStyle = '#102a43';
  ctx.fillText('因为热爱 · 所以数学', 200, 145);
  ctx.font = '28px sans-serif'; ctx.fillStyle = '#52667a';
  ctx.fillText('数学工作台 v4.5 · 学习战绩卡', 202, 198);

  ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(2,136,209,0.12)'; ctx.shadowBlur = 30;
  ctx.beginPath(); ctx.roundRect(80, 270, 920, 430, 28); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0288D1'; ctx.font = 'bold 88px sans-serif';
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
  ctx.fillStyle = '#0288D1'; ctx.fillRect(80, 1180, 920, 4);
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
          <p>数学工作台 · 由 <b>math developer（数学开发者）团队</b> 维护 · <b>v4.5（经典桌面 · 焕新手机端，功能基线 V5.2）</b></p>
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
          <div class="cc-title">✨ v4.5 双端焕新（功能完整继承 V5.2）</div>
          <ul class="compact-list">
            <li><b>桌面经典界面</b>：电脑访问 GitHub 在线网页回归 v4.4 分组侧栏，21 个功能入口一目了然；手机访问统一进入 <code>mobile.html</code> 专属手机壳</li>
            <li><b>一题一屏刷题</b>：题库只显示当前一题，底部「上一题 / 下一题」+ 题卡左右滑动切题，筛选区可折叠，先做题再找题</li>
            <li><b>像 App 一样用</b>：可安装到手机桌面（PWA 全屏、竖屏）、图文分流安装指引、离线可用、顶栏返回按钮与系统返回手势一致、底部四栏单手操作</li>
            <li><b>V5.1 衔接优化延续</b>：题库「全部 / 未做 / 已做 / 错题」页签、题目直达对应知识节、跨页返回恢复原筛选与位置</li>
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
      <button type="button" role="switch" aria-checked={on} class={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><span /></button>
    </div>
  );
}

export function SettingsView() {
  useStore();
  const s = store.state.settings;
  const [selfTest, setSelfTest] = useState<string>('');
  const [checking, setChecking] = useState(false);
  const migration = store.getMigrationReport();

  async function runSelfCheck() {
    setChecking(true);
    try {
      const t0 = performance.now();
      for (let i = 0; i < 50; i++) {
        await store.core.call('filterQuestions', { topic: 'limit', limit: 10 });
      }
      const dt = (performance.now() - t0) / 50;
      const meta = await store.core.meta();
      const st = await store.core.call('stats');
      setSelfTest(`PASS · ABI ${meta.abiVersion} · 题库索引 ${meta.questionCount} 题 · 50 次筛选平均 ${dt.toFixed(3)} ms/次 · 模块统计 ${st.moduleStats.length} 项`);
      store.toast('C++ 内核自检通过');
    } catch (e: any) {
      setSelfTest('FAIL · ' + e.message);
      store.toast('内核自检失败', 'err');
    } finally { setChecking(false); }
  }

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

  return (
    <div data-view-id="settings" class="view-section">
      <div class="page-head">
        <div><h1>设置与备份</h1><div class="sub">个性化与专注模式 · 数据持久化（IndexedDB + 本地镜像）· 备份导入导出</div></div>
      </div>

      <div class="settings-grid">
        <div class="card set-card wide-set">
          <h3>E时代通行证 · 账号</h3>
          <div class="oidc-status">
            {store.oidcStatus === 'authenticated' && store.oidcUser ? (
              <>
                已登录：<b>{store.oidcUser.name || store.oidcUser.email || 'E时代用户'}</b>
                <br />
                <span class="muted" style="font-size:12.5px">用户标识 sub：{store.oidcUser.sub}</span>
              </>
            ) : store.oidcStatus === 'checking' ? (
              <>正在确认登录状态…</>
            ) : store.oidcStatus === 'unavailable' ? (
              <>未检测到登录服务（本地离线内核仍可正常使用，登录为可选功能）。</>
            ) : (
              <>尚未登录。登录后可同步展示你的 E时代通行证身份；学习数据仍只保存在本机。</>
            )}
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
            {store.oidcStatus === 'authenticated' ? (
              <button class="btn sm" onClick={() => store.oidcLogout()}>退出登录</button>
            ) : (
              <button class="btn sm primary" onClick={() => store.startOidcLogin()}>使用 E时代通行证登录</button>
            )}
            <button class="btn sm" onClick={() => { store.refreshOidc(); store.toast('已刷新登录状态', 'info'); }}>刷新状态</button>            {store.cloudSupported && store.cloudLoggedIn && store.oidcStatus === 'authenticated' ? (
              <>
                <button class="btn sm primary" disabled={store.cloudBusy} onClick={() => { void store.cloudBackup(); }}>☁️ 云端备份</button>
                <button class="btn sm" disabled={store.cloudBusy} onClick={() => { void store.cloudRestore(); }}>⬇️ 从云端合并恢复</button>
                <button class="btn sm" onClick={() => { void store.syncProgressNow(); }}>⬆️ 立即同步学习记录</button>
              </>
            ) : null}
          {store.cloudSupported && (store.cloudLoggedIn || store.oidcStatus === 'authenticated') ? (
              <div class="muted" style="width:100%;font-size:12.5px;margin-top:4px">
                云端同步已连接{store.cloudLatestRev ? ` · 最新第 ${store.cloudLatestRev} 版` : '（还没有云端备份）'} · 自动保留最近 10 版
              </div>
            ) : store.cloudSupported ? (
              <div class="muted" style="width:100%;font-size:12.5px;margin-top:4px">云端备份可用：登录 E时代通行证 后，可把学习数据备份到云端服务器</div>
            ) : null}
          </div>
          <p class="muted" style="font-size:12.5px;line-height:1.7;margin-top:10px">
            登录由后端服务完成（Client Secret 不下发到浏览器）。未部署后端时，本功能自动隐藏为离线可用。
          </p>
        </div>

        <MobileInstallEntry />

        <div class="card set-card">
          <h3>外观与专注</h3>
          <div class="toggle-row">
            <div><div class="tr-l">主题外观</div><div class="tr-d">深色模式对 WebView 夜间阅读更友好</div></div>
            <Seg options={[{ value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }, { value: 'system', label: '跟随系统' }]} value={s.theme} onChange={v => store.setSetting('theme', v as any)} />
          </div>
          <Toggle label="纯净专注模式" desc="只保留知识库与题库练习，自动隐藏飘字并回到白名单视图" on={s.pure} onChange={v => store.setSetting('pure', v)} />
          <Toggle label="公式美化渲染" desc="使用 KaTeX 渲染所有 math 节点；关闭时显示公式文本" on={s.formulaOn} onChange={v => store.setSetting('formulaOn', v)} />
          <Toggle label="数学家名言飘字" desc="默认关闭，只有主动打开才会在页面背景轻微飘动" on={s.flyOn} onChange={v => store.setSetting('flyOn', v)} />
          <Toggle label="收起桌面侧栏" desc="在大屏上留出更多阅读宽度" on={s.sidebarCollapsed} onChange={v => store.setSetting('sidebarCollapsed', v)} />
          <div class="toggle-row">
            <div><div class="tr-l">全局字号缩放</div><div class="tr-d">当前 {Math.round(s.fontScale * 100)}%</div></div>
            <input type="range" min="0.85" max="1.3" step="0.05" value={s.fontScale} onChange={e => store.setSetting('fontScale', Number((e.target as HTMLInputElement).value))} />
          </div>
        </div>

        <div class="card set-card">
          <h3>学习计划参数</h3>
          <div class="field-row">
            <label>考研初试日期</label>
            <div style="display:flex;gap:8px">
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
          <div class="field-row">
            <label>当前持久化状态</label>
            <span class={`tag ${store.storageOk ? 's1' : 's2'}`}>{store.storageOk ? 'IndexedDB + 本地镜像正常' : 'IDB 写入异常（已用本地镜像）'}</span>
          </div>
          <div class="field-row">
            <label>内核与传输通道</label>
            <code style="font-size:12px">{store.core.transport} · ABI 40000</code>
          </div>
          <div class="field-row">
            <label>初始数据加载来源</label>
            <code style="font-size:12px">{store.loadSource}</code>
          </div>
          <div style="margin-top:12px"><button class="btn sm" onClick={runSelfCheck} disabled={checking}>{checking ? '自检中…' : '运行 C++ 内核自检'}</button></div>
          {selfTest && <div class="selftest-box">{selfTest}</div>}
        </div>

        <div class="card set-card wide-set">
          <h3>备份、恢复与旧版迁移</h3>
          <p class="muted" style="font-size:13px;line-height:1.7;margin-bottom:12px">
            所有学习数据保存在 IndexedDB（数据库 <code>math-workbench-v4</code>）与本地镜像键 <code>v2_*</code> / <code>v4_state_backup</code>。换设备或清理缓存前请先导出 JSON 备份。
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button class="btn primary" onClick={() => store.exportData()}>⬇ 导出完整 JSON 备份</button>
            <label class="btn file-label">⬆ 从 JSON 恢复<input type="file" accept=".json,application/json" style="display:none" onChange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; pickBackupFile(f); e.currentTarget.value = ''; }} /></label>
            {(window.MathCoreAndroid || typeof navigator.share === 'function') && (
              <button class="btn" onClick={async () => {
                const b = await store.core.call('exportBackup');
                const text = JSON.stringify(b);
                if (window.MathCoreAndroid?.shareText) window.MathCoreAndroid.shareText('数学工作台备份', text);
                else if (navigator.share) { try { await navigator.share({ title: '数学工作台备份', text }); } catch {} }
              }}>分享备份文本</button>
            )}
            <button class="btn" onClick={() => store.openIntro()}>查看新手引导与社群</button>
          </div>

          <div class="migration-box">
            <div class="card-label">旧版 v2 数据迁移报告</div>
            {migration ? (
              <div style="font-size:13px;line-height:1.8">
                <div>已迁移键数量：<b>{migration.migratedCount ?? '—'}</b> · 状态摘要：{migration.summary ? `做题 ${migration.summary.records} 条、错题 ${migration.summary.wrong} 题、收藏 ${migration.summary.fav} 题、掌握考点 ${migration.summary.mastered} 个、闪卡 ${migration.summary.fcCards} 张` : '（本次会话未触发新迁移）'}</div>
                {migration.warnings?.length > 0 && <div class="warn-text">警告：{migration.warnings.join('；')}</div>}
              </div>
            ) : <p class="muted" style="font-size:13px">当前没有未处理的旧版迁移记录（全新状态或已迁移完成）。原始 <code>v2_*</code> 键不会被删除。</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
