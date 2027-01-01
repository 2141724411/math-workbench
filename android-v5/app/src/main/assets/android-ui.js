(()=>{
'use strict'
// MathWorkbench APK 注入层 v50
// 职责：模式目录、新手引导、外观与阅读面板。视觉遵循「一主色 + 一强调色 + 中性色」与开放式排版。
const ORIGIN='https://math-developer.rth1.xyz'
const APP_PATHS=['/','/index.html','/mobile.html','/__mw_android_46/mobile.html']
if(location.origin!==ORIGIN||!APP_PATHS.includes(location.pathname)||!document.getElementById('app'))return false
if(window.mwStyle)return true

const root=document.documentElement
const KEY='mw.android.reading.1'
const ONB='mw.android.onboarding.1'
const ACTION='/__mw_android_action'

const themes=[
  {id:0,name:'官方原版',note:'跟随网站默认配色',chips:[]},
  {id:1,name:'晴空',note:'蓝为主色，青为强调',chips:['#145ada','#33cfdf']},
  {id:2,name:'青砚',note:'墨绿为主色，暖砂为强调',chips:['#166551','#f9be88']},
  {id:3,name:'星轨',note:'紫为主色，粉为强调',chips:['#6843c9','#ffb6d7']}
]
// 每套配色：1 主色（accent）+ 中性色阶；深浅两套
const palettes={
  1:{light:['#f2f7ff','#fff','#e8f1ff','#145ada','#162a46','#536984','#d6e5fa'],
     dark:['#0d1524','#142237','#1d3654','#88c6ff','#e7f1ff','#adc2dd','#293d58']},
  2:{light:['#f6f3e9','#fffef8','#e6eee3','#166551','#233832','#58685e','#dedacb'],
     dark:['#121e1b','#1b2a26','#273c34','#9cd3ba','#f3efdb','#b2c4ba','#344a42']},
  3:{light:['#f5f3fc','#fff','#eee9ff','#6442c7','#2a224a','#655d7e','#e2ddf1'],
     dark:['#111022','#1e1d36','#332d54','#c3b3ff','#f4f1ff','#bbb6d9','#383555']}
}
const fonts=['系统默认','黑体','宋体','等宽']
const modes=[['auto','跟随系统'],['light','浅色'],['dark','深色']]
const defaults={theme:0,mode:'auto',font:0,question:100,formula:100,leading:0,weight:0,spacing:0,quiet:false}
let pref={...defaults}
try{const saved=JSON.parse(localStorage.getItem(KEY));for(const k in defaults)if(typeof saved?.[k]===typeof defaults[k])pref[k]=saved[k]}catch{}

const css=`
.mw-scrim{position:fixed;inset:0;z-index:2147483000;background:rgba(8,14,24,.46);display:none;font:15px/1.55 system-ui;-webkit-tap-highlight-color:transparent}
.mw-scrim[data-open]{display:block}
.mw-sheet{position:absolute;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;background:var(--panel,#fff);color:var(--tx,#162a46);border-top:1px solid var(--border,#d6e5fa);padding:0 0 28px}
@media(min-width:760px){.mw-sheet{left:auto;right:0;top:0;bottom:0;width:min(520px,92vw);max-height:none;border-top:0;border-left:1px solid var(--border,#d6e5fa);padding-bottom:0}}
.mw-head{padding:22px 24px 14px}
.mw-title{margin:0;font-size:23px;line-height:1.25;font-weight:600;letter-spacing:.01em}
.mw-lead{margin:6px 0 0;font-size:13.5px;line-height:1.6;color:var(--tx-2,#536984);max-width:34em}
.mw-close{position:absolute;top:16px;right:18px;border:0;background:none;color:var(--tx-2,#536984);font:inherit;font-size:13px;padding:6px 2px;cursor:pointer}
.mw-rule{height:1px;background:var(--border,#d6e5fa);border:0;margin:0}
.mw-body{padding:6px 24px 0}
.mw-item{display:block;width:100%;text-align:left;border:0;border-left:2px solid transparent;background:none;color:inherit;font:inherit;padding:15px 0 15px 14px;cursor:pointer}
.mw-item[data-current]{border-left-color:var(--accent,#145ada)}
.mw-no{display:block;font-size:12px;letter-spacing:.14em;color:var(--tx-2,#536984);margin-bottom:5px}
.mw-name{display:block;font-size:19px;line-height:1.35;font-weight:600}
.mw-desc{display:block;font-size:13.5px;line-height:1.6;color:var(--tx-2,#536984);margin-top:3px;max-width:32em}
.mw-meta{display:block;font-size:12.5px;line-height:1.6;color:var(--tx-2,#536984);margin-top:5px}
.mw-flag{display:inline-block;font-size:12px;color:var(--accent,#145ada);margin-left:8px;font-weight:400}
.mw-tool{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:14px 0;cursor:pointer}
.mw-tool .mw-name{font-size:16px;font-weight:500}
.mw-foot{padding:6px 24px 0;font-size:12.5px;line-height:1.65;color:var(--tx-2,#536984)}
.mw-actions{display:flex;align-items:center;gap:16px;padding:18px 24px 0}
.mw-btn{border:1px solid var(--border,#d6e5fa);background:none;color:inherit;font:inherit;font-size:14px;padding:9px 18px;cursor:pointer}
.mw-btn--primary{border-color:var(--accent,#145ada);color:var(--accent,#145ada);font-weight:600}
.mw-btn--text{border:0;padding:9px 0;color:var(--tx-2,#536984)}
.mw-group{padding:18px 0 0}
.mw-group>.mw-label{font-size:12px;letter-spacing:.12em;color:var(--tx-2,#536984);margin-bottom:8px}
.mw-opt{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--border,#d6e5fa);background:none;color:inherit;font:inherit;font-size:15px;padding:11px 2px;cursor:pointer}
.mw-opt[data-current]{color:var(--accent,#145ada);font-weight:600}
.mw-opt .mw-dots{display:flex;gap:5px;margin-left:auto}
.mw-chip{width:13px;height:13px;display:inline-block}
.mw-field{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--border,#d6e5fa);padding:11px 2px;font-size:14.5px;color:var(--tx,#162a46)}
.mw-field select{border:1px solid var(--border,#d6e5fa);background:var(--panel,#fff);color:inherit;font:inherit;font-size:14px;padding:5px 8px}
.mw-field input[type=range]{width:44%;accent-color:var(--accent,#145ada)}
.mw-field output{min-width:42px;text-align:right;color:var(--tx-2,#536984);font-size:13px}
.mw-field input[type=checkbox]{width:19px;height:19px;accent-color:var(--accent,#145ada)}
.mw-entry{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--border,#d6e5fa);background:none;color:var(--accent,#145ada);font:inherit;font-size:14.5px;padding:12px 2px;cursor:pointer}
.mw-backdrop{display:none}
`
const style=document.createElement('style')
style.textContent=css
document.head.append(style)

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))

