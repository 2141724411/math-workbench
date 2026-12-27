import { useState } from 'preact/hooks';
import { MathTex } from './ui';

export interface SymbolInfo { tex: string; name: string; read: string; meaning: string }

/**
 * 「展开基础说明」：默认折叠，不打断进阶用户；展开时用 grid 行高过渡，避免布局跳动。
 */
export function SymbolHelp({ symbols, label = '展开基础说明' }: { symbols?: SymbolInfo[]; label?: string }) {
  const [open, setOpen] = useState(false);
  if (!symbols || !symbols.length) return null;
  return (
    <div class="sym-help">
      <button type="button" class="sym-toggle" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span class={`sym-arrow ${open ? 'open' : ''}`} aria-hidden="true">▸</span> {open ? '收起基础说明' : label}
      </button>
      <div class={`sym-panel ${open ? 'open' : ''}`} aria-hidden={!open}>
        <div class="sym-panel-inner">
          <table class="sym-table">
            <tbody>
              {symbols.map((s, i) => (
                <tr key={i}>
                  <td class="sym-tex"><MathTex tex={s.tex} /></td>
                  <td><b>{s.name}</b><div class="sym-read">读作：{s.read}</div><div class="sym-mean">{s.meaning}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
