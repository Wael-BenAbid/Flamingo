package com.example.flamingoandroid.printing

import com.example.flamingoandroid.data.models.DailyReport
import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.data.models.TableOrderItem
import com.example.flamingoandroid.util.Shop
import com.example.flamingoandroid.util.ShopTotal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TicketTest {
    private val order = TableOrder(
        table_number = "Transat 4", server_name = "Karim", status = "paid",
        items = listOf(
            TableOrderItem(name = "Café crème", quantity = 2, unit_price = 4.5, notes = "Sans sucre"),
            TableOrderItem(name = "Salade méditerranéenne au thon et aux olives", quantity = 1, unit_price = 18.0),
        ),
        total_price = 27.0, grandTotal = 47.0, adults = 2, customAdultPrice = 10.0,
    )

    private fun text(ticket: Ticket, paper: PaperWidth) = String(EscPos.encode(ticket, paper), Charsets.US_ASCII)

    @Test
    fun accentsAndSymbolsBecomePrintable() {
        assertEquals("Cafe creme x 2 - 4,50 DT", TicketText.plain("Café crème × 2 — 4,50\u202FDT"))
        assertEquals("OEuf", TicketText.plain("Œuf").replace("Oe", "OE"))
    }

    @Test
    fun rowsFillThePaperAndKeepTheAmountWhole() {
        PaperWidth.entries.forEach { paper ->
            val rows = TicketText.row("1 x Salade mediterraneenne au thon et aux olives", "18,00 DT", paper.columns)
            assertTrue(rows.all { it.length <= paper.columns })
            assertEquals(paper.columns, rows.last().length)
            assertTrue(rows.last().endsWith("18,00 DT"))
        }
    }

    @Test
    fun wordLongerThanThePaperIsSplit() {
        assertTrue(TicketText.wrap("x".repeat(70), 32).all { it.length <= 32 })
    }

    @Test
    fun clientTicketShowsEntryItemsAndRecordedTotal() {
        val ticket = text(Tickets.client(order), PaperWidth.MM58)
        listOf("2 adultes", "20,00 DT", "2 x Cafe creme", "9,00 DT", "47,00 DT", "TICKET CLIENT").forEach {
            assertTrue(it, ticket.contains(it))
        }
    }

    @Test
    fun unpaidOrderIsMarkedAsSuch() {
        val ticket = text(Tickets.client(order.copy(status = "ready", grandTotal = null)), PaperWidth.MM80)
        assertTrue(ticket.contains("NON PAYEE"))
        assertTrue(ticket.contains("27,00 DT"))
    }

    @Test
    fun kitchenTicketHasNotesButNoPrice() {
        val ticket = text(Tickets.kitchen(order), PaperWidth.MM58)
        assertTrue(ticket.contains("Sans sucre"))
        assertFalse(ticket.contains("DT"))
    }

    @Test
    fun dailyReportTicketAddsUp() {
        val ticket = text(Tickets.dailyReport(DailyReport(
            totalRevenue = 254.0, totalProductCost = 40.0, totalWorkerAdvances = 30.0,
            totalWorkerPayments = 20.0, totalDailyCharges = 14.0, netProfit = 150.0,
            shopping = listOf(ShopTotal(Shop.HOUT, 62.5, emptyList())),
        ), "Mercredi 16 décembre 2026"), PaperWidth.MM80)
        assertTrue(ticket.contains("254,00 DT"))
        assertTrue(ticket.contains("150,00 DT"))
        assertTrue(ticket.contains("Achats Hout"))
        assertTrue(ticket.contains("62,50 DT"))
    }

    @Test
    fun onlyTheWidePaperIsCut() {
        val cut = "\u001DVB"
        assertTrue(text(Tickets.client(order), PaperWidth.MM80).contains(cut))
        assertFalse(text(Tickets.client(order), PaperWidth.MM58).contains(cut))
    }
}
