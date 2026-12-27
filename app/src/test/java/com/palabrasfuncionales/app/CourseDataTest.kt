package com.palabrasfuncionales.app

import com.palabrasfuncionales.app.data.DictionaryRepository
import com.palabrasfuncionales.app.data.Languages
import com.palabrasfuncionales.app.vocab.VocabRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Checks the bundled data itself: the five languages, nothing missing, nothing extra. */
class CourseDataTest {
    private val assets = File("src/main/assets")
    private val five = setOf("fr", "it", "pt", "ru", "ar")

    @Test
    fun onlyTheFiveGuidesAreBundled() {
        assertEquals(five, Languages.dictionary.map { it.code }.toSet())
        assertEquals(five.map { "$it.json" }.toSet(), File(assets, "dict").list()!!.toSet())
    }

    @Test
    fun everyWordIsTranslatedIntoEveryLanguage() {
        val items = VocabRepository.parseItems(File(assets, "vocab/core.json").readText())
        for (code in five) {
            val words = VocabRepository.parseWords(File(assets, "vocab/$code.json").readText())
            assertEquals(code, items.map { it.id }.toSet(), words.keys)
            assertTrue(code, words.values.none { it.text.isBlank() })
            if (code == "ar" || code == "ru") assertTrue(code, words.values.none { it.translit == null })
        }
    }

    @Test
    fun everyDictionaryEntryHasAMeaning() {
        for (code in five) {
            val pack = DictionaryRepository.parse(code, File(assets, "dict/$code.json").readText())
            assertTrue(code, pack.entries.size > 200)
            assertTrue(code, pack.entries.none { it.spanish.isBlank() })
        }
    }

    @Test
    fun everyArabicExampleCanBeHeardAndRead() {
        val pack = DictionaryRepository.parse("ar", File(assets, "dict/ar.json").readText())
        assertTrue(pack.entries.count { it.example != null } > 150)
        assertTrue(pack.entries.all { (it.example == null) == (it.exampleTranslit == null) })
    }
}
