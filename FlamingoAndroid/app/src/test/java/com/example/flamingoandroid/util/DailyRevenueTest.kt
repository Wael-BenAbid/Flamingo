package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Test

/** Same cases as FlamingoWeb src/lib/daily-revenue.test.ts */
class DailyRevenueTest {
    private val orders = listOf("Transat 1" to 58.0, "Transat 1" to 40.0, "Cabane 2" to 66.0, "Table 9" to 90.0)

    @Test
    fun countsEveryPaymentEvenTwoOnTheSameTable() =
        assertEquals(164.0, DailyRevenue.total(orders.take(3), emptyList()), 0.0)

    @Test
    fun walkInEntryIsNotCountedTwice() =
        assertEquals(254.0, DailyRevenue.total(orders, listOf("table 9 " to 60.0)), 0.0)

    @Test
    fun entryWithoutPaidOrderStillCounts() =
        assertEquals(314.0, DailyRevenue.total(orders, listOf("Table 3" to 60.0)), 0.0)

    @Test
    fun entryOfACancelledPaymentIsDropped() {
        assertEquals(0.0, DailyRevenue.total(emptyList(), listOf("Table 9" to 60.0), listOf("table 9")), 0.0)
        assertEquals(314.0, DailyRevenue.total(orders, listOf("Table 3" to 60.0), listOf("Table 5")), 0.0)
    }

    @Test
    fun emptyDay() = assertEquals(0.0, DailyRevenue.total(emptyList(), emptyList()), 0.0)
}
