// 构建期专用：把未包裹 $...$ 的裸数学片段（LaTeX 命令、Unicode 上下标/希腊字母、斜杠分式、ASCII 关系式）
// 识别并规范为可通过 KaTeX throwOnError 编译的 TeX。绝不在浏览器运行时做正则猜替换。
import katex from 'katex';

const SUP_MAP = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  'ⁿ': 'n', 'ⁱ': 'i', 'ᵃ': 'a', 'ᵇ': 'b', 'ᶜ': 'c', 'ᵈ': 'd', 'ᵉ': 'e', 'ᶠ': 'f', 'ᵍ': 'g', 'ʰ': 'h',
  'ʲ': 'j', 'ᵏ': 'k', 'ˡ': 'l', 'ᵐ': 'm', 'ᵒ': 'o', 'ᵖ': 'p', 'ʳ': 'r', 'ˢ': 's', 'ᵗ': 't', 'ᵘ': 'u',
  'ᵛ': 'v', 'ʷ': 'w', 'ˣ': 'x', 'ʸ': 'y', 'ᶻ': 'z', 'ᵕ': '', '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
  'ᵅ': '\\alpha', 'ᵝ': '\\beta', 'ᵞ': '\\gamma', 'ᵟ': '\\delta', 'ᵋ': '\\epsilon', 'ᶿ': '\\theta', 'ᵠ': '\\phi', 'ᵡ': '\\chi',
  'ⁿ': 'n', 'ʼ': "'"
};
const SUB_MAP = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n', 'ₒ': 'o',
  'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
  'ᵦ': '\\beta', 'ᵧ': '\\gamma', 'ᵨ': '\\rho', 'ᵩ': '\\varphi', 'ᵪ': '\\chi'
};

const SUP_RE = '[' + Object.keys(SUP_MAP).filter(k => k.length === 1).map(c => c.replace(/[-\\\]]/g, '\\$&')).join('') + ']';
const SUB_RE = '[' + Object.keys(SUB_MAP).filter(k => k.length === 1).map(c => c.replace(/[-\\\]]/g, '\\$&')).join('') + ']';
const SUP_GLOBAL = new RegExp(SUP_RE + '+', 'g');
const SUB_GLOBAL = new RegExp(SUB_RE + '+', 'g');

const GREEK = {
  'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ', 'ε': '\\epsilon ', 'ζ': '\\zeta ', 'η': '\\eta ',
  'θ': '\\theta ', 'ϑ': '\\vartheta ', 'ι': '\\iota ', 'κ': '\\kappa ', 'λ': '\\lambda ', 'μ': '\\mu ', 'ν': '\\nu ',
  'ξ': '\\xi ', 'π': '\\pi ', 'ρ': '\\rho ', 'σ': '\\sigma ', 'τ': '\\tau ', 'υ': '\\upsilon ', 'φ': '\\varphi ', 'ϕ': '\\phi ',
  'χ': '\\chi ', 'ψ': '\\psi ', 'ω': '\\omega ',
  'Α': 'A', 'Β': 'B', 'Γ': '\\Gamma ', 'Δ': '\\Delta ', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Θ': '\\Theta ', 'Ι': 'I',
  'Κ': 'K', 'Λ': '\\Lambda ', 'Μ': 'M', 'Ν': 'N', 'Ξ': '\\Xi ', 'Ο': 'O', 'Π': '\\Pi ', 'Ρ': 'P', 'Σ': '\\Sigma ', 
  'Τ': 'T', 'Υ': '\\Upsilon ', 'Φ': '\\Phi ', 'Χ': 'X', 'Ψ': '\\Psi ', 'Ω': '\\Omega '
};

const SYMBOLS = {
  '∞': '\\infty ', '∫': '\\int ', '∑': '\\sum ', '∏': '\\prod ', '∮': '\\oint ', '∂': '\\partial ',
  '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '≡': '\\equiv ', '∼': '\\sim ', '~': '\\sim ',
  '→': '\\to ', '⇒': '\\Rightarrow ', '⟹': '\\Rightarrow ', '⇔': '\\Leftrightarrow ', '⟺': '\\Leftrightarrow ',
  '↔': '\\leftrightarrow ', '⇌': '\\rightleftharpoons ', '∈': '\\in ', '∋': '\\ni ', '∅': '\\varnothing ',
  '∩': '\\cap ', '∪': '\\cup ', '⊂': '\\subset ', '⊆': '\\subseteq ', '⊃': '\\supset ', '⊇': '\\supseteq ',
  '⊥': '\\perp ', '∥': '\\parallel ', '∠': '\\angle ', '⊕': '\\oplus ', '⊗': '\\otimes ', '∙': '\\cdot ', '∘': '\\circ ',
  '±': '\\pm ', '∓': '\\mp ', '·': '\\cdot ', '×': '\\times ', '÷': '\\div ', '−': '-',
  '…': '\\cdots ', '⋯': '\\cdots '
};

