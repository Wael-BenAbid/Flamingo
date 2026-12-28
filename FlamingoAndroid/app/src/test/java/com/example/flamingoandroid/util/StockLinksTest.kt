package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Test

/** The same cases as the web (lib/stock-links.test.ts). */
class StockLinksTest {
    private val links = StockLinks(
        links = mapOf("coca" to StockLink("p-coca", 1.0), "boule" to StockLink("p-bac", 20.0), "coupe" to StockLink("p-bac", 5.0)),
        rest = emptyMap(),
    )

    @Test
    fun `counts linked items, not the dishes`() {
        assertEquals(mapOf("p-coca" to 3), links.taken(listOf("coca" to 2, "loup" to 4, "coca" to 1)))
    }

    @Test
    fun `counts a tub once it is finished`() {
        assertEquals(0, links.taken(listOf("boule" to 19))["p-bac"])
        assertEquals(1, links.taken(List(20) { "boule" to 1 })["p-bac"])
        assertEquals(1, links.copy(rest = mapOf("p-bac" to 0.95)).taken(listOf("boule" to 1, "coupe" to 2))["p-bac"])
    }
}
