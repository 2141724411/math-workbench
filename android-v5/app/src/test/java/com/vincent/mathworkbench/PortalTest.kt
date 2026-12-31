package com.vincent.mathworkbench

import android.net.Uri
import android.webkit.*
import android.view.View
import android.view.ViewGroup
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="zh-rCN-w360dp-h780dp-xhdpi")
class PortalTest {
    @Test fun defaultsToOfflineAndServesLocalFilesOnlyOnTheReservedPath() {
        val host=Robolectric.buildActivity(MainActivity::class.java).setup()
        fun locate(v:View):WebView? {
            if(v is WebView)return v
            if(v is ViewGroup)for(i in 0 until v.childCount)locate(v.getChildAt(i))?.let{return it}
            return null
        }
        val web=checkNotNull(locate(host.get().window.decorView))
        check(BuildConfig.VERSION_NAME=="2026.2")
        check(web.url==Portal.LOCAL)
        check(web.settings.javaScriptEnabled&&web.settings.domStorageEnabled&&!web.settings.allowFileAccess)
        fun read(addr:String)=web.webViewClient.shouldInterceptRequest(web,object:WebResourceRequest{
            override fun getUrl()=Uri.parse(addr)
            override fun isForMainFrame()=false
            override fun isRedirect()=false
            override fun hasGesture()=false
            override fun getMethod()="GET"
            override fun getRequestHeaders()=mutableMapOf<String,String>()
        })
        for(route in listOf("","auth/callback","auth/login.node.js","auth/me.node.js","api/sync/state.node.js","api/sync/events.node.js")){
            check(read(Portal.ROOT+route)==null)
        }
        val html=checkNotNull(read(Portal.LOCAL)).data.bufferedReader().use{it.readText()}
        check("id=\"mw-data\"" in html && "type=\"module\"" !in html && "wasm-main-thread" in html)
        check("sh750-750" in html && "mwImportP3" in html)
        check("2026.2" in html && "5.0.0-preview6" !in html && "workbuddy.cn" !in html)
        val files=MobileFiles(host.get().applicationContext.assets)
        check(files.intercept(Uri.parse(Portal.ROOT+"api/sync/status.node.js"))==null)
        check(files.intercept(Uri.parse("https://example.com"+Portal.PREFIX+"mobile.html"))==null)
        val workerPage=checkNotNull(files.intercept(Uri.parse(Portal.LOCAL.substringBefore('?'))))
        check(workerPage.data.bufferedReader().use{it.readText()}==html)
        val localMedia=checkNotNull(read(Portal.LOCAL.substringBefore("mobile.html")+"sh750/packs/pack-01.bin"))
        check(localMedia.data.use{String(it.readBytes(),0,4)}=="RIFF")
        check(read(Portal.LOCAL.replace("mobile.html","bank.json"))?.statusCode==404)
        check(!Portal.app(Uri.parse(Portal.ROOT+"auth/callback?code=x")))
        check(!Portal.app(Uri.parse(Portal.ROOT+"?state=x")))
        check(Portal.inside(Uri.parse("https://account.emoera.com/api/oauth2/authorize")))
        check(!Portal.inside(Uri.parse("https://math-developer.rth1.xyz.example.org/")))
        // An explicit formal-site choice must survive a cold launch without being reset to offline.
        host.get().getSharedPreferences("portal",0).edit().putBoolean("local",false).apply()
        host.pause().stop().destroy()
        val online=Robolectric.buildActivity(MainActivity::class.java).setup()
        val site=checkNotNull(locate(online.get().window.decorView))
        check(site.url==Portal.ROOT)
        // The native profile merge entry opens the built-in edition even when formal site was saved.
        val intent=android.content.Intent(online.get().applicationContext,MainActivity::class.java).putExtra("openLocal",true)
        val merge=Robolectric.buildActivity(MainActivity::class.java,intent).setup()
        val offline=checkNotNull(locate(merge.get().window.decorView))
        check(offline.url==Portal.LOCAL)
        check(Portal.local(Uri.parse(offline.url+"#/bank")))
        merge.pause().stop().destroy()
        online.pause().stop().destroy()
    }

    @Test fun webModeMenuActionRouteDispatchesToPortal() {
        val host=Robolectric.buildActivity(MainActivity::class.java).setup()
        fun locate(v:View):WebView? {
            if(v is WebView)return v
            if(v is ViewGroup)for(i in 0 until v.childCount)locate(v.getChildAt(i))?.let{return it}
            return null
        }
        val web=checkNotNull(locate(host.get().window.decorView))
        val client=checkNotNull(web.webViewClient)
        fun req(url:String)=object:WebResourceRequest{
            override fun getUrl()=Uri.parse(url)
            override fun isForMainFrame()=true
            override fun isRedirect()=false
            override fun hasGesture()=true
            override fun getMethod()="GET"
            override fun getRequestHeaders()=mutableMapOf<String,String>()
        }
        val prefs=host.get().getSharedPreferences("portal",0)
        val base="https://math-developer.rth1.xyz/__mw_android_action?target="
        check(client.shouldOverrideUrlLoading(web,req(base+"local")) && prefs.getBoolean("local",false))
        check(client.shouldOverrideUrlLoading(web,req(base+"root")) && !prefs.getBoolean("local",true))
        check(client.shouldOverrideUrlLoading(web,req(base+"unknown")) && !prefs.getBoolean("local",true))
        check(client.shouldOverrideUrlLoading(web,req(base+"legacy")))
        val next=org.robolectric.Shadows.shadowOf(host.get()).nextStartedActivity
        check(next!=null && next.component?.className?.endsWith("LegacyActivity")==true)
        check(!client.shouldOverrideUrlLoading(web,req("https://math-developer.rth1.xyz/")))
        host.pause().stop().destroy()
    }
}
