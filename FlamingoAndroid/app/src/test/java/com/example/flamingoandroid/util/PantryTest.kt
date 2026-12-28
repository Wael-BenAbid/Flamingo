package com.example.flamingoandroid.util

import com.google.firebase.Timestamp
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same cases as the web (lib/ingredients.test.ts): both must give the same figures. */
class PantryTest {
    private val fruit = Ingredient(
        id = "f", name = "Fruits", shop = Shop.KHODHAR, unit = "kg", price = 3.5, portion = 0.5, portionGuests = 4.0,
        minimum = 2.0, counted = 4.0, countedDay = "2026-07-01", countedAt = Timestamp(1000, 0),
    )

    private fun line(id: String, shop: Shop, quantity: Double, price: Double = 3.5) = PurchaseLine(id, id, shop, "kg", quantity, price)

    private fun bought(at: Long, paidBy: Map<Shop, Double> = emptyMap(), vararg lines: PurchaseLine) =
        Purchase("p$at", "2026-07-01", lines.toList(), 0.0, paidBy.values.sum(), paidBy, "", "", Timestamp(at, 0))

    @Test
    fun `counts fractions of a kilo to the millime`() {
        assertEquals(28.75, Pantry.expected(listOf(line("a", Shop.KHODHAR, 2.5), line("b", Shop.HANOUT, 10.0, 2.0))), 0.0)
        assertEquals(0.3, Pantry.sum(listOf(0.1, 0.2)), 0.0)
        assertEquals(-5.5, bought(1).copy(paid = 55.0, expected = 60.5).difference, 0.0)
    }

    @Test
    fun `works out what is left from the last count`() {
        val purchases = listOf(bought(900, lines = arrayOf(line("f", Shop.KHODHAR, 50.0))), bought(1100, lines = arrayOf(line("f", Shop.KHODHAR, 6.0))))
        val guests = mapOf("2026-06-30" to 100, "2026-07-01" to 40, "2026-07-02" to 8, "2026-07-03" to 100)
        // 4 + 6 − 48 clients × 0,125
        assertEquals(StockLevel(4.0, 48, false), Pantry.level(fruit, purchases, guests, "2026-07-02"))
        assertEquals(StockLevel(0.0, 48, true), Pantry.level(fruit, emptyList(), guests, "2026-07-02"))
        assertEquals(10.0, Pantry.level(fruit.copy(portion = 0.0), purchases, guests, "2026-07-02").left, 0.0)
    }

    @Test
    fun `adds up the shopping of a day by shop`() {
        val morning = bought(1, mapOf(Shop.KHODHAR to 10.0, Shop.HOUT to 20.0), line("f", Shop.KHODHAR, 2.5), line("h", Shop.HOUT, 1.0))
        val noon = bought(2, mapOf(Shop.KHODHAR to 4.0), line("f", Shop.KHODHAR, 1.0))
        assertEquals(
            listOf(Triple(Shop.KHODHAR, 14.0, 3.5), Triple(Shop.HOUT, 20.0, 1.0)),
            Pantry.byShop(listOf(morning, noon)).map { Triple(it.shop, it.paid, it.items.first().quantity) },
        )
    }

    @Test
    fun `writes quantities in words`() {
        assertEquals("2,5 kg", Pantry.quantityText(2.5, "kg"))
        assertEquals("10 kg", Pantry.quantityText(10.0, "kg"))
        assertEquals("6 bottes", Pantry.quantityText(6.0, "botte"))
        assertEquals("1 botte", Pantry.quantityText(1.0, "botte"))
    }
}
