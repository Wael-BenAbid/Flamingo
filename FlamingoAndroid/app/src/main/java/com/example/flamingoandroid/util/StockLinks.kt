package com.example.flamingoandroid.util

import kotlin.math.floor

/** What a menu item takes out of the stock: 1 can for 1 sale, or 1 tub for 20 scoops. */
data class StockLink(val productId: String, val portions: Double)

/**
 * The menu linked to the stock (set on the website). Orders are not copied into the stock:
 * they are deducted when it is shown. Keep in sync with the web (lib/stock-links.ts).
 */
data class StockLinks(val links: Map<String, StockLink>, val rest: Map<String, Double>) {

    /** Pieces taken by the ordered items (item id to quantity). A piece counts once it is finished. */
    fun taken(items: List<Pair<String, Int>>): Map<String, Int> {
        val used = rest.toMutableMap()
        items.forEach { (item, quantity) ->
            links[item]?.takeIf { it.portions > 0 }?.let { used[it.productId] = (used[it.productId] ?: 0.0) + quantity / it.portions }
        }
        // 20 × 1/20 must make 1.
        return used.mapValues { (_, amount) -> floor(amount + 1e-6).toInt() }
    }

    val followed: Set<String> get() = links.values.map { it.productId }.toSet()
}
