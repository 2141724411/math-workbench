import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import katex from 'katex';
import type { Block, Inline } from '../types';
import { store, useStore } from '../store';
import { mediaUrl } from '../lib/utils';
import { ImageViewer } from './ImageViewer';

export function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    <div class="brand-logo" style={{ width: size, height: size, fontSize: size * 0.6 }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id="blg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#1A56DB" />
            <stop offset="100%" stop-color="#E84C88" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#blg)" />
        {/* 像素交叉积分符号（X2 灵感） */}
        <g fill="#fff">
          <rect x="36" y="12" width="8" height="6" />
          <rect x="30" y="18" width="8" height="6" />
          <rect x="24" y="24" width="8" height="6" />
          <rect x="18" y="30" width="8" height="6" />
          <rect x="18" y="36" width="8" height="6" />
          <rect x="12" y="42" width="8" height="6" />
          <rect x="18" y="12" width="8" height="6" />
          <rect x="24" y="18" width="8" height="6" />
          <rect x="36" y="30" width="8" height="6" />
          <rect x="30" y="36" width="8" height="6" />
          <rect x="36" y="36" width="8" height="6" />
          <rect x="42" y="42" width="8" height="6" />
          <rect x="38" y="46" width="8" height="6" />
        </g>
      </svg>
    </div>
  );
}

