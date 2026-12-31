// Pin the project owner's prebuilt mobile client. Only static files listed here may be served.
const fs=require('fs'),crypto=require('crypto'),assert=require('assert/strict'),path=require('path')
const root='app/src/main/assets/', dist=root+'mobile/', cache='build/webcheck/bundle/'
const tree=JSON.parse(fs.readFileSync('build/webcheck/gh-pages','utf8'))
const appVersion=fs.readFileSync('app/build.gradle','utf8').match(/versionName\s+["']([^"']+)["']/)[1]
const currentVersion=txt=>txt.replaceAll('数学工作台 V5.2 手机端网页专属版',`数学工作台 ${appVersion} 手机端网页专属版`).replaceAll('v4.6',appVersion)
assert.equal(tree.sha,'f2d9452ceaa1d8bebcbc673a141562ba7bf59d31')
const files={}
function stripSourceUrls(value){
 if(Array.isArray(value)){for(const item of value)stripSourceUrls(item)}
 else if(value&&typeof value==='object')for(const key of Object.keys(value)){
  if(key==='sourceUrl')delete value[key];else stripSourceUrls(value[key])
 }
 return value
}
for(const f of tree.tree){
  if(f.type!=='blob'||!/^(about\.|mobile.html$|assets\/|content\/|icons\/|sh750\/|manifest-mobile|media\/)/.test(f.path))continue
  assert(!f.path.includes('..'))
  let shared=f.path.startsWith('media/')&&fs.existsSync(root+f.path)
  let raw=fs.readFileSync((shared?root:cache)+f.path)
  assert.equal(crypto.createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),f.sha,f.path)
  if(f.path.endsWith('.json'))raw=Buffer.from(JSON.stringify(stripSourceUrls(JSON.parse(raw.toString()))))
  if(f.path==='mobile.html'||f.path==='manifest-mobile.webmanifest')raw=Buffer.from(currentVersion(raw.toString()))
  if(f.path==='about.html'){
    let text=raw.toString()
    const replacements=[
      ['从单文件到 v4.6 的一路版本记录',`从单文件到 ${appVersion} 的一路版本记录`],
      ['<p class="b-tag">数学工作台 · v4.6</p>',`<p class="b-tag">数学工作台 · ${appVersion}</p>`]
    ]
    for(const [from,to] of replacements){assert(text.includes(from),f.path);text=text.replace(from,to)}
    raw=Buffer.from(text)
  }
  if(f.path.startsWith('assets/main-')){
    let code=raw.toString()
    const replace=(src,dst)=>{assert.equal(code.split(src).length,2,src);code=code.replace(src,()=>dst)}
    replace('const qA="",Cj="",IA=Cj','const qA="",Cj=".node.js",IA=Cj')
    replace('const st="",ot=','const st=".node.js",ot=')
    replace('setupServiceWorker(){if(','setupServiceWorker(){return;if(')
    replace('startOidcLogin(){location.href=uA.login}', 'startOidcLogin(){location.href=uA.login+"?next="+encodeURIComponent(location.pathname+"#/settings")}')
    // A user-initiated transfer from the on-device Preview 3 data. No Android JS interface.
    replace('this.ready=!0,window.__V4_READY__=!0','this.ready=!0,window.__V4_READY__=!0,window.mwImportP3=async data=>{localStorage.setItem("mw_before_p3",JSON.stringify(await this.core.call("exportBackup")));await this.importData(data,"merge")}')
    raw=Buffer.from(currentVersion(code))
  }else if(f.path.startsWith('assets/')&&f.path.endsWith('.js')){
    raw=Buffer.from(currentVersion(raw.toString()))
  }
  const dest=shared?f.path:'mobile/'+f.path
  if(!shared){fs.mkdirSync(path.dirname(root+dest),{recursive:true});fs.writeFileSync(root+dest,raw)}
  files[f.path]=dest
}
fs.writeFileSync(root+'mobile-index.json',JSON.stringify(files))
console.log(tree.sha,Object.keys(files).length,'files checked')
// Regenerate the single-file Android entry and remap mobile.html after every refresh.
require('./build-mobile-boot.cjs')
