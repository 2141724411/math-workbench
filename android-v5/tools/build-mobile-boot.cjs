// Run after package-mobile.cjs when refreshing the pinned web build. No downloads.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const esbuild=require('../build/mobile-build/node_modules/esbuild')
assert.equal(esbuild.version,'0.25.12')
const root='app/src/main/assets/', base=root+'mobile/', assets=base+'assets/'
const read=f=>fs.readFileSync(f,'utf8')
const appVersion=read('app/build.gradle').match(/versionName\s+["']([^"']+)["']/)[1]
const currentVersion=txt=>txt.replaceAll('数学工作台 V5.2 手机端网页专属版',`数学工作台 ${appVersion} 手机端网页专属版`).replaceAll('v4.6',appVersion)
const template=currentVersion(read(base+'mobile.html'))
const main=template.match(/src="\.\/assets\/(main-[^"]+\.js)"/)[1]
const cssFile=template.match(/href="\.\/assets\/(style-[^"]+\.css)"/)[1]
// Work from the actual entry, preserving module identity in the view -> store circular imports.
let src=currentVersion(read(assets+main))
assert.match(src,/async function wj\(\).*?worker-CX8gE8g4.js.*?"wasm-main-thread"/)
src=src.replace(/async function wj\(\).*?const A=new gj;return await A\.init\(\),new yj\(A,"wasm-main-thread"\)}/,
  'async function wj(){const core=new gj;await core.init();return new yj(core,"wasm-main-thread")}')
assert(!src.includes('new Worker('))
// Vite's modulepreload lists are unnecessary when every dynamic import is bundled.
src=src.replace(/__vite__mapDeps\(\[[\d,]*\]\)/g,'[]')
assert(!src.includes('__vite__mapDeps('))
const keys={core:'core',qb:'questions',eb:'exams',mb:'maps',media:'media',videos:'videos',derivations:'derivations',kp:'kp'}
const bundles={}
function stripSourceUrls(value){
 if(Array.isArray(value)){for(const item of value)stripSourceUrls(item)}
 else if(value&&typeof value==='object')for(const key of Object.keys(value)){
  if(key==='sourceUrl')delete value[key];else stripSourceUrls(value[key])
 }
 return value
}
for(const [key,file] of Object.entries(keys))bundles[key]=stripSourceUrls(JSON.parse(read(base+'content/'+file+'.json')))
assert.equal(bundles.qb.questions.length,1461)
assert.equal(bundles.qb.flashDeck.length,345)
const css=read(assets+cssFile).replace(/url\(\.\/([^()]+\.woff2)\) format\("woff2"\),[^}]+/g,
  (_,font)=>'url(data:font/woff2;base64,'+fs.readFileSync(assets+font).toString('base64')+') format("woff2")')
 .replace(/,url\(\.\/KaTeX_[^}]+/g,'')
assert(!css.includes('url(./KaTeX'))
const safe=txt=>txt.replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
async function build(){
 const result=await esbuild.build({
  entryPoints:[assets+main],bundle:true,format:'iife',platform:'browser',target:'chrome80',
  define:{'import.meta.url':'document.baseURI'},write:false,minify:true,legalComments:'inline',
  plugins:[{name:'android-entry',setup(b){b.onLoad({filter:/\.js$/},args=>{
    const file=path.resolve(args.path)
    if(file===path.resolve(assets+main))return {contents:src,loader:'js',resolveDir:path.resolve(assets)}
    if(file.startsWith(path.resolve(assets))&&fs.existsSync(file))return {contents:currentVersion(read(file)),loader:'js',resolveDir:path.dirname(file)}
    return undefined
  })}}]
 })
 const code=result.outputFiles[0].text
 assert(!code.includes('</script>'))
 const init='window.__V4_CONTENT_BUNDLES__=JSON.parse(document.getElementById("mw-data").textContent);document.getElementById("mw-data").remove();'
 const end='<script type="application/json" id="mw-data">'+safe(JSON.stringify(bundles))+'</script>\n<script>'+init+'</script>\n<script>'+code+'</script>\n'
 const html=template.replace(/^\s*<(?:script .*?<\/script|link .+?)>\s*$/gm,'')
  .replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>end+'</body>')
 assert(!html.includes('type="module"'))
 assert(!html.includes('数学工作台 V5.2 手机端网页专属版')&&!html.includes('v4.6'))
 assert(html.includes(appVersion))
 fs.writeFileSync(root+'mobile-boot.html',html)
 const map=JSON.parse(read(root+'mobile-index.json'))
 map['mobile.html']='mobile-boot.html'
 fs.writeFileSync(root+'mobile-index.json',JSON.stringify(map))
 console.log('Boot page',Buffer.byteLength(html),'bytes, all lessons, KaTeX and WASM embedded')
}
build().catch(e=>{console.error(e);process.exitCode=1})