const ICON_PATHS: Record<string, ComponentChildren> = {
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 0 2 2h13v-4H6a2 2 0 0 0-2 2z"/></>,
  book2: <><path d="M12 6v15"/><path d="M4 4h6a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h6z"/></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  pen: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  paper: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/></>,
  map: <><path d="M9 3L3 6v15l6-3 6 3 6-3V3l-6 3z"/><path d="M9 3v15M15 6v15"/></>,
  cards: <><rect x="6" y="4" width="14" height="17" rx="2"/><path d="M6 8H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11"/></>,
  bookmark: <><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></>,
  tree: <><circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M12 8v5m0 0L5 16m7-3 7 3"/></>,
  heart: <><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68 1.65 1.65 0 0 0 10 3.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></>,
  moon: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>,
  search: <><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18"/>,
  close: <path d="M18 6L6 18M6 6l12 12"/>,
  share: <><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/></>,
  arrowLeft: <path d="M19 12H5M12 19l-7-7 7-7"/>,
  star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>,
  check: <path d="M20 6L9 17l-5-5"/>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
  play: <><circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/></>,
  spark: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></>,
  path: <><circle cx="5" cy="6" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 3M14 13l3 3"/></>
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {ICON_PATHS[name] || <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}

// KaTeX 渲染结果缓存（同一个公式在列表/切页时反复出现，避免重复解析）
const TEX_CACHE = new Map<string, string>();
const TEX_CACHE_MAX = 1500;
function renderTexCached(tex: string, display: boolean): string {
  const key = (display ? 'D:' : 'I:') + tex;
  const hit = TEX_CACHE.get(key);
  if (hit !== undefined) return hit;
  let html = '';
  try { html = katex.renderToString(tex, { throwOnError: false, strict: 'ignore', displayMode: display, trust: false }); } catch { html = ''; }
  if (TEX_CACHE.size >= TEX_CACHE_MAX) TEX_CACHE.delete(TEX_CACHE.keys().next().value as string);
  TEX_CACHE.set(key, html);
  return html;
}

export function MathTex({ tex, display = false, className = '' }: { tex: string; display?: boolean; className?: string }) {
  const enabled = store.state?.settings?.formulaOn !== false;
  const html = useMemo(() => {
    if (!enabled) return '';
    return renderTexCached(tex, !!display);
  }, [tex, display, enabled]);
  if (!enabled || !html) return <span class={`math-fallback ${className}`} data-tex={tex}>{tex}</span>;
  const Tag = display ? 'div' : 'span';
  return (
    <Tag
      class={`katex-host ${display ? 'katex-display-host' : ''} ${className}`}
      data-tex={tex}
      data-display={display ? '1' : '0'}
      // 唯一 innerHTML 边界：仅接收 katex.renderToString 的本地计算结果，输入已通过构建期严检
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// ---------------- 宋浩 750 题图（按分包懒加载） ----------------
// 网页版：public/sh750/packs/manifest.json 记录「题图路径 → 分包 JS」，按需插入 <script> 载入；
// 离线单文件版：构建时已把所有题图合并进 window.__SH750_PACKS__（key → data URI），这里第一步直接命中，不发起任何请求。
// 网页版：manifest.json 记录每个题图在哪个二进制分包（pack-XX.bin）及字节偏移/长度；按需 fetch 分包，
//         切片生成 Blob URL（不再用 base64 文本 JS，热铁盒会拒绝把 base64 当文本上传，且二进制体积小 1/3）。
type Sh750PackGlobal = Record<string, string>;
type Sh750ManifestEntry = { f: string; o: number; l: number };
type Sh750Manifest = Record<string, Sh750ManifestEntry>;
function sh750Packs(): Sh750PackGlobal {
  return ((window as any).__SH750_PACKS__ as Sh750PackGlobal) || {};
}
let sh750ManifestPromise: Promise<Sh750Manifest> | null = null;
const sh750PackPromises: Record<string, Promise<ArrayBuffer>> = {};
const sh750BlobUrls: Record<string, string> = {};
function loadSh750Manifest(): Promise<Sh750Manifest> {
  if (!sh750ManifestPromise) {
    const url = new URL('sh750/packs/manifest.json', document.baseURI).href;
    sh750ManifestPromise = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((j) => (j && j.files) || {})
      .catch((err) => { sh750ManifestPromise = null; throw err; });
  }
  return sh750ManifestPromise;
}
function loadSh750Pack(file: string): Promise<ArrayBuffer> {
  if (!sh750PackPromises[file]) {
    const url = new URL('sh750/packs/' + file, document.baseURI).href;
    sh750PackPromises[file] = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .catch((err) => { delete sh750PackPromises[file]; throw err; });
  }
  return sh750PackPromises[file];
}
async function resolveSh750Src(src: string): Promise<string> {
  const inline = sh750Packs()[src];
  if (inline) return inline;
  if (sh750BlobUrls[src]) return sh750BlobUrls[src];
  const files = await loadSh750Manifest();
  const ent = files[src];
  if (!ent || typeof ent !== 'object') throw new Error('manifest missing key');
  const buf = await loadSh750Pack(ent.f);
  if (ent.o < 0 || ent.l <= 0 || ent.o + ent.l > buf.byteLength) throw new Error('pack range invalid');
  const url = URL.createObjectURL(new Blob([buf.slice(ent.o, ent.o + ent.l)], { type: 'image/webp' }));
  sh750BlobUrls[src] = url;
  return url;
}

export function QuestionImage({ src, alt }: { src: string; alt?: string }) {
  const [uri, setUri] = useState<string>(() => sh750Packs()[src] || sh750BlobUrls[src] || '');
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    resolveSh750Src(src)
      .then((u) => { if (alive) setUri(u); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [src, tick]);
  const title = alt || '题目原图';
  if (failed) {
    return (
      <span class="q-img-box q-img-err">
        <span>题图加载失败</span>
        <button type="button" class="btn sm" onClick={() => setTick((t) => t + 1)}>重试</button>
      </span>
    );
  }
  if (!uri) return <span class="q-img-box q-img-loading" aria-label="题图加载中"><span>题图加载中…</span></span>;
  const open = () => store.openModal({
    title,
    xl: true,
    bodyClass: 'iv-modal-body',
    render: () => <ImageViewer items={[{ src: uri, title }]} initialIndex={0} defaultFit="width" />
  });
  return (
    <span class="q-img-wrap">
      <button type="button" class="q-img-btn" title="点击放大" onClick={open}>
        <img src={uri} alt={alt || ''} loading="lazy" />
      </button>
    </span>
  );
}

export function Rich({ nodes, className = '' }: { nodes: Inline[] | undefined; className?: string }) {
  if (!nodes || !nodes.length) return null;
  return (
    <span class={`rich ${className}`}>
      {nodes.map((n, i) => {
        if (n.t === 'text') {
          return <span key={i} style={{ fontWeight: n.b ? 600 : undefined, fontStyle: n.i ? 'italic' : undefined }}>{n.v}</span>;
        }
        if (n.t === 'math') return <MathTex key={i} tex={n.tex} display={n.display} />;
        if (n.t === 'link') return <a key={i} class="kb-link" href={n.href} target="_blank" rel="noopener noreferrer">{n.text}</a>;
        if (n.t === 'img') return <QuestionImage key={i} src={n.src} alt={n.alt} />;
        return <br key={i} />;
      })}
    </span>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div class="kb-blocks">
      {(blocks || []).map((b, i) => {
        if (b.t === 'p') return <p key={i} class="kb-p"><Rich nodes={b.c} /></p>;
        if (b.t === 'quote') return <blockquote key={i} class="kb-quote"><Rich nodes={b.c} /></blockquote>;
        if (b.t === 'h') return <h3 key={i} class="kb-h"><Rich nodes={b.c} /></h3>;
        if (b.t === 'ul' || b.t === 'ol') {
          const Tag = b.t;
          return <Tag key={i} class="kb-list">{b.items.map((it, j) => <li key={j}><Rich nodes={it} /></li>)}</Tag>;
        }
        if (b.t === 'fml') {
          const lines: Inline[][] = [];
          let cur: Inline[] = [];
          for (const n of b.c) { if (n.t === 'br') { if (cur.length) lines.push(cur); cur = []; } else cur.push(n); }
          if (cur.length) lines.push(cur);
          return <div key={i} class="kb-fml">{lines.map((ln, li) => <div key={li} class="kb-fml-line"><Rich nodes={ln} /></div>)}</div>;
        }
        if (b.t === 'ex') return <div key={i} class="kb-ex"><Rich nodes={b.c} /></div>;
        if (b.t === 'warn') return <div key={i} class="kb-warn"><Rich nodes={b.c} /></div>;
        if (b.t === 'insight') return <div key={i} class="kb-insight"><Rich nodes={b.c} /></div>;
        if (b.t === 'img') {
          const blk = b;
          return (
            <figure key={i} class="kb-figure">
              <button type="button" class="kb-figure-btn" onClick={() => store.openModal({
                title: blk.alt || '原书插图', xl: true, bodyClass: 'iv-modal-body',
                render: () => <ImageViewer items={[{ src: blk.src, title: blk.alt || '原书插图' }]} initialIndex={0} defaultFit="width" />
              })}><img src={mediaUrl(blk.src)} alt={blk.alt || ''} loading="lazy" /></button>
              {blk.alt ? <figcaption>{blk.alt}</figcaption> : null}
            </figure>
          );
        }
        if (b.t === 'table') {
          return (
            <div key={i} class="table-wrap">
              <table class="data-table">
                <tbody>{b.rows.map((r, ri) => (
                  <tr key={ri}>{r.map((c, ci) => ri === 0 ? <th key={ci}><Rich nodes={c} /></th> : <td key={ci}><Rich nodes={c} /></td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

export function StatRow({ items }: { items: { n: string | number; l: string; tone?: string }[] }) {
  return (
    <div class="stat-row">
      {items.map((it, i) => (
        <div key={i} class={`stat ${it.tone || ''}`}><div class="n">{it.n}</div><div class="l">{it.l}</div></div>
      ))}
    </div>
  );
}

export function Seg({ options, value, onChange, className = '' }: { options: { value: string | number; label: string }[]; value: string | number; onChange: (v: any) => void; className?: string }) {
  return (
    <div class={`seg ${className}`}>
      {options.map(o => <button key={String(o.value)} type="button" class={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Progress({ pct, tone = '' }: { pct: number; tone?: string }) {
  return <div class={`progress ${tone}`}><span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

export function ModalHost() {
  const s = useStore();
  useEffect(() => {
    if (!s.modal) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); s.closeModal(); } };
    window.addEventListener('keydown', fn, true);
    return () => window.removeEventListener('keydown', fn, true);
  }, [s.modal]);
  if (!s.modal) return null;
  return (
    <div class="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) s.closeModal(); }}>
      <div class={`modal-card ${s.modal.wide ? 'wide' : ''} ${s.modal.xl ? 'xl' : ''}`.trim()} role="dialog" aria-modal="true" aria-label={s.modal.title}>
        <div class="modal-head">
          <h3>{s.modal.title}</h3>
          <button class="icon-btn" onClick={() => s.closeModal()} aria-label="关闭弹窗"><Icon name="close" /></button>
        </div>
        <div class={`modal-body ${s.modal.bodyClass || ''}`.trim()}>{s.modal.render(() => s.closeModal())}</div>
      </div>
    </div>
  );
}

export function ToastHost() {
  const s = useStore();
  return (
    <div class="toast-host" aria-live="polite">
      {s.toasts.map(t => <div key={t.id} class={`toast ${t.kind}`}>{t.text}</div>)}
    </div>
  );
}
