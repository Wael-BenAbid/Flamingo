package com.example.flamingoandroid.util

import com.google.firebase.Timestamp
import java.math.BigDecimal
import java.math.RoundingMode

/*
 * What the kitchen buys. Keep in sync with the web (lib/ingredients.ts).
 * What is left is never stored: it is worked out from the last count.
 */

/** The shop something comes from. */
enum class Shop(val id: String, val label: String, val about: String) {
    KHODHAR("khodhar", "Khodhar", "légumes et fruits"),
    HANOUT("hanout", "Hanout", "épicerie"),
    HOUT("hout", "Hout", "poisson"),
    AUTRES("autres", "Autres", "viande, pain, charbon…");

    companion object {
        fun of(id: String?) = entries.find { it.id == id } ?: AUTRES
    }
}

data class Ingredient(
    val id: String,
    val name: String,
    val shop: Shop,
    val unit: String,
    /** Usual price of one unit, in dinars. */
    val price: Double,
    /** "0,5 kg for 4 clients". 0: not worked out from the clients. */
    val portion: Double,
    val portionGuests: Double,
    val minimum: Double,
    /** What was really there on the morning of [countedDay]. */
    val counted: Double,
    val countedDay: String,
    val countedAt: Timestamp?,
) {
    val perGuest: Double get() = if (portion > 0 && portionGuests > 0) portion / portionGuests else 0.0
}

data class PurchaseLine(
    val ingredientId: String,
    val name: String,
    val shop: Shop,
    val unit: String,
    val quantity: Double,
    val price: Double,
) {
    val totalMillimes: Long get() = Math.round(Money.dtToMillimes(price) * quantity)
}

/** One round of shopping. */
data class Purchase(
    val id: String,
    val date: String,
    val lines: List<PurchaseLine>,
    val expected: Double,
    val paid: Double,
    val paidBy: Map<Shop, Double>,
    val note: String,
    val addedBy: String,
    val createdAt: Timestamp?,
    /** Still on its way to the server. */
    val pending: Boolean = false,
) {
    val difference: Double get() = Money.millimesToDt(Money.dtToMillimes(paid) - Money.dtToMillimes(expected))
}

data class StockLevel(val left: Double, val people: Int, val low: Boolean)

/** A day's shopping in one shop. */
data class ShopTotal(val shop: Shop, val paid: Double, val items: List<PurchaseLine>)

object Pantry {
    val UNITS = listOf("kg", "L", "pièce", "botte", "paquet", "caisse")

    /** 0.1 + 0.2 must read 0,3. */
    private fun tidy(quantity: Double) = Math.round(quantity * 1000) / 1000.0

    /** "2,5 kg", "6 bottes" */
    fun quantityText(quantity: Double, unit: String): String {
        val number = BigDecimal.valueOf(quantity).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString().replace('.', ',')
        return "$number $unit" + if (unit.length > 2 && quantity >= 2) "s" else ""
    }

    fun expected(lines: List<PurchaseLine>): Double = Money.millimesToDt(lines.sumOf { it.totalMillimes })

    fun sum(amounts: Collection<Double>): Double = Money.millimesToDt(amounts.sumOf { Money.dtToMillimes(it) })

    /** Counted in the morning, plus what was bought since, minus what the clients ate since that day. */
    fun level(ingredient: Ingredient, purchases: List<Purchase>, guests: Map<String, Int>, today: String): StockLevel {
        val since = ingredient.countedAt
        val bought = purchases
            .filter { since != null && (it.createdAt == null || it.createdAt > since) }
            .sumOf { p -> p.lines.filter { it.ingredientId == ingredient.id }.sumOf { it.quantity } }
        val people = guests.filterKeys { it >= ingredient.countedDay && it <= today }.values.sum()
        val left = maxOf(0.0, tidy(ingredient.counted + bought - tidy(people * ingredient.perGuest)))
        return StockLevel(left, people, left <= ingredient.minimum)
    }

    fun byShop(purchases: List<Purchase>): List<ShopTotal> {
        val lines = purchases.flatMap { it.lines }
        return Shop.entries.mapNotNull { shop ->
            val items = lines.filter { it.shop == shop }.groupBy { it.ingredientId }
                .map { (_, same) -> same.first().copy(quantity = tidy(same.sumOf { it.quantity })) }
            if (items.isEmpty()) null else ShopTotal(shop, sum(purchases.map { it.paidBy[shop] ?: 0.0 }), items)
        }
    }
}
