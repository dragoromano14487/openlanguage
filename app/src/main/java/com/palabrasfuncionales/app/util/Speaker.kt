package com.palabrasfuncionales.app.util

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.speech.tts.TextToSpeech
import java.io.IOException
import java.util.Locale

/**
 * Says words and sentences: first with the recordings bundled in assets/voices,
 * then, for any other text, with the system text-to-speech engine.
 */
class Speaker(context: Context) : TextToSpeech.OnInitListener {
    private val assets = context.applicationContext.assets
    private var player: MediaPlayer? = null
    private var tts: TextToSpeech? = TextToSpeech(context.applicationContext, this)
    private var ready = false
    private var closed = false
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

    /** [callback] receives false when there is no recording and no voice installed for that language. */
    fun speak(text: String, languageTag: String, slow: Boolean = false, callback: (Boolean) -> Unit) {
        if (closed) return
        pending = null
        onResult = callback
        if (playClip(text, languageTag, slow)) {
            tts?.stop()
            callback(true)
            return
        }
        if (!ready) {
            pending = Triple(text, languageTag, slow)
            return
        }
        callback(doSpeak(text, languageTag, slow))
    }

    /** True when the whole course is recorded in that language, or the phone has a voice for it. */
    fun hasVoice(languageTag: String): Boolean {
        if (isRecorded(languageTag)) return true
        val engine = tts ?: return false
        return ready && engine.isLanguageAvailable(Locale.forLanguageTag(languageTag)) >= TextToSpeech.LANG_AVAILABLE
    }

    private fun isRecorded(languageTag: String): Boolean = try {
        assets.open(VoiceClips.completeMarker(languageTag)).close()
        true
    } catch (e: IOException) {
        false
    }

    /** False when that text has no recording. */
    private fun playClip(text: String, languageTag: String, slow: Boolean): Boolean {
        val p = player ?: MediaPlayer().also { player = it }
        p.reset() // also stops the previous clip
        return try {
            assets.openFd(VoiceClips.path(text, languageTag)).use { fd ->
                p.setAudioAttributes(ATTRIBUTES)
                p.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
            }
            p.prepare()
            if (slow) p.playbackParams = p.playbackParams.setSpeed(SLOW_CLIP_SPEED)
            p.start()
            true
        } catch (e: IOException) {
            false
        } catch (e: IllegalStateException) {
            false
        }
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
        closed = true
        pending = null
        onResult = null
        player?.release()
        player = null
        tts?.stop()
        tts?.shutdown()
        tts = null
    }

    private companion object {
        const val SLOW_RATE = 0.55f

        /** Recordings are already a little slow, and stretch badly below this. */
        const val SLOW_CLIP_SPEED = 0.7f

        val ATTRIBUTES: AudioAttributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
    }
}
