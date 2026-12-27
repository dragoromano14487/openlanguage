package com.palabrasfuncionales.app

import com.palabrasfuncionales.app.net.OnlineTranslator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class OnlineParseTest {
    @Test
    fun parsesTranslationPronunciationAndDetectedLanguage() {
        val t = OnlineTranslator.parse("""[[["مرحبا","hello",null,null,10],[null,null,"marhaban"]],null,"en"]""")
        assertEquals("مرحبا", t.text)
        assertEquals("marhaban", t.translit)
        assertNull(t.sourceTranslit)
        assertEquals("en", t.detectedSource)
    }

    @Test
    fun joinsSegmentsAndReadsSourcePronunciation() {
        val t = OnlineTranslator.parse(
            """[[["Hello. ","Привет. ",null,null,3],["Bye","пока",null,null,3],[null,null,null,"Privet. poka"]],null,"ru"]"""
        )
        assertEquals("Hello. Bye", t.text)
        assertNull(t.translit)
        assertEquals("Privet. poka", t.sourceTranslit)
        assertEquals("ru", t.detectedSource)
    }
}