// ---------- 三套模式的事实描述（题量取自安装包内数据，不随网站变化） ----------
const modesInfo=[
  {no:'01',name:'正式站',desc:'联网加载网站上的最新内容，支持 E时代通行证登录与云备份',meta:'1833 题 · 联网',target:'root'},
  {no:'02',name:'内置完整版',desc:'题库与资料装在安装包里，飞行模式也能用；随本包固定，不随网站更新',meta:'1833 题 · 离线',target:'local'},
  {no:'03',name:'原生离线版',desc:'更轻的原生界面，纯离线刷题与浏览资料，学习记录单独存放',meta:'711 题 · 离线',target:'legacy'}
]
const currentTarget=()=>location.pathname==='/__mw_android_46/mobile.html'?'local':(location.pathname==='/'||location.pathname==='/index.html'||location.pathname==='/mobile.html')?'root':''

function buildModes(){
  const cur=currentTarget()
  const items=modesInfo.map(m=>{
    const on=cur===m.target
    return '<button class="mw-item" data-target="'+m.target+'"'+(on?' data-current="1"':'')+'>'+
      '<span class="mw-no">'+m.no+'</span>'+
      '<span class="mw-name">'+esc(m.name)+(on?'<span class="mw-flag">当前使用</span>':'')+'</span>'+
      '<span class="mw-desc">'+esc(m.desc)+'</span>'+
      '<span class="mw-meta">'+esc(m.meta)+'</span></button>'
  }).join('')
  return '<div class="mw-head"><h2 class="mw-title">选择使用哪一套</h2>'+
    '<p class="mw-lead">三套内容的题库与记录彼此独立，切换不会把一边的进度带过去。</p></div>'+
    '<button class="mw-close" data-close>关闭</button>'+
    '<hr class="mw-rule">'+
    '<div class="mw-body">'+items+'</div>'+
    '<hr class="mw-rule">'+
    '<div class="mw-body"><button class="mw-tool" data-target="migrate"><span class="mw-name">合并 Preview 3 学习记录</span>'+
    '<span class="mw-desc">把旧版答题记录并入当前内置完整版</span></button></div>'+
    '<hr class="mw-rule">'+
    '<div class="mw-group"><div class="mw-label">新版安装包</div></div>'+
    '<div class="mw-foot">2026.3 · 正式版。已装 v2026.1 / v2026 / v5.3.0 可直接覆盖升级。</div>'+
    '<div class="mw-foot">下载页：https://2141724411.github.io/math-workbench/download.html</div>'+
    '<div class="mw-body"><button class="mw-entry" data-download-copy>复制正式版下载页链接</button></div>'+
    '<div class="mw-foot" data-copy-msg hidden>已复制，到系统浏览器打开即可下载</div>'+
    '<hr class="mw-rule">'+
    '<div class="mw-foot">正式站与内置完整版共用同一份浏览器记录；原生离线版的记录单独存放。</div>'
}

