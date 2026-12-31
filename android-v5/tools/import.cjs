// Input is untrusted. Parse JSON and decode media only. Never run the page's JS.
const fs=require('fs'), path=require('path'), crypto=require('crypto'), assert=require('node:assert/strict')
const dir='app/src/main/assets/', katex=require('../'+dir+'math/katex.min.js')
const html=fs.readFileSync(process.argv[2],'utf8')
const digest=x=>crypto.createHash('sha256').update(x).digest('hex')
const start='window.__V4_CONTENT_BUNDLES__=', split=';window.__MEDIA_INLINE__='
const a=html.lastIndexOf(start), b=html.indexOf(split,a), end=html.indexOf(';</script>',b)
assert(a>0&&b>a&&end>b)
const data=JSON.parse(html.slice(a+start.length,b)), media=JSON.parse(html.slice(b+split.length,end))
function stripSourceUrls(value){
 if(Array.isArray(value)){for(const item of value)stripSourceUrls(item)}
 else if(value&&typeof value==='object')for(const key of Object.keys(value)){
  if(key==='sourceUrl')delete value[key];else stripSourceUrls(value[key])
 }
 return value
}
stripSourceUrls(data)
const {core,qb}=data
assert.equal(core.version,'5.0.0');assert.equal(core.katexVersion,katex.version)
const questions=qb.questions, pages=core.resources[0].pages, missing=[]
assert.equal(new Set(questions.map(q=>q.id)).size,711)
assert.equal(questions.length,711);assert.equal(core.questionsMeta.length,711)
const safe=p=>{assert(/^media\/[a-zA-Z0-9_./-]+$/.test(p)&&!p.includes('..'));return p}
function write(f,v){fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,v)}
for(const [key,meta] of Object.entries(data.media.mediaFiles)){
  safe(key)
  if(!Object.hasOwn(media,key)){missing.push(key);continue}
  const blob=Buffer.from(media[key].split(',')[1],'base64')
  assert.equal(meta.sha256,digest(blob),key);assert.equal(meta.bytes,blob.length)
  write(dir+key,blob)
}
assert.deepEqual(missing,['media/resources/buke/2025-buke.pdf'])
assert(pages.length===66&&new Set(pages).size===66&&pages.every(k=>media[k]))
write('app/src/main/res/drawable-nodpi/mark.png',Buffer.from(html.match(/href="data:image\/png;base64,([^"]+)"/)[1],'base64'))
function esc(x){return String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
const cache=new Map()
function tex(s,block=false){
 const key=Number(block)+s
 if(!cache.has(key))cache.set(key,katex.renderToString(s,{throwOnError:true,trust:false,strict:'ignore',displayMode:block,output:'htmlAndMathml'}))
 return cache.get(key)
}
function link(url,label){
 return /^https:\/\/search\.bilibili\.com\//.test(url)?'<a href="'+esc(url)+'">'+esc(label)+' ↗</a>':esc(label)
}
function rich(nodes){
 if(!Array.isArray(nodes))return esc(nodes)
 return nodes.map(n=>n.t==='link'?link(n.href,n.text):n.t==='math'?tex(n.tex,!!n.display):n.t==='br'?'<br>':n.b?'<b>'+esc(n.v)+'</b>':esc(n.v??n.text??n.label)).join('')
}
const plain=ns=>ns.map(n=>n.v||n.tex||'').join('')
function block(x){
 if(x.t==='img')return '<img src="'+safe(x.src)+'" alt="'+esc(x.alt)+'">'
 if(x.t==='table')return '<div class="scroll"><table>'+x.rows.map(r=>'<tr>'+r.map(c=>'<td>'+rich(c)+'</td>').join('')+'</tr>').join('')+'</table></div>'
 if(x.items)return '<'+x.t+'>'+x.items.map(c=>'<li>'+rich(c)+'</li>').join('')+'</'+x.t+'>'
 return '<p class="'+esc(x.t)+'">'+rich(x.c)+'</p>'
}
const p=x=>'<p>'+rich(x)+'</p>'
function lesson(s){
 return p(s.why)+s.defs.map(v=>'<h3>'+esc(v.t)+'</h3>'+p(v.c)).join('')+
 s.formulas.map(v=>tex(v.tex,true)+p(v.note)).join('')+
 s.examples.map(v=>'<h3>'+esc(v.title)+'</h3>'+v.steps.map(p).join('')+p(v.ans)+p(v.tip)).join('')+
 (s.traps.length?'<h3>易错提醒</h3>'+s.traps.map(p).join(''):'')+
 (s.notes?.length?'<h3>开悟笔记</h3>'+s.notes.map(p).join(''):'')+(s.links||[]).map(v=>'<p>'+link(v.url,v.label)+'</p>').join('')
}
const chapters=[]
for(const k of core.kb)for(const s of k.secs)chapters.push({subject:k.subject,section:k.ch,title:s.t,kind:'手册',body:s.blocks.map(block).join('')})
for(const k of core.study)for(const s of k.sections)chapters.push({subject:k.subject,section:k.chapter,title:s.title,kind:'课堂',id:s.id,body:lesson(s)})
const bank=questions.map((q,i)=>{
 const m=core.questionsMeta[i];assert.equal(m.id,q.id);assert.deepEqual(m.ans,q.ans)
 const opts=q.optsAst.map((ns,j)=>'<p class="opt"><b>'+String.fromCharCode(65+j)+'</b> '+rich(ns)+'</p>').join('')
 const ans=q.type==='choice'?String.fromCharCode(65+q.ans):rich(q.ansAst)||esc(q.ansText||q.ans||'见解析')
 return {id:q.id,subject:q.subject,type:q.type,kp:q.kp,topic:core.modName[q.topic]||q.kp,preview:plain(q.qAst),count:q.optsAst.length,
 stem:p(q.qAst)+opts,solution:'<h3>参考答案　'+ans+'</h3>'+p(q.expAst),
 tips:[rich(q.hints?.l1),rich(q.hints?.l2)].filter(Boolean)}
})
for(const g of core.formulaSheet)chapters.push({subject:g.subject,section:'公式速查',kind:'公式',title:g.group,body:p(g.focus)+g.items.map(i=>'<h3>'+esc(i.name)+'</h3>'+tex(i.tex,true)+p(i.note)).join('')})
for(const v of qb.flashDeck)chapters.push({subject:v.subject,kind:'闪卡',id:v.id,section:v.group,title:v.title,body:v.kind==='formula'?tex(v.tex,true)+p(v.note):v.points.map(p).join('')})
for(const v of data.mb.lectureCards)chapters.push({subject:'calculus',kind:'精卡',section:v.lectureTitle,title:v.title,body:v.blocks.map(block).join('')+'<img src="'+safe(v.src)+'">'})
function inline(s){return String(s||'').split('$').map((v,i)=>i%2?tex(v):esc(v)).join('')}
function tree(n){return '<div class="tree"><strong>'+inline(n.t)+'</strong>'+ (n.d?'<p>'+inline(n.d)+'</p>':'')+(n.c||[]).map(tree).join('')+'</div>'}
for(const v of data.mb.lectureMaps)chapters.push({subject:'calculus',kind:'导图',section:'知识脉络',title:v.title,body:p(v.desc)+tree(v.tree)})
for(const v of data.eb.exams)chapters.push({subject:v.subject,kind:'套卷',section:v.source,title:v.name,body:v.questions.map((q,i)=>'<h3>第 '+(i+1)+' 题</h3>'+p(q.qAst)+(q.optionsAst||[]).map((ns,j)=>'<p>'+String.fromCharCode(65+j)+'. '+rich(ns)+'</p>').join('')+'<details><summary>查看答案和解析</summary>'+(q.answerIndex>=0&&Number.isInteger(q.answerIndex)?String.fromCharCode(65+q.answerIndex):'')+p(q.answerAst)+p(q.solutionAst)+'</details>').join('')})
for(const [key,images] of Object.entries(data.media.paperPages))chapters.push({subject:'calculus',kind:'原卷',section:'原卷影像',title:data.media.papers.find(r=>r.key===key)?.name||key,body:images.map(v=>'<img src="'+safe(v.src)+'">').join('')})
for(const v of data.media.papers.filter(v=>!data.media.paperPages[v.key]))chapters.push({subject:'calculus',kind:'原卷',section:'文本版',title:v.name,body:'<p style="white-space:pre-line">'+esc(v.text)+'</p>'})
for(const v of data.kp.items)chapters.push({subject:v.subject,kind:'考点',section:'考点梳理',title:v.name,body:p(v.summary)+(v.aliases||[]).map(p).join('')+data.videos.items.filter(item=>item.kpId===v.id).map(item=>link(item.url,item.title)).join('')})
for(const v of data.derivations.items)chapters.push({subject:'calculus',kind:'推导',section:'分步推导',title:v.title,body:v.steps.map((s,i)=>'<h3>'+(i+1)+' · '+esc(s.title)+'</h3>'+(s.formula?tex(s.formula,true):'')+p(s.explain)).join('')})
for (const [index,v] of chapters.entries()){write(dir+'reading/'+index+'.txt',v.body);delete v.body}
// Keep a separate native text representation. Do not derive the stem from the answer HTML.
for (const [index,v] of bank.entries()){
 const q=questions[index]
 const options=q.optsAst.map((xs,j)=>String.fromCharCode(65+j)+'.  '+plain(xs))
 const answer=q.type==='choice'?String.fromCharCode(65+q.ans):
   plain(q.ansAst)||q.ansText||(Array.isArray(q.ans)?q.ans.join(' 或 '):q.ans)||'见解析'
 const simple={
   stem:[plain(q.qAst),...options].join('\n\n'),
   tips:[q.hints?.l1,q.hints?.l2].map(xs=>plain(xs||[])).filter(Boolean),
   solution:'参考答案　'+answer+'\n\n'+plain(q.expAst)
 }
 assert.equal(simple.tips.length,v.tips.length)
 assert(simple.stem.trim().length)
 write(dir+'items/'+index+'.json',JSON.stringify({stem:v.stem,solution:v.solution,tips:v.tips,simple}))
 delete v.stem;delete v.solution;delete v.tips
}
write(dir+'bank.json',JSON.stringify({bank,chapters,pages,subjects:core.subjects,resources:core.resources}))
write(dir+'init.json',JSON.stringify({questions:core.questionsMeta,dedupAlias:qb.dedupAlias}))
for(const [name,value] of Object.entries(data))write(dir+'content/'+name+'.json',JSON.stringify(value))
const report={version:core.version,sha256:digest(html),questions:bank.length,lessons:chapters.length,formulas:cache.size,pages:pages.length,media:Object.keys(media).length,missing}
write('import-report.json',JSON.stringify(report,null,2));console.log(report)
