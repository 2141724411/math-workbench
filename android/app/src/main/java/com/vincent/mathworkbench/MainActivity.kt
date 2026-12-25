package com.vincent.mathworkbench

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    @Volatile private var contentReady = false
    private val mainHandler = Handler(Looper.getMainLooper())

    companion object {
        private const val TAG = "MathWorkbench"
        private const val ASSET_DOMAIN = "appassets.androidplatform.net"
        private const val ENTRY_URL = "https://appassets.androidplatform.net/assets/index.html"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        splash.setKeepOnScreenCondition { !contentReady }
        // 保底 4 秒强制结束 Splash，防止极端情况下卡在启动屏
        mainHandler.postDelayed({ contentReady = true }, 4000L)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(ASSET_DOMAIN)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#F4F8FC"))
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        webView = WebView(this)
        webView.setBackgroundColor(Color.TRANSPARENT)
        root.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)

        // Android 15+/targetSdk 36 强制 edge-to-edge：把系统栏 insets 转成根容器内边距，避免内容被状态栏/手势条遮挡
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(sys.left, sys.top, sys.right, sys.bottom)
            insets
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
            builtInZoomControls = false
            displayZoomControls = false
            setSupportZoom(false)
            textZoom = 100
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        webView.addJavascriptInterface(
            AndroidCoreBridge(this) { contentReady = true },
            "MathCoreAndroid"
        )

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val uri = request.url
                if (uri.host == ASSET_DOMAIN && uri.scheme == "https") {
                    return assetLoader.shouldInterceptRequest(uri)
                }
                // 应用内拒绝一切非本应用虚拟源请求（断网隔离）
                return blockedResponse()
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleNavigation(request.url)
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleNavigation(Uri.parse(url))
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                Log.i(TAG, "onPageFinished: $url")
            }

            override fun onReceivedError(view: WebView, errorCode: Int, description: String?, failingUrl: String?) {
                Log.e(TAG, "WebView error code=$errorCode desc=$description url=$failingUrl")
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                Log.e(TAG, "WebView render process gone (didCrash=${detail.didCrash()}), rebuilding safely")
                contentReady = true
                mainHandler.post {
                    destroyWebView()
                    if (!isFinishing && !isDestroyed) recreate()
                }
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                if (BuildConfig.DEBUG || consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    Log.d("WebViewJS", "${consoleMessage.messageLevel()} ${consoleMessage.message()} @${consoleMessage.sourceId()}:${consoleMessage.lineNumber()}")
                }
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::webView.isInitialized) { moveTaskToBack(true); return }
                webView.evaluateJavascript(
                    "(function(){try{return (window.__v4Back&&window.__v4Back())?'1':'0';}catch(e){return '0';}})()"
                ) { res ->
                    val handled = res?.trim('"') == "1"
                    if (!handled) moveTaskToBack(true)
                }
            }
        })

        webView.loadUrl(ENTRY_URL)
    }

    private fun handleNavigation(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase()
        if (uri.host == ASSET_DOMAIN && scheme == "https") return false
        if (scheme == "http" || scheme == "https" || scheme == "mailto" || scheme == "tel") {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
            } catch (_: ActivityNotFoundException) {
                Log.w(TAG, "No external handler for $uri")
            } catch (_: Throwable) { }
        }
        return true
    }

    private fun blockedResponse(): WebResourceResponse {
        val headers = mapOf("Content-Length" to "0", "Cache-Control" to "no-store")
        return try {
            WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", headers, ByteArrayInputStream(ByteArray(0)))
        } catch (_: Throwable) {
            WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))
        }
    }

    private fun destroyWebView() {
        if (::webView.isInitialized) {
            try {
                webView.stopLoading()
                webView.removeJavascriptInterface("MathCoreAndroid")
                (webView.parent as? ViewGroup)?.removeView(webView)
                webView.destroy()
            } catch (t: Throwable) {
                Log.w(TAG, "WebView cleanup warning", t)
            }
        }
    }

    override fun onDestroy() {
        destroyWebView()
        mainHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