function buildOnboarding(){
  const items=modesInfo.map(m=>'<div class="mw-item"><span class="mw-no">'+m.no+'</span>'+
    '<span class="mw-name">'+esc(m.name)+'</span>'+
    '<span class="mw-desc">'+esc(m.desc)+'</span></div>').join('')
  return '<div class="mw-head"><h2 class="mw-title">三套内容，三种用法</h2>'+
    '<p class="mw-lead">先花一分钟看清区别，之后随时能在顶部「版本」里切换。</p></div>'+
    '<button class="mw-close" data-skip>跳过</button>'+
    '<hr class="mw-rule">'+
    '<div class="mw-body">'+items+'</div>'+
    '<hr class="mw-rule">'+
    '<div class="mw-foot">正式站与内置完整版共用同一份浏览器记录；原生离线版的记录单独存放。</div>'+
    '<div class="mw-actions"><button class="mw-btn mw-btn--primary" data-start>开始使用</button></div>'
}

function buildAppearance(){
  const themeRows=themes.map(t=>{
    const on=pref.theme===t.id
    const chips=t.chips.length?'<span class="mw-dots">'+t.chips.map(c=>'<i class="mw-chip" style="background:'+c+'"></i>').join('')+'</span>':''
    return '<button class="mw-opt" data-theme="'+t.id+'"'+(on?' data-current="1"':'')+'>'+esc(t.name)+
      (on?'<span class="mw-flag">使用中</span>':'')+'<span class="mw-desc">'+esc(t.note)+'</span>'+chips+'</button>'
  }).join('')
  const modeRows=modes.map(([v,n])=>'<button class="mw-opt" data-mode="'+v+'"'+(pref.mode===v?' data-current="1"':'')+'>'+esc(n)+'</button>').join('')
  const sel=(name,label,opts)=>'<div class="mw-field"><span>'+label+'</span><select name="'+name+'">'+opts.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select></div>'
  const range=(name,label)=>'<div class="mw-field"><span>'+label+'</span><input type="range" name="'+name+'" min="80" max="180" step="5"><output></output></div>'
  return '<div class="mw-head"><h2 class="mw-title">外观与阅读</h2>'+
    '<p class="mw-lead">配色与明暗只影响阅读界面，不改变题库内容。</p></div>'+
    '<button class="mw-close" data-close>关闭</button>'+
    '<hr class="mw-rule">'+
    '<div class="mw-body">'+
    '<div class="mw-group"><div class="mw-label">配色</div>'+themeRows+'</div>'+
    '<div class="mw-group"><div class="mw-label">明暗</div>'+modeRows+'</div>'+
    '<div class="mw-group"><div class="mw-label">阅读</div>'+
      sel('font','正文字体',fonts)+range('question','题目字号')+range('formula','公式大小')+
      sel('weight','文字粗细',['默认','标准','加粗'])+sel('leading','正文行距',['默认','紧凑','舒展','宽松'])+
      sel('spacing','卡片间距',['默认','紧凑','宽松'])+
      '<div class="mw-field"><span>减少动画</span><input type="checkbox" name="quiet"></div>'+
    '</div>'+
    '<div class="mw-group"><div class="mw-label">引导</div>'+
      '<button class="mw-entry" data-replay>重看新手引导</button></div>'+
    '</div>'+
    '<hr class="mw-rule">'+
    '<div class="mw-actions"><button class="mw-btn" data-reset>恢复默认</button>'+
    '<button class="mw-btn mw-btn--primary" data-close>完成</button></div>'
}

