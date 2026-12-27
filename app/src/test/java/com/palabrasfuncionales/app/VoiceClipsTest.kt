package com.palabrasfuncionales.app

import com.palabrasfuncionales.app.util.VoiceClips
import org.junit.Assert.assertEquals
import org.junit.Test

/** The names must be the ones tools/build_voices.py gives the files. */
class VoiceClipsTest {
    @Test
    fun namesMatchTheRecorder() {
        assertEquals("voices/fr/4bc37336caf2a8fe.ogg", VoiceClips.path("Tu veux de l'eau ?", "fr-FR"))
        assertEquals("voices/ar/85fcb04d12e31be9.ogg", VoiceClips.path("كِتَاب", "ar"))
        assertEquals("voices/ru/e58f1e8c55fa105b.ogg", VoiceClips.path(" привет ", "ru-RU"))
        assertEquals("voices/pt/complete", VoiceClips.completeMarker("pt-BR"))
    }
}