const FUNC_WORDS = [
  'arcsin', 'arccos', 'arctan', 'arccot', 'sinh', 'cosh', 'tanh', 'coth',
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'ln', 'log', 'exp', 'max', 'min', 'inf', 'sup', 'lim'
];
// 倒序由长到短防止 arctan 被 tan 截断
const FUNC_RE = new RegExp('(?<![A-Za-z\\\\])(' + FUNC_WORDS.join('|') + ')(?![A-Za-z])', 'g');

function mapSup(str) {
  return [...str].map(c => SUP_MAP[c] ?? '').join('').replace(/\\([a-zA-Z]+) /g, '\\$1');
}
function mapSub(str) {
  return [...str].map(c => SUB_MAP[c] ?? '').join('').replace(/\\([a-zA-Z]+) /g, '\\$1');
}

function isCjk(ch) {
  const c = ch.codePointAt(0);
  return (c >= 0x2E80 && c <= 0x9FFF) || (c >= 0xF900 && c <= 0xFAFF) ||
         (c >= 0x3000 && c <= 0x303F) || (c >= 0xFF00 && c <= 0xFF65) ||
         (c >= 0x3400 && c <= 0x4DBF);
}

// 候选数学片段允许的字符白名单（其余字符视为中文/文本边界）
function isMathChar(ch) {
  if (!ch) return false;
  if (isCjk(ch)) return false;
  if (/[A-Za-z0-9]/.test(ch)) return true;
  if (ch === ' ') return true;
  if ('+-*/=<>^_()[]{}|,;:!.%\'\\'.includes(ch)) return true;
  if (SUP_MAP[ch] !== undefined || SUB_MAP[ch] !== undefined) return true;
  if (GREEK[ch]) return true;
  if (SYMBOLS[ch]) return true;
  if (ch === '√' || ch === '′' || ch === '″') return true;
  if (ch === ' ') return true;
  return false;
}

function hasStrongMathSignal(run) {
  const s = run.trim();
  if (!s) return false;
  if (/https?:|www\.|\.com\b|\.org\b|\.cn\b|\.html\b|\.json\b/i.test(s) && !s.includes('\\frac')) return false;
  if (/<[a-zA-Z/]|\bclass\s*=|\bstyle\s*=|\bhref\s*=/.test(s)) return false;
  if (/(?:given|true|false|null)/.test(s)) return false;
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(s)) return false;
  if (new RegExp('\\\\[a-zA-Z]{2,}').test(s)) return true;
  if (/\^|_/.test(s)) return true;
  if (new RegExp(SUP_RE + '|' + SUB_RE).test(s)) return true;
  if (/[√∫∑∏∂]/.test(s)) return true;
  if (/[=<>≤≥≠≈]/.test(s)) return true;
  if ((s.includes('~') || s.includes('∼')) && /[A-Za-z0-9α-ωΑ-Ω]/.test(s)) return true;
  if (/[→⇒⟹⇔⟺↔]/.test(s) && /[A-Za-z0-9]|[α-ωΑ-Ω]/.test(s)) return true;
  // 斜杠分式：斜杠两侧均有非空白字符，排除纯英文单词短语（and/or 之类），但放行变量比 dy/dx、y/x、sin x/cos x
  const sl = s.indexOf('/');
  if (sl > 0 && sl < s.length - 1 && /\S\s*\//.test(s) && /\/\s*\S/.test(s)) {
    const isWordPair = /^[A-Za-z]+\s*\/\s*[A-Za-z]+$/.test(s);
    const mathVarPair = /^(d[a-z]|[a-z])\s*\/\s*([a-z]{1,2})$/i.test(s) && !/^(or|to|in|on|at|by|of|an|as|is|it|no|so|if|do|go|up)\s*\//i.test(s) && !/\s*\/\s*(or|to|in|on|at|by|of|an|as|is|it|no|so|if|do|go|up)$/i.test(s);
    const hasFuncOrSub = /sin|cos|tan|ln|log|lim|exp|pi|\\frac|[0-9]/.test(s);
    if (!isWordPair || mathVarPair || hasFuncOrSub) return true;
  }
  if (/^[α-ωΑ-Ω\s+±\-0-9()]*$/.test(s) && /[α-ωΑ-Ω]/.test(s)) return true;
  return false;
}

