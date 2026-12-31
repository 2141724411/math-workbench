import { useMemo, useState } from 'preact/hooks';
import { useStore } from '../store';

/** 确定性伪随机（避免 store 重渲染时飘字位置跳动） */
function seededRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface FlyItem {
  text: string;
  by: string;
  top: string;
  fontSize: string;
  duration: string;
  delay: string;
  dirClass: string;
}

/** 全屏低透明度缓飘名言（开关 state.settings.flyOn） */
export function FlyQuotes() {
  const s = useStore();
  const flyOn = Boolean(s.state.settings.flyOn);
  const quotes = s.bundles.core.quotes || [];

  const items = useMemo<FlyItem[]>(() => {
    const shortFirst = [...quotes].sort((a, b) => a.q.length - b.q.length);
    const pool = quotes.length ? shortFirst : [];
    if (!pool.length) return [];
    const rand = seededRand(20260101);
    const count = Math.min(16, Math.max(10, Math.floor(pool.length * 0.6)));
    const bands = 16;
    const out: FlyItem[] = [];
    for (let i = 0; i < count; i++) {
      const q = pool[i % pool.length];
      const bandCenter = 7 + (i * 80) / bands;
      const top = Math.min(88, bandCenter + (rand() - 0.5) * 3.2);
      const dur = 44 + rand() * 26;
      // 黄金分割相位：打开开关瞬间即均匀分布在视口各处，无需等待屏幕外入场
      const phase = (i * 0.6180339887) % 1;
      const delay = -dur * phase;
      out.push({
        text: q.q,
        by: q.by,
        top: `${top.toFixed(2)}%`,
        fontSize: `${(12.5 + rand() * 2.2).toFixed(1)}px`,
        duration: `${dur.toFixed(1)}s`,
        delay: `${delay.toFixed(1)}s`,
        dirClass: i % 2 === 0 ? 'dir-ltr' : 'dir-rtl',
      });
    }
    return out;
  }, [quotes.length]);

  if (!flyOn || !items.length) return null;

  return (
    <div class="fly-quotes" aria-hidden="true" data-testid="fly-quotes">
      {items.map((it, i) => (
        <span
          key={i}
          class={it.dirClass}
          style={{ top: it.top, fontSize: it.fontSize, '--dur': it.duration, '--delay': it.delay } as any}
        >
          {it.text}<small>—— {it.by}</small>
        </span>
      ))}
    </div>
  );
}

/** 顶部名言条（开关 state.settings.quoteOn，可点击换一句） */
export function QuoteBanner() {
  const s = useStore();
  const quoteOn = Boolean(s.state.settings.quoteOn);
  const quotes = s.bundles.core.quotes || [];
  const [idx, setIdx] = useState(0);

  if (!quoteOn || !quotes.length) return null;
  const quote = quotes[idx % quotes.length];

  return (
    <div class="mw-quote-banner" data-testid="quote-banner">
      <div class="mq-body">
        <div class="mq-q">“{quote.q}”</div>
        <div class="mq-by">
          <span>—— {quote.by}</span>
          {quote.tag && <span class="mq-tag">{quote.tag}</span>}
        </div>
      </div>
      <button
        type="button"
        class="btn sm"
        data-testid="quote-next-btn"
        aria-label="换一句名言"
        onClick={() => setIdx(i => i + 1)}
      >换一句</button>
    </div>
  );
}
