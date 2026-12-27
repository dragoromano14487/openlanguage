package com.palabrasfuncionales.app.util

import java.security.MessageDigest

/**
 * Where the recordings made by tools/build_voices.py live in the assets.
 * Each clip is named after the text it says, so there is no index to keep in step.
 */
object VoiceClips {
    private const val NAME_BYTES = 8

    /** Must match key() in tools/build_voices.py. */
    fun path(text: String, languageTag: String): String {
        val hash = MessageDigest.getInstance("SHA-256").digest(text.trim().toByteArray(Charsets.UTF_8))
        return folder(languageTag) + "/" + hash.take(NAME_BYTES).joinToString("") { "%02x".format(it) } + ".ogg"
    }

    /** Present only when every text of that language has been recorded. */
    fun completeMarker(languageTag: String): String = folder(languageTag) + "/complete"

    private fun folder(languageTag: String) = "voices/" + languageTag.substringBefore('-').lowercase()
}
