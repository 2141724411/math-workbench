// Host test: all WebView requests fulfilled locally. Never touches a live account.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
const root='app/src/main/assets/',map=JSON.parse(fs.readFileSync(root+'mobile-index.json'))
const appVersion=fs.readFileSync('app/build.gradle','utf8').match(/versionName\s+["']([^"']+)["']/)[1]
const site='https://math-developer.rth1.xyz',prefix='/__mw_android_46/',url=site+prefix+'mobile.html'
const ui=fs.readFileSync(root+'android-ui.js','utf8')
const mime={js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',bin:'application/octet-stream',woff2:'font/woff2'}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:390,height:822},isMobile:true,serviceWorkers:'block'})
 p.setDefaultTimeout(6500)
 let cloud=null,restored=false,login=false,save=false,auth=false
 const errors=[],seen=new Set()
 p.on('pageerror',e=>errors.push(String(e).slice(0,180)))
 await p.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),path=u.pathname
   if(u.origin!==site){errors.push('external '+u.origin);return route.abort()}
   if(path.startsWith(prefix)){
     const f=decodeURIComponent(path.slice(prefix.length))
     if(map[f]){seen.add(f);return route.fulfill({path:root+map[f],contentType:mime[f.split('.').at(-1)]})}
   }
   if(path==='/__android_save'){save=true;return route.fulfill({status:204})}
   if(path==='/auth/login.node.js'){login=true;return route.fulfill({status:204})}
   if(path==='/auth/me.node.js')return route.fulfill({status:auth?200:401,json:auth?{authenticated:true,user:{name:'本地测试',sub:'local'},csrfToken:'mock'}:{authenticated:false}})
   if(path==='/api/sync/status.node.js')return route.fulfill({status:auth?200:401,json:{loggedIn:auth,backend:'retinbox',latestRevision:cloud?1:null}})
   if(path==='/api/sync/events.node.js')return route.fulfill({json:{ok:true,results:[]}})
   if(path==='/api/sync/state.node.js'){
     if(r.method()==='PUT'){
       if(r.headers()['x-csrftoken']!=='mock')errors.push('csrf')
       cloud=r.postDataJSON();return route.fulfill({json:{revision:1,ok:true}})
     }
     restored=true;return route.fulfill({json:{revision:1,data:cloud?.data}})
   }
   errors.push('unexpected '+path);return route.abort()
 })
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const ready=async()=>{await p.goto(url+'#/settings');await p.waitForFunction(()=>window.__V4_READY__,null,{timeout:16000});assert(await p.evaluate(ui));await p.locator('#mw-reader-link').waitFor({state:'attached'})}
 const click=async re=>p.getByRole('button',{name:re}).first().click()
 try{
   await ready()
   if(await p.getByLabel('关闭介绍').count())await p.getByLabel('关闭介绍').click()
   await click(/界面风格与字体/)
   for(const theme of ['晴空','星轨','青砚','官方原版'])await click(new RegExp(theme))
   await click(/青砚/);await p.locator('#mw-reader select[name=font]').selectOption('2')
   await p.screenshot({path:'app/build/android-theme.png'})
   await click(/^完成$/)
   await click(/使用 E时代通行证登录/);await wait(300);assert(login)
   auth=true;await click(/刷新状态/)
   await p.locator('main').getByText(/本地测试/).first().waitFor()
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage['mw.android.reading.1']).theme),2)
   await p.evaluate(()=>window.mwImportP3({format:'math-workbench-backup',version:4,state:{schemaVersion:4,notes:{'4':'示例笔记'},fav:['4']}}))
   await click(/云端备份/);await wait(600)
   assert.equal(cloud?.format,'mw-backup-envelope');assert.equal(cloud.data.state.notes['4'],'示例笔记')
   await click(/从云端合并恢复/);await wait(500);assert(restored)
   await p.getByText(/已从云端合并恢复/).first().waitFor()
   await click(/导出完整 JSON/);await wait(400);assert(save)
   assert.equal(await p.evaluate(()=>JSON.parse(window.mwTakeExport()).state.notes['4']),'示例笔记')
   await p.locator('.toast').first().waitFor({state:'hidden'})
   await p.evaluate(()=>window.mwStyle());await click(/恢复默认/);await click(/^完成$/)
   for(const name of ['学习','练习','分析','我的']){
      await p.getByRole('navigation',{name:'移动端导航'}).getByRole('button',{name,exact:true}).click()
      await wait(420)
      const labels=await p.locator('main [role=tablist]').first().getByRole('tab').allTextContents()
      console.log(name,labels.join(' '))
      if(name==='练习')await p.locator('.q-text').first().waitFor()
      await p.screenshot({path:'app/build/android-'+name+'.png'})
      for(const label of labels){
        await p.locator('main [role=tablist]').first().getByRole('tab',{name:label,exact:true}).click()
        await wait(280)
        assert(!await p.getByText('加载失败',{exact:true}).count())
      }
   }
   const packs=JSON.parse(fs.readFileSync(root+map['sh750/packs/manifest.json']))
   const data={}
   for(const item of packs.packs)data[item.file]=fs.readFileSync(root+map['sh750/packs/'+item.file])
   for(const item of Object.values(packs.files)){
      const b=data[item.f].subarray(item.o,item.o+item.l)
      assert.equal(b.length,item.l);assert.equal(b.subarray(8,12).toString(),'WEBP')
   }
   console.log('Checked '+Object.keys(packs.files).length+' packed images')
   assert.deepEqual(errors,[])
   console.log('PASS offline '+appVersion+', '+seen.size+' assets, styles, local migration, simulated login URL, cloud PUT/GET + restore, JSON export')
 }catch(e){console.error('errors',errors.slice(0,4),await p.evaluate(()=>document.body.innerText.slice(0,360)));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