// 工具：提取从 index 开始的平衡括号内容（open 为 ( 或 { 或 [）
function extractBalanced(str, start) {
  const open = str[start];
  const close = open === '(' ? ')' : open === '{' ? '}' : ']';
  let depth = 0;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') { i++; continue; }
    if (str[i] === open) depth++;
    else if (str[i] === close) {
      depth--;
      if (depth === 0) return { inner: str.slice(start + 1, i), end: i + 1 };
    }
  }
  return null;
}

function convertRoots(s) {
  // 先处理带上下标根指数的根号：ⁿ√(...) / ⁿ√x
  s = s.replace(new RegExp('(' + SUP_RE + '+)√', 'g'), (_, sup) => `\\sqrt[${mapSup(sup)}]`);
  // 再处理普通 √
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '\\' && s.slice(i, i + 7) === '\\sqrt[') {
      // 已转换的根号：保留命令+可选参数，并处理紧随的括号/花括号参数
      out += '\\sqrt[';
      i += 6;
      continue;
    }
    if (s[i] === '√') {
      let j = i + 1;
      while (s[j] === ' ') j++;
      if (s[j] === '(') {
        const b = extractBalanced(s, j);
        if (b) { out += `\\sqrt{${b.inner}}`; i = b.end; continue; }
      } else if (s[j] === '{') {
        const b = extractBalanced(s, j);
        if (b) { out += `\\sqrt{${b.inner}}`; i = b.end; continue; }
      } else {
        // 裸根号参数：变量/数字/希腊字母序列 + 可能的 Unicode 上下标
        const m = /^[A-Za-z0-9παβγθλμπα-ωΑ-Ω]+/.exec(s.slice(j));
        const supMatch = m ? new RegExp('^' + SUP_RE + '+').exec(s.slice(j + m[0].length)) : null;
        if (m) {
          const base = m[0];
          const sup = supMatch ? `^{${mapSup(supMatch[0])}}` : '';
          out += `\\sqrt{${base}${sup}}`;
          i = j + m[0].length + (supMatch ? supMatch[0].length : 0);
          continue;
        }
      }
    }
    out += s[i];
    i++;
  }
  // 若 \sqrt[n] 后紧跟 (...) 或单字母，包成 \sqrt[n]{...}
  let finalS = '';
  i = 0;
  while (i < out.length) {
    if (out.startsWith('\\sqrt[', i)) {
      const closeIdx = out.indexOf(']', i);
      if (closeIdx !== -1) {
        const head = out.slice(i, closeIdx + 1);
        let j = closeIdx + 1;
        while (out[j] === ' ') j++;
        if (out[j] === '(') {
          const b = extractBalanced(out, j);
          if (b) { finalS += `${head}{${b.inner}}`; i = b.end; continue; }
        } else if (out[j] === '{') {
          i = closeIdx + 1;
          finalS += head;
          continue;
        } else {
          const m = /^[A-Za-z0-9]/.exec(out.slice(j));
          if (m) { finalS += `${head}{${m[0]}}`; i = j + 1; continue; }
        }
        finalS += head; i = closeIdx + 1; continue;
      }
    }
    finalS += out[i]; i++;
  }
  return finalS;
}

