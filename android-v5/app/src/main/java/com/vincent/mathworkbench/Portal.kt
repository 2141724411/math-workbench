package com.vincent.mathworkbench

import android.app.AlertDialog
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.AtomicFile
import android.view.Gravity
import android.view.View
import android.webkit.*
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.edit
import androidx.core.net.toUri
import androidx.core.view.*
import org.json.JSONObject
import org.json.JSONTokener
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebViewFeature
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.*
import java.io.File
import java.net.URLConnection

internal object Portal {
    const val HOST="math-developer.rth1.xyz"
    const val ROOT="https://$HOST/"
    const val PREFIX="/__mw_android_46/"
    const val LOCAL="https://$HOST${PREFIX}mobile.html?apk=5"
    fun official(u:Uri)=u.scheme=="https" && u.encodedAuthority==HOST
    fun local(u:Uri)=official(u)&&u.encodedPath=="${PREFIX}mobile.html"
    fun app(u:Uri)=official(u)&&(local(u)||u.encodedPath in setOf("/","/index.html","/mobile.html")) &&
        u.queryParameterNames.none{it in setOf("code","error","state")}
    fun inside(u:Uri)=official(u)||(u.scheme=="https" && u.encodedAuthority in setOf("account.emoera.com","accountapi.emoera.com"))
}

// Use only application assets. The process-wide service worker client must not retain an Activity.
internal class MobileFiles(private val assets:android.content.res.AssetManager){
    val manifest by lazy {JSONObject(assets.open("mobile-index.json").bufferedReader().use{it.readText()})}
    fun intercept(u:Uri):WebResourceResponse?{
        val p=u.path.orEmpty().removePrefix(Portal.PREFIX)
        if(!Portal.official(u)||!u.path.orEmpty().startsWith(Portal.PREFIX))return null
        val asset=manifest.optString(p)
        if(asset.isEmpty())return WebResourceResponse("text/plain","UTF-8",404,"Not Found",emptyMap(),byteArrayOf().inputStream())
        val mime=when(p.substringAfterLast('.')){
            "js"->"text/javascript";"css"->"text/css";"json","webmanifest"->"application/json";"woff2"->"font/woff2"
            "html"->"text/html";"webp"->"image/webp";else->URLConnection.guessContentTypeFromName(p)?:"application/octet-stream"
        }
        return WebResourceResponse(mime,if(mime.startsWith("text/")||mime=="application/json")"UTF-8" else null,200,"OK",mapOf("Cache-Control" to "no-store","X-Content-Type-Options" to "nosniff"),
            assets.open(asset,android.content.res.AssetManager.ACCESS_STREAMING))
    }

    fun installWorkerHandler(){
        if(WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE) &&
           WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST)){
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(object:ServiceWorkerClientCompat(){
                override fun shouldInterceptRequest(request:WebResourceRequest)=intercept(request.url)
            })
        }
    }
}

