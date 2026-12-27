package com.palabrasfuncionales.app.ui

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import com.palabrasfuncionales.app.util.Speaker

/**
 * Home screen: the kids' game (assets/kids). The page is bundled with the app
 * and the WebView can load nothing else: network access and navigation are off.
 */
class KidsActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private var speaker: Speaker? = null

    @SuppressLint("SetJavaScriptEnabled") // only our own bundled page runs here
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
        super.onCreate(savedInstanceState)
        speaker = Speaker(this)

        web = WebView(this)
        web.settings.apply {
            javaScriptEnabled = true
            blockNetworkLoads = true
            allowFileAccess = false // assets are still readable
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
            textZoom = 100
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true
        }
        web.addJavascriptInterface(Bridge(), "Native")

        val root = FrameLayout(this)
        root.setBackgroundColor(FRAME_COLOR)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.updatePadding(left = bars.left, top = bars.top, right = bars.right, bottom = maxOf(bars.bottom, ime.bottom))
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // The game closes its own dialogs first; at its start screen the app closes.
                web.evaluateJavascript("window.onBack ? onBack() : false") { used -> if (used != "true") finish() }
            }
        })
        web.loadUrl(PAGE)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        speaker?.shutdown()
        speaker = null
        web.destroy()
        super.onDestroy()
    }

    /** What the page may ask the phone to do. Called on a WebView thread. */
    private inner class Bridge {
        private val prefs = applicationContext.getSharedPreferences("kids", Context.MODE_PRIVATE)

        @JavascriptInterface
        fun load(): String = prefs.getString(KEY_PROGRESS, null) ?: "{}"

        @JavascriptInterface
        fun save(json: String) {
            prefs.edit().putString(KEY_PROGRESS, json).apply()
        }

        @JavascriptInterface
        fun say(text: String, languageTag: String, slow: Boolean) {
            runOnUiThread { speaker?.speak(text, languageTag, slow) { } }
        }

        @JavascriptInterface
        fun hasVoice(languageTag: String): Boolean = speaker?.hasVoice(languageTag) ?: false

        @JavascriptInterface
        fun buzz() {
            runOnUiThread { web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
        }

        @JavascriptInterface
        fun openGrownups() {
            runOnUiThread { startActivity(Intent(this@KidsActivity, MainActivity::class.java)) }
        }
    }

    private companion object {
        const val PAGE = "file:///android_asset/kids/index.html"
        const val KEY_PROGRESS = "progress"
        const val FRAME_COLOR = 0xFF1C1850.toInt()
    }
}
