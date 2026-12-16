package com.example.flamingoandroid.printing

import java.text.Normalizer

/** One printed line. The same ticket feeds the small Bluetooth printer and Android printing. */
sealed interface TicketLine {
    data class Text(val text: String, val centered: Boolean = false, val bold: Boolean = false, val big: Boolean = false) : TicketLine
    data class Row(val left: String, val right: String, val bold: Boolean = false, val big: Boolean = false) : TicketLine
    data object Separator : TicketLine
}

data class Ticket(val lines: List<TicketLine>)

/** Paper roll. `columns` is the number of normal characters per line. */
enum class PaperWidth(val mm: Int, val columns: Int) {
    MM58(58, 32),
    MM80(80, 48),
}

/** Lays a ticket out in fixed-width text. */
object TicketText {
    /** Small printers disagree on accent tables: plain letters print correctly on all of them. */
    fun plain(text: String): String = Normalizer.normalize(
        text.replace("œ", "oe").replace("Œ", "OE").replace("×", "x").replace("’", "'")
            .replace(Regex("[–—−]"), "-").replace("·", "-").replace("…", "...")
            .replace(Regex("[\\u00A0\\u202F\\u2009]"), " "),
        Normalizer.Form.NFD,
    ).replace(Regex("\\p{Mn}+"), "").replace(Regex("[^\\x20-\\x7E]"), "?")

    fun wrap(text: String, columns: Int): List<String> {
        val lines = mutableListOf<String>()
        var current = ""
        text.split(' ').filter { it.isNotEmpty() }.flatMap { it.chunked(columns) }.forEach { word ->
            current = when {
                current.isEmpty() -> word
                current.length + 1 + word.length <= columns -> "$current $word"
                else -> { lines += current; word }
            }
        }
        if (current.isNotEmpty() || lines.isEmpty()) lines += current
        return lines
    }

    /** Label on the left, amount on the right; a long label wraps and the amount stays whole. */
    fun row(left: String, right: String, columns: Int): List<String> {
        if (right.length >= columns - 4) return wrap(left, columns) + wrap(right, columns).map { it.padStart(columns) }
        val lines = wrap(left, columns - right.length - 1)
        return lines.dropLast(1) + (lines.last().padEnd(columns - right.length) + right)
    }
}