const scrim=document.createElement('div')
scrim.className='mw-scrim'
document.body.append(scrim)
const layers={}
const make=(id,html)=>{
  const d=document.createElement('div')
  d.id=id
  d.className='mw-sheet'
  d.setAttribute('role','dialog')
  d.setAttribute('aria-modal','true')
  d.hidden=true
  d.innerHTML=html
  scrim.append(d)
  layers[id]=d
  return d
}
make('mw-modes',buildModes())
make('mw-onboarding',buildOnboarding())
const appearance=make('mw-appearance',buildAppearance())

const openLayer=id=>{
  for(const k in layers)layers[k].hidden=k!==id
  scrim.setAttribute('data-open','')
  document.documentElement.style.overflow='hidden'
}
const closeLayers=()=>{
  for(const k in layers)layers[k].hidden=true
  scrim.removeAttribute('data-open')
  document.documentElement.style.overflow=''
}
const isOpen=()=>scrim.hasAttribute('data-open')

// ---------- 外观应用：主题、明暗、字号、行距、字体、间距、减少动画 ----------
const shade=document.createElement('style')
document.head.append(shade)
const media=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):null
function siteDark(){return root.dataset.theme==='dark'}
function wantDark(){
  if(pref.mode==='dark')return true
  if(pref.mode==='light')return false
  return siteDark()||(media?media.matches:false)
}
function paletteVars(dark){
  const p=palettes[pref.theme]
  if(!p)return ''
  const [bg,panel,panel2,accent,tx,tx2,border]=dark?p.dark:p.light
  return ':root{--bg:'+bg+'!important;--bg-grad:'+bg+'!important;--panel:'+panel+'!important;--panel-2:'+panel2+'!important;--panel-3:'+panel2+'!important;--tx:'+tx+'!important;--tx-1:'+tx+'!important;--tx-2:'+tx2+'!important;--tx-3:'+tx2+'!important;--border:'+border+'!important;--border-2:'+border+'!important;--accent:'+accent+'!important;--accent-dim:'+panel2+'!important;--accent-dark:'+accent+'!important;--accent-2:'+accent+'!important}'
}
function apply(){
  if(pref.mode!=='auto')root.dataset.theme=pref.mode
  const dark=wantDark()
  const family=['','sans-serif','serif','monospace'][pref.font]||''
  const size=Math.min(180,Math.max(80,pref.question)),math=Math.min(180,Math.max(80,pref.formula))
  const line=[0,1.45,1.85,2.1][pref.leading],weight=[0,400,600][pref.weight]
  shade.textContent=paletteVars(dark)+
    (family?'body,button,input,textarea,select,.q-text,.opt-body{font-family:'+family+'!important}':'')+
    '.q-text,.opt-body,.q-ans,.hint-box,.my-note{'+(weight?'font-weight:'+weight+'!important;':'')+(line?'line-height:'+line+'!important;':'')+'}'+
    (size!==100?'.q-text,.opt-body{font-size:calc('+size/100+' * 1rem)!important}':'')+
    (math!==100?'.katex{font-size:'+1.21*math/100+'em!important}':'')+
    (pref.spacing?'.card,.q-card{margin-bottom:'+(pref.spacing===1?6:20)+'px!important}':'')+
    (pref.quiet?'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}':'')
  try{localStorage.setItem(KEY,JSON.stringify(pref))}catch{}
}
function syncAppearance(){
  appearance.innerHTML=buildAppearance()
  appearance.querySelectorAll('[name]').forEach(el=>{
    if(el.type==='checkbox')el.checked=!!pref[el.name]
    else el.value=pref[el.name]
    if(el.type==='range')el.nextElementSibling.textContent=el.value+'%'
  })
}
scrim.addEventListener('input',e=>{
  const el=e.target
  if(!(el.name in defaults))return
  pref[el.name]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):Number(el.value)
  apply()
  syncAppearance()
})
scrim.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-close')){closeLayers();return}
  if(b.hasAttribute('data-skip')){
    try{localStorage.setItem(ONB,'1')}catch{}
    closeLayers()
    return
  }
  if(b.hasAttribute('data-start')){
    try{localStorage.setItem(ONB,'1')}catch{}
    closeLayers()
    return
  }
  if(b.hasAttribute('data-replay')){closeLayers();openOnboarding(true);return}
  if(b.hasAttribute('data-reset')){pref={...defaults};apply();syncAppearance();return}
  if(b.hasAttribute('data-theme')){pref.theme=Number(b.dataset.theme);apply();syncAppearance();return}
  if(b.hasAttribute('data-mode')){pref.mode=b.dataset.mode;apply();syncAppearance();return}
  if(b.hasAttribute('data-download-copy')){
    const url='https://2141724411.github.io/math-workbench/download.html'
    const done=()=>{const m=layers['mw-modes'].querySelector('[data-copy-msg]');if(m)m.hidden=false}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(done).catch(()=>prompt('复制下载页链接',url))}
    else prompt('复制下载页链接',url)
    return
  }
  if(b.hasAttribute('data-target')){
    const target=b.dataset.target
    closeLayers()
    location.assign(ACTION+'?target='+encodeURIComponent(target))
  }
})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&isOpen()){closeLayers();e.preventDefault()}
})
if(media&&media.addEventListener)media.addEventListener('change',()=>{if(pref.mode==='auto')apply()})