function normalizeScripts(s) {
  s = s.replace(SUP_GLOBAL, m => `^{${mapSup(m)}}`);
  s = s.replace(SUB_GLOBAL, m => `_{${mapSub(m)}}`);
  for (let pass = 0; pass < 3; pass++) {
    let out = '';
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if ((ch === '^' || ch === '_') && s[i + 1] !== '{') {
        let j = i + 1;
        while (s[j] === ' ') j++;
        if (s[j] === '(') {
          const b = extractBalanced(s, j);
          if (b) { out += `${ch}{${b.inner}}`; i = b.end; continue; }
        }
        if (s[j] === '\\') {
          const cm = /^\\[a-zA-Z]+/.exec(s.slice(j));
          if (cm) { out += `${ch}{${cm[0]}}`; i = j + cm[0].length; continue; }
          // ^\ 之类非法转义：原样保留，让外层 KaTeX 判定回退
          out += ch; i++; continue;
        }
        if (s[j] === '-') {
          const nm = /^-\d+/.exec(s.slice(j));
          if (nm) { out += `${ch}{${nm[0]}}`; i = j + nm[0].length; continue; }
        }
        const c2 = s[j];
        if (c2 && !'+,;=(){}[]/^ '.includes(c2)) { out += `${ch}{${c2}}`; i = j + 1; continue; }
      }
      out += ch;
      i++;
    }
    s = out;
  }
  return s;
}

// ---------------- LaTeX 分式折叠（把 a/b 转为 \\frac{a}{b}，中文与复杂运算不越界） ----------------
function tokenizeTex(s) {
  const tokens = [];
  let i = 0;
  const push = (kind, str, extra) => tokens.push({ kind, str, ...(extra || {}) });
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ') {
      let j = i; while (s[j] === ' ') j++;
      push('space', ' ');
      i = j; continue;
    }
    if (ch === '/' && s[i - 1] !== '\\') { push('slash', '/'); i++; continue; }
    if (ch === '(' || ch === '{' || ch === '[') {
      const b = extractBalanced(s, i);
      if (b) {
        const innerFolded = foldFractions(b.inner);
        if (ch === '(') push('p', `(${innerFolded})`, { inner: innerFolded });
        else if (ch === '{') push('g', `{${innerFolded}}`, { inner: innerFolded });
        else push('b', `[${innerFolded}]`, { inner: innerFolded });
        i = b.end; continue;
      }
    }
    if (ch === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
      if (m) {
        let cmd = m[0];
        i += cmd.length;
        const cmdName = m[1];
        if (['frac', 'dfrac', 'tfrac', 'binom', 'sqrt', 'text', 'mathrm', 'mathbf'].includes(cmdName)) {
          if (cmdName === 'sqrt' && s[i] === '[') {
            const b = extractBalanced(s, i);
            if (b) { cmd += `[${foldFractions(b.inner)}]`; i = b.end; }
          }
          const args = cmdName === 'frac' || cmdName === 'dfrac' || cmdName === 'tfrac' || cmdName === 'binom' ? 2 : 1;
          for (let a = 0; a < args; a++) {
            while (s[i] === ' ') i++;
            if (s[i] === '{') {
              const b = extractBalanced(s, i);
              if (b) { cmd += `{${foldFractions(b.inner)}}`; i = b.end; }
            }
          }
        }
        push('cmd', cmd);
        continue;
      }
    }
    // 组合上/下标花括号与导数撇号，紧跟前一个 token 组成同一原子
    if ((ch === '^' || ch === '_') && tokens.length && tokens[tokens.length - 1].kind !== 'space') {
      let suffix = ch;
      i++;
      if (s[i] === '{') {
        const b = extractBalanced(s, i);
        if (b) { suffix += `{${foldFractions(b.inner)}}`; i = b.end; }
      } else if (s[i]) { suffix += s[i]; i++; }
      // 若前后还有配对的 _ 或 ^，一并吸收
      const next = tokens[tokens.length - 1];
      next.str += suffix;
      continue;
    }
    if ((ch === '\'' || ch === '!') && tokens.length && tokens[tokens.length - 1].kind !== 'space') {
      tokens[tokens.length - 1].str += ch;
      i++; continue;
    }
    push('ch', ch);
    i++;
  }

  // 合并紧邻的原子：连续单字母成标识符；函数/变量紧邻括号成复合因子（如 g(y)、f(x)）
  const merged = [];
  for (const t of tokens) {
    const prev = merged[merged.length - 1];
    if (t.kind === 'ch' && /[A-Za-z]/.test(t.str) && prev && ((prev.kind === 'ch' && /[A-Za-z]/.test(prev.str)) || prev.isIdent)) {
      prev.str += t.str;
      prev.isIdent = true;
      continue;
    }
    if ((t.kind === 'p' || t.kind === 'b') && prev && prev.kind !== 'p' && prev.kind !== 'b' && (prev.isIdent || prev.kind === 'ch' && /[A-Za-z0-9]/.test(prev.str) || (prev.kind === 'cmd' && !/^\\(lim|int|iint|iiint|oint|sum|prod)(?![A-Za-z])/.test(prev.str)))) {
      prev.str += t.str;
      prev.isIdent = false;
      continue;
    }
    // 紧邻的下标后缀（如 u_{n}）前是字母标识符时已在 ch 分支合并？上面 t.kind==='ch' 的 '_' 分支已附加到 prev.str
    merged.push({ ...t });
  }
  return merged;
}

