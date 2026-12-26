package com.example.flamingoandroid.util

/**
 * Revenue of one day. Keep in sync with the web (src/lib/daily-revenue.ts).
 *
 * A payment stores its full total (entry + orders - discount) as `grandTotal`
 * on the table order. Walk-in payments also write a `walkin_entry` sale for
 * the entry fee, which is therefore already included: it only counts on its
 * own when the table has no paid order that day. Cancelling a payment keeps
 * that sale, so the voided tables never count on their own.
 */
object DailyRevenue {
    const val ENTRY_SOURCE = "walkin_entry"

    private fun key(table: String?) = table.orEmpty().trim().lowercase()

    /** Both lists hold (table label, amount in DT); a table may appear several times. */
    fun total(
        paidOrders: List<Pair<String?, Double>>,
        entrySales: List<Pair<String?, Double>>,
        voidedTables: List<String?> = emptyList(),
    ): Double {
        val settled = (paidOrders.map { it.first } + voidedTables).map(::key).toSet()
        return paidOrders.sumOf { it.second.coerceAtLeast(0.0) } +
            entrySales.filter { key(it.first) !in settled }.sumOf { it.second.coerceAtLeast(0.0) }
    }
}
