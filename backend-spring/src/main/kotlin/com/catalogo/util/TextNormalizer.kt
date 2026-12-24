package com.catalogo.util

import java.text.Normalizer
import java.util.Locale
import java.util.UUID

object TextNormalizer {
    private val diacriticsRegex = Regex("\\p{InCombiningDiacriticalMarks}+")
    private val multiSpaceRegex = Regex("\\s+")
    private val nonSlugRegex = Regex("[^a-z0-9]+")

    fun toNameKey(input: String): String {
        val decomposed = Normalizer.normalize(input.trim(), Normalizer.Form.NFD)
        val withoutAccents = diacriticsRegex.replace(decomposed, "")
        return multiSpaceRegex.replace(withoutAccents.lowercase(Locale.ROOT), " ").trim()
    }

    fun toSlugId(input: String): String {
        val key = toNameKey(input)
        return nonSlugRegex.replace(key, "-").trim('-').ifBlank { UUID.randomUUID().toString() }
    }
}