const BINARY_OPS = new Set(['+', '-', '=', '<', '>', ',', ';', ':']);

function isSpace(t) { return t && t.kind === 'space'; }

function foldFractions(s) {
  let tokens = tokenizeTex(s);
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 50) {
    changed = false;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].kind !== 'slash') continue;
      // 左因子
      let l = i - 1;
      while (l >= 0 && isSpace(tokens[l])) l--;
      if (l < 0) continue;
      const lt = tokens[l];
      if (lt.kind === 'slash' || (lt.kind === 'ch' && BINARY_OPS.has(lt.str))) continue;
      let leftStart = l;
      // 若 l 前面跳过空白是 \sin 等函数命令（且不是 \lim 等极限/求和命令），把函数名一起放进分子
      const FUNC_CMDS = /^(\\sin|\\cos|\\tan|\\cot|\\sec|\\csc|\\ln|\\log|\\arcsin|\\arccos|\\arctan|\\sinh|\\cosh)$/;
      let k = l - 1;
      while (k >= 0 && isSpace(tokens[k])) k--;
      if (k >= 0 && tokens[k].kind === 'cmd' && FUNC_CMDS.test(tokens[k].str)) leftStart = k;

      // 右因子
      let r = i + 1;
      while (r < tokens.length && isSpace(tokens[r])) r++;
      if (r >= tokens.length) continue;
      const rt = tokens[r];
      if (rt.kind === 'slash' || (rt.kind === 'ch' && BINARY_OPS.has(rt.str))) continue;
      let numStr = leftStart === l && (lt.kind === 'p' || lt.kind === 'g') ? lt.inner : tokens.slice(leftStart, l + 1).map(t => t.str).join('');
      let denStr = rt.kind === 'p' || rt.kind === 'g' ? rt.inner : rt.str;
      numStr = numStr.trim();
      denStr = denStr.trim();
      if (!numStr || !denStr) continue;
      const fracTok = { kind: 'cmd', str: `\\frac{${numStr}}{${denStr}}` };
      tokens.splice(leftStart, r - leftStart + 1, fracTok);
      changed = true;
      break;
    }
  }
  return tokens.map(t => t.str).join('');
}


