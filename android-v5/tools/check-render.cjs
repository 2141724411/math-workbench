// Desktop Chromium regression test for the layout and local dependencies, not Android instrumentation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright')
const root=path.resolve('app/src/main/assets')
const src=fs.readFileSync('app/src/main/java/com/vincent/mathworkbench/Practice.kt','utf8')
const appearance=fs.readFileSync('app/src/main/java/com/vincent/mathworkbench/Appearance.kt','utf8')
const schemes=[...appearance.matchAll(/Paints\(("#[^\n]+)\)/g)].map(x=>JSON.parse('['+x[1]+']'))
assert.equal(schemes.length,6)
const shell=src.split('OfflinePage("""')[1].split('""")')[0]
const data=JSON.parse(fs.readFileSync(root+'/bank.json','utf8'))
const prod='https://appassets.androidplatform.net/assets/'
const types={'.woff2':'font/woff2','.ttf':'font/ttf','.woff':'font/woff','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'}
async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    fs.mkdirSync('app/build/previews',{recursive:true})
    const page=await browser.newPage({viewport:{width:360,height:492},deviceScaleFactor:1.5,javaScriptEnabled:false})
    const bad=[],hits=new Set()
    let url='',body='',seq=0
    await page.route('**/*',async route=>{
      const addr=route.request().url()
      if(addr===url)return route.fulfill({status:200,contentType:'text/html; charset=UTF-8',headers:{'Cache-Control':'no-store'},body})
      const file=path.resolve(root,addr.slice(prod.length))
      if(!addr.startsWith(prod)||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
        bad.push(addr);return route.abort()
      }
      hits.add(file)
      return route.fulfill({path:file,contentType:types[path.extname(file)]})
    })
    let kind=0
    async function check(fragment,dark){
      url=prod+'lesson-'+(++seq)+'.html'
      const [,bg,fg,,blue,tint,,edge]=schemes[kind*2+(dark?0:1)]
      const vars={bg,fg,blue,tint,edge,radius:['12px','5px','18px'][kind],face:kind===1?'serif':'sans-serif'}
      body=shell.replace(/\$(blue|tint|bg|fg|edge|radius|face)\b/g,(_,key)=>vars[key]).replace('$html',()=>fragment)
      const resp=await page.goto(url)
      assert(resp.ok())
      await page.evaluate(()=>document.fonts.ready)
      assert(await page.locator('body').isVisible())
      for (const img of await page.locator('img').all())assert(await img.evaluate(it=>it.complete&&it.naturalWidth>0))
      assert.equal(await page.locator('.katex-error').count(),0)
      assert.deepEqual(bad,[])
    }
    for(kind=0;kind<3;kind++)for(const dark of [false,true]){
    for(const index of [3,0, ...['linear','probability'].map(s=>data.bank.findIndex(q=>q.subject===s)), ...['fill','solve','apply'].map(s=>data.bank.findIndex(q=>q.type===s))]){
      const q=JSON.parse(fs.readFileSync(root+'/items/'+index+'.json','utf8'))
      await check(q.stem,dark)
      assert.equal(await page.locator('.opt').count(),data.bank[index].count)
      if(index===3){
        assert((await page.locator('body').innerText()).includes('可去间断点'))
        assert(await page.locator('.katex-html').first().isVisible())
        await page.screenshot({path:`app/build/previews/math-${kind}-${dark?'night':'day'}.png`})
      }
      await check(q.stem+'<p class="insight">'+q.tips[0]+'</p>',dark)
      await check(q.stem+q.solution,dark)
      assert((await page.locator('body').innerText()).includes('参考答案'))
    }
    await check(fs.readFileSync(root+'/reading/0.txt','utf8'),dark)
    await check('<img src="'+data.pages[0]+'">',dark)
    }
    assert([...hits].some(p=>p.endsWith('woff2')))
    console.log('PASS: '+seq+' Chromium layouts, '+hits.size+' distinct local resources, JS off, no external requests.')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})