class MainActivity: ComponentActivity(){
    private lateinit var web:WebView
    private lateinit var titleButton:Button
    private lateinit var styleButton:Button
    private lateinit var loading:ProgressBar
    private lateinit var errorPanel:LinearLayout
    private lateinit var content:FrameLayout
    private val prefs by lazy {getSharedPreferences("portal",MODE_PRIVATE)}
    private val localFiles by lazy {MobileFiles(applicationContext.assets)}
    private val manifest get()=localFiles.manifest
    private lateinit var errorDetail:TextView
    private var watching:Job?=null
    private var direct=false
    private var generation=0
    private var localRequested=false
    private val script by lazy {assets.open("android-ui.js").bufferedReader().use{it.readText()}}
    private var chooser:ValueCallback<Array<Uri>>?=null
    private val pick=registerForActivityResult(ActivityResultContracts.OpenDocument()){uri->
        chooser?.onReceiveValue(uri?.let{arrayOf(it)});chooser=null
    }
    private var pending:ByteArray?=null
    private val save=registerForActivityResult(ActivityResultContracts.StartActivityForResult()){r->
        val bytes=pending;pending=null
        val uri=r.data?.data
        if(r.resultCode==RESULT_OK && uri!=null && bytes!=null)Thread{
            val ok=runCatching{checkNotNull(contentResolver.openOutputStream(uri)).use{it.write(bytes)}}.isSuccess
            runOnUiThread{note(if(ok)"文件已保存" else "保存失败，请重试")}
        }.start()
    }
    private val dark get()=(resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES
    private fun note(s:String)=Toast.makeText(this,s,Toast.LENGTH_SHORT).show()
    private fun document(data:ByteArray,name:String,type:String){
        if(pending!=null)return
        pending=data
        runCatching{save.launch(Intent(Intent.ACTION_CREATE_DOCUMENT).apply{
            addCategory(Intent.CATEGORY_OPENABLE);this.type=type;putExtra(Intent.EXTRA_TITLE,name)
        })}.onFailure{pending=null;note("没有可用的文件管理器")}
    }
    private fun dp(n:Int)=(n*resources.displayMetrics.density).toInt()
    private fun action(label:String,click:()->Unit)=Button(this, null,android.R.attr.borderlessButtonStyle).apply{
        text=label;isAllCaps=false;textSize=14f;minWidth=0;minimumWidth=0
        setPadding(dp(10),0,dp(10),0);setTextColor(if(dark)Color.rgb(162,207,255) else Color.rgb(17,100,163));setOnClickListener{click()}
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val box=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setBackgroundColor(if(dark)Color.rgb(15,23,42) else Color.rgb(243,248,253))}
        setContentView(box)
        WindowCompat.setDecorFitsSystemWindows(window,false)
        WindowCompat.getInsetsController(window,box).apply{isAppearanceLightStatusBars=!dark;isAppearanceLightNavigationBars=!dark}
        ViewCompat.setOnApplyWindowInsetsListener(box){v,insets->
            val i=insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(i.left,i.top,i.right,i.bottom);WindowInsetsCompat.CONSUMED
        }
        val bar=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL}
        titleButton=action("版本 · 正式站  ▾"){menu()}.apply{gravity=Gravity.CENTER_VERTICAL or Gravity.START;setSingleLine();contentDescription="版本与数据菜单"}
        bar.addView(titleButton,LinearLayout.LayoutParams(0,dp(44),1f))
        bar.addView(action("首页"){open(startLocal())},-2,dp(44))
        styleButton=action("外观"){web.evaluateJavascript("if(location.origin==='https://math-developer.rth1.xyz')window.mwStyle?.()",null)}
        bar.addView(styleButton,-2,dp(44))
        bar.addView(action("刷新"){if(errorPanel.isVisible&&localRequested)open(true) else web.reload()},-2,dp(44))
        box.addView(bar,-1,-2)
        loading=ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal)
        box.addView(loading,-1,dp(2))
        content=FrameLayout(this);box.addView(content,LinearLayout.LayoutParams(-1,0,1f))
        errorPanel=LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER;setBackgroundColor(if(dark)Color.rgb(15,23,42) else Color.rgb(243,248,253))
            addView(TextView(context).apply{text="暂时无法加载页面";textSize=21f;setTextColor(if(dark)Color.WHITE else Color.rgb(22,42,70))})
            errorDetail=TextView(context).apply{
                text="检查网络后重试，或使用内置题库继续学习"
                gravity=Gravity.CENTER;setTextColor(if(dark)Color.LTGRAY else Color.DKGRAY)
                setPadding(dp(24),dp(10),dp(24),dp(16))
            }
            addView(errorDetail)
            addView(action("打开内置完整版"){open(true)})
            addView(action("重新连接官网"){open(false)})
            addView(action("原生离线版"){legacy()})
            visibility=View.GONE
        }
        content.addView(errorPanel,-1,-1)
        CookieManager.getInstance().setAcceptCookie(true)
        // Some WebView providers advertise only partial ServiceWorker support.
        runCatching { localFiles.installWorkerHandler() }
        createWeb()
        open(if(intent.getBooleanExtra("openLocal",false))true else startLocal())
        onBackPressedDispatcher.addCallback(this){
            if(errorPanel.isVisible){if(web.canGoBack())web.goBack() else finish();return@addCallback}
            if(Portal.app(current())){
                web.evaluateJavascript("typeof window.__v4Back==='function' && !!window.__v4Back()"){
                    if(it!="true"){if(web.canGoBack())web.goBack() else moveTaskToBack(true)}
                }
            }else if(web.canGoBack())web.goBack() else open(startLocal())
        }
    }
    override fun onNewIntent(intent:Intent){
        super.onNewIntent(intent)
        setIntent(intent)
        if(intent.getBooleanExtra("openLocal",false))open(true)
    }
    private fun current()=web.url.orEmpty().toUri()
    private fun startLocal()=prefs.getBoolean("local",true)
    private fun legacy(){startActivity(Intent(this,LegacyActivity::class.java))}
    private fun open(local:Boolean){
        stopWatching()
        direct=false
        localRequested=local
        prefs.edit{putBoolean("local",local)}
        errorPanel.isVisible=false
        if(local)watchBoot()
        web.loadUrl(if(local)Portal.LOCAL else Portal.ROOT)
    }
    private fun stopWatching(){
        generation++
        watching?.cancel()
        watching=null
    }
    private fun showFailure(reason:String){
        stopWatching()
        errorDetail.text=if(localRequested)"内置版启动未完成（$reason）。请重试或更新 Android System WebView，原有记录已保留。" else "检查网络后重试，或使用内置题库继续学习"
        errorPanel.isVisible=true
        loading.isVisible=false
    }
    // One compatibility retry with the same HTTPS base, even if the site worker
    // has answered navigation with cached HTML or the WebView has no network.
    private fun retryLocal(reason:String){
        if(!localRequested)return
        if(direct){showFailure(reason);return}
        stopWatching()
        val attempt=generation
        direct=true
        lifecycleScope.launch {
            val page=withContext(Dispatchers.IO){
                runCatching { assets.open("mobile-boot.html").bufferedReader().use{it.readText()} }.getOrNull()
            }
            if(generation!=attempt||!localRequested)return@launch
            if(page==null){showFailure("文件读取失败");return@launch}
            errorPanel.isVisible=false
            web.loadDataWithBaseURL(Portal.LOCAL,page,"text/html","UTF-8",Portal.LOCAL)
            watchBoot()
        }
    }
    private fun watchBoot(){
        stopWatching()
        val attempt=generation
        var answered=false
        watching=lifecycleScope.launch{
            delay(15000)
            if(attempt!=generation || !localRequested)return@launch
            web.evaluateJavascript("Boolean(window.__V4_READY__ && window.mwImportP3 && document.querySelector('#app main'))"){ready->
                answered=true
                if(attempt==generation && localRequested && ready!="true")retryLocal("内核未就绪")
            }
            delay(4000)
            if(attempt==generation && localRequested && !answered)retryLocal("页面无响应")
        }
    }
    private fun menu(){
        if(Portal.app(current())){
            web.evaluateJavascript("window.mwModeMenu?window.mwModeMenu():false"){ ok ->
                if(ok!="true") showMenuDialog()
            }
        }else showMenuDialog()
    }
    private fun showMenuDialog(){
        val choices=arrayOf("正式站  ·  E时代通行证","内置完整版  ·  ${BuildConfig.VERSION_NAME} 离线可用","原生离线版  ·  ${BuildConfig.VERSION_NAME}","合并 Preview 3 学习记录","返回当前页面")
        AlertDialog.Builder(this).setTitle("数学工作台").setItems(choices){_,i->when(i){
            0->open(false);1->open(true);2->legacy();3->migrate()
        }}.show()
    }
    private fun handleAction(target:String?){
        when(target){
            "local"->open(true)
            "root"->open(false)
            "legacy"->legacy()
            "migrate"->migrate()
        }
    }
    private fun migrate(){
        if(!Portal.local(current())){note("请先打开内置完整版，再选择合并");return}
        val data=runCatching{JSONObject(String(AtomicFile(File(filesDir,"progress-v4.json")).readFully(),Charsets.UTF_8))}.getOrNull()
        if(data?.optInt("schemaVersion")!=4){note("未找到 Preview 3 的学习记录");return}
        val backup=JSONObject().put("format","math-workbench-backup").put("version",4).put("state",data)
        AlertDialog.Builder(this).setTitle("合并旧版记录？")
            .setMessage("将旧版 ${data.optJSONObject("records")?.length()?:0} 道答题记录及收藏、错题和笔记合并至本机网页数据。同题笔记以旧版为准。原生版保留原记录，合并不会触发云备份。")
            .setNegativeButton("取消",null).setPositiveButton("合并"){_,_->
                if(Portal.local(current())){
                    val js="""if(location.origin==='https://math-developer.rth1.xyz' && location.pathname==='/__mw_android_46/mobile.html' && window.mwImportP3){
                        window.mwImportP3(JSON.parse(${JSONObject.quote(backup.toString())})).catch(()=>alert('合并未完成，请先导出本地备份后再试'))
                    }else alert('请等待内置版加载完成')"""
                    web.evaluateJavascript(js,null)
                }
            }.show()
    }
    private fun external(u:Uri){
        if(u.scheme=="https")runCatching{startActivity(Intent(Intent.ACTION_VIEW,u))}.onFailure{note("没有可用的浏览器")}
    }
    private fun download(u:Uri){
        val path=u.path.orEmpty().removePrefix(Portal.PREFIX).trimStart('/')
        if(Portal.official(u)&&path.startsWith("media/")&&manifest.has(path)){
            val name=path.substringAfterLast('/')
            document(assets.open(manifest.getString(path)).use{it.readBytes()},name,URLConnection.guessContentTypeFromName(name)?:"application/octet-stream")
        }else external(u)
    }
    private fun export(){
        if(!Portal.app(current()))return
        web.evaluateJavascript("window.mwTakeExport?.()"){raw->
            val json=runCatching{JSONTokener(raw).nextValue() as String}.getOrNull()
            if(json!=null && json.length<=12582912 && runCatching{JSONObject(json).optString("format")=="math-workbench-backup"}.getOrDefault(false)){
                document(json.toByteArray(),"数学工作台-学习备份.json","application/json")
            }else if(json!=null && json.startsWith("data:image/png;base64,") && json.length<12000000){
                val data=runCatching{android.util.Base64.decode(json.substringAfter(","),android.util.Base64.DEFAULT)}.getOrNull()
                if(data!=null)document(data,"数学战绩卡.png","image/png")
            }else note("导出失败，请重试")
        }
    }
    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    private fun createWeb(){
        web=WebView(this)
        content.addView(web,0,FrameLayout.LayoutParams(-1,-1))
        web.settings.apply{
            javaScriptEnabled=true;domStorageEnabled=true
            allowFileAccess=false;allowContentAccess=false
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            builtInZoomControls=true;displayZoomControls=false
            setSupportMultipleWindows(false)
        }
        web.webChromeClient=object:WebChromeClient(){
            override fun onProgressChanged(v:WebView,p:Int){loading.progress=p;loading.visibility=if(p<100)View.VISIBLE else View.INVISIBLE}
            override fun onShowFileChooser(v:WebView,cb:ValueCallback<Array<Uri>>,params:FileChooserParams):Boolean{
                if(!Portal.app(current()))return false
                chooser?.onReceiveValue(null);chooser=cb
                pick.launch(arrayOf("application/json","text/plain","application/octet-stream"))
                return true
            }
        }
        web.setDownloadListener{url,_,_,_,_->download(url.toUri())}
        web.webViewClient=object:WebViewClient(){
            override fun shouldInterceptRequest(v:WebView,r:WebResourceRequest)=localFiles.intercept(r.url)
            override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest):Boolean{
                if(!r.isForMainFrame)return false
                val u=r.url
                if(u.toString()==Portal.ROOT+"__android_save"){export();return true}
                if(u.path=="/__mw_android_action"){handleAction(u.getQueryParameter("target"));return true}
                if(Portal.official(u)&&u.path.orEmpty().contains("/media/")&&u.lastPathSegment?.substringAfterLast('.') in setOf("pdf","doc","docx","zip")){
                    download(u);return true
                }
                if(Portal.inside(u))return false
                if(u.scheme=="https")external(u)
                return true
            }
            override fun onPageStarted(v:WebView,url:String,icon:Bitmap?){
                errorPanel.isVisible=false;styleButton.isEnabled=false
                val u=url.toUri()
                localRequested=Portal.local(u)
                if(localRequested)watchBoot() else {direct=false;stopWatching()}
                titleButton.text=when{Portal.local(u)->"版本 · 内置版  ▾";Portal.app(u)->"版本 · 正式站  ▾";else->"版本与数据  ▾"}
            }
            override fun onPageFinished(v:WebView,url:String){
                CookieManager.getInstance().flush()
                val u=url.toUri()
                if(Portal.app(u)&&Portal.app(current())){
                    v.evaluateJavascript(script){styleButton.isEnabled=it=="true"}
                }
            }
            override fun onReceivedError(v:WebView,r:WebResourceRequest,e:WebResourceError){
                if(r.isForMainFrame && e.errorCode!=ERROR_UNSUPPORTED_SCHEME){
                    if(Portal.local(r.url))retryLocal("加载错误 ${e.errorCode}") else if(!localRequested)showFailure("网络")
                }
            }
            override fun onReceivedHttpError(v:WebView,r:WebResourceRequest,response:WebResourceResponse){
                if(r.isForMainFrame && response.statusCode>=400){
                    if(Portal.local(r.url))retryLocal("HTTP ${response.statusCode}") else if(!localRequested && response.statusCode>=500)showFailure("网络")
                }
            }
            override fun onRenderProcessGone(v:WebView,detail:RenderProcessGoneDetail):Boolean{
                content.removeView(v);v.destroy();createWeb();showFailure("渲染进程中断");return true
            }
        }
    }
    override fun onPause(){CookieManager.getInstance().flush();web.onPause();super.onPause()}
    override fun onResume(){super.onResume();web.onResume()}
    override fun onDestroy(){stopWatching();chooser?.onReceiveValue(null);content.removeView(web);web.destroy();super.onDestroy()}
}
