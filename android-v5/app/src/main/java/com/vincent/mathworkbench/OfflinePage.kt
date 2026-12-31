package com.vincent.mathworkbench

import java.io.InputStream
import java.util.concurrent.atomic.AtomicLong

// Each revision (stem, hint, solution) has a different URL. No markup goes into
// the URL. Relative fonts, stylesheets and images resolve inside /assets/.
internal class OfflinePage(html: String) {
    private val bytes = html.toByteArray(Charsets.UTF_8)
    val url = "https://appassets.androidplatform.net/assets/lesson-${ids.incrementAndGet()}.html"

    fun open(request: String): InputStream? =
        if (request == url) bytes.inputStream() else null

    private companion object {
        val ids = AtomicLong()
    }
}