const openOnboarding=(force)=>{
  let seen=false
  try{seen=localStorage.getItem(ONB)==='1'}catch{}
  if(seen&&!force)return false
  openLayer('mw-onboarding')
  return true
}
const openModes=()=>{
  layers['mw-modes'].innerHTML=buildModes()
  openLayer('mw-modes')
  return true
}
window.mwStyle=()=>{syncAppearance();openLayer('mw-appearance');return true}
window.mwModeMenu=()=>openModes()
window.mwOnboarding=()=>openOnboarding(true)

const back=window.__v4Back
window.__v4Back=()=>{if(isOpen()){closeLayers();return true}return back?back():false}

function mount(){
  if(document.getElementById('mw-reader-link'))return
  const title=[...document.querySelectorAll('#app h3,#app h2')].find(t=>t.textContent.includes('外观与专注'))
  if(!title)return
  const b=document.createElement('button')
  b.id='mw-reader-link'
  b.className='mw-entry'
  b.textContent='界面风格与字体'
  b.onclick=window.mwStyle
  title.after(b)
}
new MutationObserver(mount).observe(document.getElementById('app'),{childList:true,subtree:true})
mount()
apply()
syncAppearance()
openOnboarding(false)

// WebView has no browser download manager for in-memory blob URLs.
let pending=null
window.mwTakeExport=()=>{const x=pending;pending=null;return x}
document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[download]');if(!a)return
  if(a.href.startsWith('data:image/png;base64,')){e.preventDefault();pending=a.href;location.assign('/__android_save');return}
  if(!a.href.startsWith('blob:'))return
  const read=fetch(a.href);e.preventDefault()
  read.then(r=>r.blob()).then(async b=>{
    if(b.size>12582912)throw Error()
    const s=await b.text();if(JSON.parse(s).format!=='math-workbench-backup')throw Error()
    pending=s;location.assign('/__android_save')
  }).catch(()=>alert('无法导出，请检查备份文件和大小'))
},true)
return true
})()
