package com.example.flamingoandroid.printing

import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.data.models.TableOrderItem
import com.google.firebase.Timestamp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.Date

class KitchenQueueTest {
    private val noon = Calendar.getInstance().apply {
        set(2026, Calendar.DECEMBER, 26, 12, 0, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    private val minute = 60_000L
    private val roles = mapOf("pizza" to "cuisinier", "cola" to "barman", "eau" to null)

    private fun item(id: String, quantity: Int, notes: String = "") =
        TableOrderItem(item_id = id, name = id, quantity = quantity, notes = notes)
    private fun order(vararg items: TableOrderItem, status: String = "pending", at: String? = null, created: Long = noon) =
        TableOrder(id = "o", table_number = "Cabane 5", status = status, items = items.toList(),
            created_at = Timestamp(Date(created)), scheduled_time = at)
    private fun step(order: TableOrder, printed: PrintedOrder? = null, station: Station = Station.KITCHEN,
                     enabledAt: Long = noon - minute, now: Long = noon + minute) =
        KitchenQueue.step(order, printed, station, { roles[it.item_id] }, enabledAt, now)
    private fun List<TableOrderItem>.short() = map { it.name to it.quantity }

    @Test
    fun eachStationGetsItsItemsAndUnsortedOnesGoEverywhere() {
        val order = order(item("pizza", 2), item("cola", 1), item("eau", 1))
        assertEquals(listOf("pizza" to 2, "eau" to 1), step(order)!!.change!!.added.short())
        assertEquals(listOf("cola" to 1, "eau" to 1), step(order, station = Station.BAR)!!.change!!.added.short())
        assertEquals(3, step(order, station = Station.ALL)!!.change!!.added.size)
        assertNull(step(order(item("cola", 1))))
    }

    @Test
    fun aTicketIsNeverRepeated() {
        val printed = step(order(item("pizza", 2, "Sans sel")))!!.printed
        listOf("pending", "preparing", "ready").forEach { assertNull(step(order(item("pizza", 2, "Sans sel"), status = it), printed)) }
        assertNull("the website drops the notes", step(order(item("pizza", 2)), printed))
    }

    @Test
    fun onlyTheChangesArePrinted() {
        val printed = step(order(item("pizza", 2), item("eau", 1)))!!.printed
        val step = step(order(item("pizza", 3), item("cola", 1)), printed)!!
        assertEquals(listOf("pizza" to 1), step.change!!.added.short())
        assertEquals(listOf("eau" to 1), step.change!!.removed.short())
        assertNull(step(order(item("pizza", 3), item("cola", 1)), step.printed))
    }

    @Test
    fun removingADrinkDoesNotDisturbTheKitchen() {
        val printed = step(order(item("pizza", 1), item("cola", 1)))!!.printed
        assertNull(step(order(item("pizza", 1)), printed))
    }

    @Test
    fun cancellationIsAnnouncedOnceAndOnlyIfPrinted() {
        val printed = step(order(item("pizza", 2)))!!.printed
        val cancelled = order(item("pizza", 2), status = "cancelled")
        val step = step(cancelled, printed)!!
        assertEquals(listOf("pizza" to 2), step.change!!.removed.short())
        assertNull(step(cancelled, step.printed))
        assertNull(step(cancelled))
    }

    @Test
    fun paidOrderIsClosedEvenIfThePaymentIsCancelledLater() {
        val printed = step(order(item("pizza", 2)))!!.printed
        val closed = step(order(item("pizza", 2), status = "paid"), printed)!!
        assertNull(closed.change)
        assertNull(step(order(item("pizza", 2), status = "cancelled"), closed.printed))
        assertNull(step(order(item("pizza", 2), status = "paid")))
    }

    @Test
    fun ordersFromBeforeActivationAreOnlyRemembered() {
        val step = step(order(item("pizza", 1)), enabledAt = noon + minute)!!
        assertNull(step.change)
        assertEquals(listOf("pizza" to 1), step(order(item("pizza", 2)), step.printed, enabledAt = noon + minute)!!.change!!.added.short())
    }

    @Test
    fun scheduledOrderWaitsForItsTime() {
        val order = order(item("pizza", 1), at = "13:30")
        assertNull(step(order, now = noon + 89 * minute))
        assertNotNull(step(order, now = noon + 90 * minute)!!.change)
        assertNotNull("ordered before activation, served after",
            step(order, enabledAt = noon + 10 * minute, now = noon + 90 * minute)!!.change)
        assertNotNull(step(order(item("pizza", 1), at = ""))!!.change)
    }

    @Test
    fun ticketsSayWhatChanged() {
        fun text(change: KitchenChange) = String(EscPos.encode(Tickets.station(change, Station.KITCHEN), PaperWidth.MM80), Charsets.US_ASCII)
        val first = step(order(item("pizza", 2, "Sans sel")))!!
        val firstText = text(first.change!!)
        assertTrue(firstText.contains("2 x pizza") && firstText.contains("Sans sel") && firstText.contains("Cabane 5"))
        assertTrue(!firstText.contains("MODIFICATION") && !firstText.contains("DT"))
        assertTrue(text(step(order(item("pizza", 3)), first.printed)!!.change!!).let { it.contains("MODIFICATION") && it.contains("+ 1 x pizza") })
        assertTrue(text(step(order(item("pizza", 2), status = "cancelled"), first.printed)!!.change!!)
            .let { it.contains("ANNULATION") && it.contains("ANNULE 2 x pizza") })
    }
}
