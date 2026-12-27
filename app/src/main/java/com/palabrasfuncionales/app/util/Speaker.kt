package com.palabrasfuncionales.app.util

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/** Thin wrapper around the system text-to-speech engine. */
class Speaker(context: Context) : TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = TextToSpeech(context.applicationContext, this)
    private var ready = false
    private var pending: Triple<String, String, Boolean>? = null
    private var onResult: ((Boolean) -> Unit)? = null

    override fun onInit(status: Int) {
        ready = status == TextToSpeech.SUCCESS
        val p = pending
        pending = null
        if (p != null) {
            val ok = ready && doSpeak(p.first, p.second, p.third)
            onResult?.invoke(ok)
        }
    }

    /** [callback] receives false when no voice is installed for that language. */
    fun speak(text: String, languageTag: String, slow: Boolean = false, callback: (Boolean) -> Unit) {
        onResult = callback
        if (!ready) {
            pending = Triple(text, languageTag, slow)
            return
        }
        callback(doSpeak(text, languageTag, slow))
    }

    /** False until the engine has started, or when that language has no voice installed. */
    fun hasVoice(languageTag: String): Boolean {
        val engine = tts ?: return false
        return ready && engine.isLanguageAvailable(Locale.forLanguageTag(languageTag)) >= TextToSpeech.LANG_AVAILABLE
    }

    private fun doSpeak(text: String, languageTag: String, slow: Boolean): Boolean {
        val engine = tts ?: return false
        val result = engine.setLanguage(Locale.forLanguageTag(languageTag))
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) return false
        engine.setSpeechRate(if (slow) SLOW_RATE else 1f)
        engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "palabras")
        return true
    }

    fun shutdown() {
        onResult = null
        tts?.stop()
        tts?.shutdown()
        tts = null
    }

    private companion object {
        const val SLOW_RATE = 0.55f
    }
}
