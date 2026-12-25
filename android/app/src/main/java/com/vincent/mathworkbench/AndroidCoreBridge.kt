package com.vincent.mathworkbench

import android.content.Intent
import android.net.Uri
import android.webkit.JavascriptInterface
import com.vincent.mathworkbench.core.NativeCore
import org.json.JSONObject

class AndroidCoreBridge(
    private val activity: MainActivity,
    private val onReady: () -> Unit
) {

    @JavascriptInterface
    fun dispatch(requestJson: String): String {
        return try {
            NativeCore.dispatch(requestJson)
        } catch (t: Throwable) {
            val msg = JSONObject.quote(t.message ?: t.javaClass.simpleName)
            "{\"ok\":false,\"error\":{\"code\":\"JNI_BRIDGE_ERROR\",\"message\":$msg}}"
        }
    }

    @JavascriptInterface
    fun openExternal(url: String) {
        if (!url.startsWith("https://") && !url.startsWith("http://")) return
        activity.runOnUiThread {
            try {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (_: Throwable) { /* 无浏览器时不崩溃 */ }
        }
    }

    @JavascriptInterface
    fun shareText(title: String, text: String) {
        activity.runOnUiThread {
            try {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                activity.startActivity(Intent.createChooser(intent, title))
            } catch (_: Throwable) { }
        }
    }

    @JavascriptInterface
    fun notifyReady() {
        activity.runOnUiThread { onReady() }
    }
}