function replaceLimParens(input) {
  let s = input;
  for (let guard = 0; guard < 20; guard++) {
    const m = /(?<![A-Za-z\\])lim\s*\(/.exec(s);
    if (!m) break;
    const openIdx = s.indexOf('(', m.index);
    const b = extractBalanced(s, openIdx);
    if (!b) break;
    s = s.slice(0, m.index) + `\\lim_{${b.inner}}` + s.slice(b.end);
  }
  return s;
}

export function normalizeLatexFull(rawInput) {
  let s = String(rawInput || '').trim();
  // 填空横线 ______ 转为 KaTeX 下划线框
  s = s.replace(/_{2,}/g, ' \\underline{\\qquad} ');
  // Σ(n=0→∞) 或 ∑(n=1→∞) 形式转为带上下限的求和
  s = s.replace(/[Σ∑]\s*\(([^()]+?)→([^()]+?)\)/g, '\\sum_{$1}^{$2} ');
  // Pcosα / Qsinβ 这类大写系数直接紧跟三角函数名
  s = s.replace(/(?<=[A-Z])(cos|sin|tan)(?![A-Za-z])/g, '\\$1 ');
  // arcsinx / arcsin y 这类函数与变量间无空格
  s = s.replace(/(?<![A-Za-z\\])(arcsin|arccos|arctan)(?=[xy](?![A-Za-z]))/g, '\\$1 ');
  // 首尾孤立标点剥离
  s = s.replace(/^[,:;]+/, '').replace(/[,;:]+$/, '');
  s = replaceLimParens(s);
  s = s.replace(/′/g, "'").replace(/″/g, "''");
  s = s.replace(/=>/g, ' ⇒ ').replace(/<=>/g, ' ⇔ ').replace(/->/g, ' → ');
  // 连续点号 ... 转为 \cdots
  s = s.replace(/\.\.\./g, '…');
  s = convertRoots(s);
  const protectedBlocks = [];
  s = s.replace(/\\(?:operatorname|text)\{[^{}]*\}/g, (m) => {
    const idx = protectedBlocks.push(m) - 1;
    return `\\xbox${idx}`;
  });
  s = s.replace(FUNC_RE, (_, fn) => fn === 'arccot' ? '\\operatorname{arccot} ' : `\\${fn} `);

  // ASCII 上下标加花括号（先处理一次让 e^(...) 等在 Unicode 替换后也能合并）
  s = normalizeScripts(s);
  s = s.replace(/(?<![_{])Σ(?=\s*[A-Za-z_{])/g, '∑');
  // 希腊字母与数学符号
  for (const [ch, tex] of Object.entries(GREEK)) s = s.split(ch).join(tex);
  for (const [ch, tex] of Object.entries(SYMBOLS)) s = s.split(ch).join(tex);
  // 再做一次上下标规整，确保 ^\alpha 等写法带花括号
  s = s.replace(/\^\s*(\\[a-zA-Z]+)\s*/g, '^{\\$1}').replace(/_\s*(\\[a-zA-Z]+)\s*/g, '_{\\$1}');
  s = normalizeScripts(s);
  // \int 上下限之间空格清理（KaTeX 不要求，但输出整洁）
  s = s.replace(/\\int\s+/g, '\\int ').replace(/\s+\^/g, '^').replace(/\s+_/g, '_');
  // 折叠斜杠分式
  s = foldFractions(s);
  // 若表达式以孤立下标 _{ 开头（原题省略积分号），补 \int 使其成为合法积分式
  s = s.replace(/^_{/, '\\int _{');
  s = s.replace(/\\xbox(\d+)/g, (_, n) => protectedBlocks[Number(n)]);
  s = s.replace(/[ \t]{2,}/g, ' ').trim();
  return s;
}

function katexOk(tex) {
  try {
    katex.renderToString(tex, { throwOnError: true, strict: 'ignore', displayMode: false, trust: false, maxSize: 50, maxExpand: 2000 });
    return true;
  } catch { return false; }
}


const defaultStats = { convertedSpans: 0, fallbackSpans: 0, fallbacks: [] };

// 把一段不含 $ 定界符的普通文本拆成 [{t:'text', v} | {t:'math', tex}] 片段
export function convertBareText(text, stats = defaultStats) {
  const s = String(text ?? '');
  if (!s) return [];
  const parts = [];
  let i = 0;
  let textBuf = '';
  const flushText = () => { if (textBuf) { parts.push({ t: 'text', v: textBuf }); textBuf = ''; } };
  while (i < s.length) {
    if (isMathChar(s[i])) {
      let j = i;
      while (j < s.length) {
        if (s.startsWith('\\text{', j) || s.startsWith('\\operatorname{', j)) {
          const off = s.startsWith('\\text{', j) ? 5 : 13;
          const b = extractBalanced(s, j + off);
          if (b) { j = b.end; continue; }
        }
        if (isMathChar(s[j])) { j++; continue; }
        break;
      }
      const run = s.slice(i, j);
      const leadM = /^[\s,;:]+/.exec(run);
      const trailM = /[\s,;:]+$/.exec(run);
      const lead = leadM ? leadM[0] : '';
      const trail = trailM ? trailM[0] : '';
      const core = run.slice(lead.length, run.length - trail.length);
      textBuf += lead;
      let emitted = false;
      if (core && hasStrongMathSignal(core)) {
        const tex = normalizeLatexFull(core);
        if (tex && katexOk(tex)) {
          flushText();
          parts.push({ t: 'math', tex });
          stats.convertedSpans++;
          emitted = true;
        }
      }
      if (!emitted) {
        if (core && hasStrongMathSignal(core)) {
          stats.fallbackSpans++;
          stats.fallbacks.push({ raw: core, tex: normalizeLatexFull(core) });
        }
        textBuf += core;
      }
      if (trail) textBuf += trail;
      i = j;
    } else {
      textBuf += s[i];
      i++;
    }
  }
  flushText();
  // 合并相邻 text 节点
  const out = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.t === 'text' && p.t === 'text') last.v += p.v;
    else out.push(p);
  }
  return out;
}
