package com.example.flamingoandroid.printing

import java.io.ByteArrayOutputStream

/** ESC/POS, the command language of small receipt printers. */
object EscPos {
    private val INIT = byteArrayOf(0x1B, 0x40)
    private val CUT = byteArrayOf(0x1D, 0x56, 0x42, 0x00)

    private fun align(centered: Boolean) = byteArrayOf(0x1B, 0x61, if (centered) 1 else 0)
    private fun bold(on: Boolean) = byteArrayOf(0x1B, 0x45, if (on) 1 else 0)
    private fun size(big: Boolean) = byteArrayOf(0x1D, 0x21, if (big) 0x11 else 0)

    fun encode(ticket: Ticket, paper: PaperWidth): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(INIT)
        fun print(lines: List<String>, centered: Boolean, bold: Boolean, big: Boolean) {
            out.write(align(centered)); out.write(bold(bold)); out.write(size(big))
            lines.forEach { out.write((it + "\n").toByteArray(Charsets.US_ASCII)) }
        }
        ticket.lines.forEach { line ->
            when (line) {
                is TicketLine.Text -> print(
                    TicketText.wrap(TicketText.plain(line.text), columns(paper, line.big)), line.centered, line.bold, line.big)
                is TicketLine.Row -> print(
                    TicketText.row(TicketText.plain(line.left), TicketText.plain(line.right), columns(paper, line.big)),
                    false, line.bold, line.big)
                TicketLine.Separator -> print(listOf("-".repeat(paper.columns)), false, false, false)
            }
        }
        out.write(size(false)); out.write(bold(false))
        out.write("\n\n\n\n".toByteArray(Charsets.US_ASCII))
        // 58 mm portable printers have no cutter: the paper is torn by hand.
        if (paper == PaperWidth.MM80) out.write(CUT)
        return out.toByteArray()
    }

    /** Double-size characters take two columns. */
    private fun columns(paper: PaperWidth, big: Boolean) = if (big) paper.columns / 2 else paper.columns
}
