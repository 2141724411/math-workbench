// Run against the HTML bytes extracted by check-boot.ps1. HTTP never leaves loopback.
const http=require('node:http'),fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright')
const html=fs.readFileSync('app/build/boot-test/boot.html')
const prior=fs.readFileSync('app/build/boot-test/old.html')
const base='/__mw_android_46/',pagePath=base+'mobile.html?apk=5'
let blocked=[]
const server=http.createServer((req,res)=>{
 const send=(code,mime,body)=>{res.writeHead(code,{'content-type':mime,'cache-control':'no-store'});res.end(body)}
 const page=body=>send(200,'text/html;charset=utf-8',body)
 const u=new URL(req.url,'http://localhost')
 if(u.pathname==='/')return page('<!doctype html><title>Test site</title>')
 if(u.pathname==='/sw.js')return send(200,'text/javascript',
   "self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(fetch(e.request))})")
 if(u.pathname===base+'mobile.html')return page(u.search==='?v4'?prior:html)
 if(u.pathname.startsWith(base))blocked.push(u.pathname)
 return send(503,'text/plain','offline')
})
;(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const c=await browser.newContext({viewport:{width:360,height:760},isMobile:true})
  await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const p=await c.newPage()
  p.setDefaultTimeout(10000)
  const verify=async(label)=>{
    blocked=[]
    const start=Date.now()
    await p.goto(origin+pagePath)
    await p.waitForFunction(()=>window.__V4_READY__&&window.mwImportP3&&document.querySelector('#app main'))
    if(await p.getByLabel('关闭介绍').count())await p.getByLabel('关闭介绍').click()
    await p.getByRole('navigation',{name:'移动端导航'}).getByRole('button',{name:'练习',exact:true}).click()
    await p.locator('.q-text .katex').first().waitFor()
    assert.equal(await p.evaluate(()=>window.__v4Route.transport),'wasm-main-thread')
    assert.equal(blocked.filter(k=>/\.(js|css|json|woff2?)$/.test(k)).length,0)
    console.log('PASS',label,'ready + first math question',Date.now()-start,'ms')
  }
  await p.goto(origin+base+'mobile.html?v4')
  assert(await p.locator('.boot-splash').isVisible())
  assert(blocked.some(x=>x.endsWith('.js')))
  console.log('CONTROL Preview 4 stalled on splash when local module requests failed')
  await verify('cold start, all subrequests unavailable')
  await p.goto(origin+'/')
  await p.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready})
  await p.waitForFunction(()=>navigator.serviceWorker.controller!=null)
  await verify('switch from a service-worker controlled site')
  assert(await p.evaluate(()=>!!navigator.serviceWorker.controller))
  await p.reload()
  await p.waitForFunction(()=>window.__V4_READY__&&document.querySelector('#app main'))
  console.log('PASS reload after offline practice')
 }catch(e){console.error(blocked.slice(0,5));throw e}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close())
