package com.catalogo.util

import java.text.Normalizer
import java.util.Locale

object TextNormalizer {
    private val diacriticsRegex = Regex("\\p{InCombiningDiacriticalMarks}+")
    private val multiSpaceRegex = Regex("\\s+")
    private val nonSlugRegex = Regex("[^a-z0-9]+")

    /**
     * Genera name_key: sin tildes, minúsculas y sin espacios dobles.
     * Ej: "  Bebidas   Frías  " -> "bebidas frias"
     */
    fun toNameKey(input: String): String {
        val trimmed = input.trim()
        val decomposed = Normalizer.normalize(trimmed, Normalizer.Form.NFD)
        val withoutAccents = diacriticsRegex.replace(decomposed, "")
        return multiSpaceRegex
            .replace(withoutAccents.lowercase(Locale.ROOT), " ")
            .trim()
    }

    /**
     * Genera un ID legible cuando el cliente no envía uno.
     * Ej: "Coca-Cola 1.5L" -> "coca-cola-1-5l"
     */
    fun toSlugId(input: String): String {
        val key = toNameKey(input)
        return nonSlugRegex.replace(key, "-").trim('-').ifBlank {
            java.util.UUID.randomUUID().toString()
        }
    }
}
