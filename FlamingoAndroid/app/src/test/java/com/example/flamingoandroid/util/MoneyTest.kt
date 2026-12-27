package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
import org.junit.Test

class MoneyTest {

    @Test
    fun `dtToMillimes converts Double correctly`() {
        assertEquals(1000L, Money.dtToMillimes(1.0))
        assertEquals(12345L, Money.dtToMillimes(12.345))
        assertEquals(500L, Money.dtToMillimes(0.5))
        assertEquals(0L, Money.dtToMillimes(0.0))
    }

    @Test
    fun `dtToMillimes converts Long correctly`() {
        assertEquals(1000L, Money.dtToMillimes(1L))
        assertEquals(12000L, Money.dtToMillimes(12L))
    }

    @Test
    fun `dtToMillimes converts Int correctly`() {
        assertEquals(1000L, Money.dtToMillimes(1))
        assertEquals(12000L, Money.dtToMillimes(12))
    }

    @Test
    fun `dtToMillimes converts String correctly`() {
        assertEquals(12345L, Money.dtToMillimes("12.345"))
        assertEquals(500L, Money.dtToMillimes("0.5"))
    }

    @Test
    fun `millimesToDt converts correctly`() {
        assertEquals(1.0, Money.millimesToDt(1000L), 0.001)
        assertEquals(12.345, Money.millimesToDt(12345L), 0.001)
        assertEquals(0.5, Money.millimesToDt(500L), 0.001)
    }

    @Test
    fun `millimesToDt with scale`() {
        assertEquals(12.35, Money.millimesToDt(12345L, 2), 0.001)
        assertEquals(12.345, Money.millimesToDt(12345L, 4), 0.001)
    }

    @Test
    fun `calculateDiscountAmount`() {
        assertEquals(0L, Money.calculateDiscountAmount(10000L, 0))
        assertEquals(1000L, Money.calculateDiscountAmount(10000L, 10))
        assertEquals(2000L, Money.calculateDiscountAmount(10000L, 20))
        assertEquals(1500L, Money.calculateDiscountAmount(10000L, 15))
        assertEquals(500L, Money.calculateDiscountAmount(10000L, 5))
        assertEquals(0L, Money.calculateDiscountAmount(10000L, -5))
    }

    @Test
    fun `applyDiscount returns correct result`() {
        val result = Money.applyDiscount(10000L, 10)
        assertEquals(1000L, result.discountAmount)
        assertEquals(9000L, result.finalTotal)

        val noDiscount = Money.applyDiscount(10000L, 0)
        assertEquals(0L, noDiscount.discountAmount)
        assertEquals(10000L, noDiscount.finalTotal)
    }

    @Test
    fun `lineTotalMillimes`() {
        assertEquals(2000L, Money.lineTotalMillimes(1000L, 2))
        assertEquals(1500L, Money.lineTotalMillimes(500L, 3))
        assertEquals(0L, Money.lineTotalMillimes(1000L, 0))
    }

    @Test
    fun `orderTotalFromLines`() {
        val lines = listOf(
            Pair(1000L, 2),
            Pair(500L, 3)
        )
        assertEquals(3500L, Money.orderTotalFromLines(lines))
        assertEquals(0L, Money.orderTotalFromLines(emptyList()))
    }

    @Test
    fun `calculateEntryTotal`() {
        assertEquals(2500L, Money.calculateEntryTotal(2, 1, 1000L, 500L))
        assertEquals(1000L, Money.calculateEntryTotal(1, 0, 1000L, 500L))
        assertEquals(1000L, Money.calculateEntryTotal(0, 2, 1000L, 500L))
    }

    @Test
    fun `millimesEqual`() {
        assertTrue(Money.millimesEqual(1000L, 1000L))
        assertTrue(Money.millimesEqual(1000L, 1001L))
        assertFalse(Money.millimesEqual(1000L, 1002L))
        assertTrue(Money.millimesEqual(1000L, 1005L, 5L))
        assertFalse(Money.millimesEqual(1000L, 1006L, 5L))
    }

    @Test
    fun `isValidDiscountPercent`() {
        assertTrue(Money.isValidDiscountPercent(0))
        assertTrue(Money.isValidDiscountPercent(5))
        assertTrue(Money.isValidDiscountPercent(10))
        assertTrue(Money.isValidDiscountPercent(15))
        assertTrue(Money.isValidDiscountPercent(20))

        assertFalse(Money.isValidDiscountPercent(1))
        assertFalse(Money.isValidDiscountPercent(7))
        assertFalse(Money.isValidDiscountPercent(25))
        assertFalse(Money.isValidDiscountPercent(-5))
    }

    @Test
    fun `typed prices accept a comma or a point and refuse the rest`() {
        assertEquals(50.0, Money.parseTyped("50,00")!!, 0.0)
        assertEquals(12.5, Money.parseTyped(" 12.5 ")!!, 0.0)
        listOf("", ",", "1,2,3", "-5", "abc", "1,2345").forEach { assertEquals(it, null, Money.parseTyped(it)) }
        listOf(0.0, 50.0, 100.0, 12.5, 7.125).forEach { assertEquals(it, Money.parseTyped(Money.toTyped(it))!!, 0.0) }
        assertEquals("100", Money.toTyped(100.0))
    }
}
