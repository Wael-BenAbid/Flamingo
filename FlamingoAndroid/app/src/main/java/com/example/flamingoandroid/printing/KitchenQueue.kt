package com.example.flamingoandroid.printing

import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.data.models.TableOrderItem
import java.util.Calendar

/** What a printer receives. `role` is the menu category's `target_role`. */
enum class Station(val label: String, val role: String?) {
    KITCHEN("Cuisine", "cuisinier"),
    BAR("Bar", "barman"),
    ALL("Cuisine et bar", null),
}

data class PrintedItem(val name: String, val quantity: Int)

/** What already came out on paper for one order. `closed` once it is paid. */
data class PrintedOrder(val createdAt: Long, val items: Map<String, PrintedItem>, val closed: Boolean = false)

data class KitchenChange(
    val order: TableOrder,
    val added: List<TableOrderItem>,
    val removed: List<TableOrderItem>,
    val isNew: Boolean,
)

/** `change` is null when there is only something to remember, nothing to print. */
data class KitchenStep(val change: KitchenChange?, val printed: PrintedOrder)

/** Decides what must be printed by comparing an order with what was already printed. */
object KitchenQueue {
    private val ACTIVE = setOf("pending", "preparing", "ready")

    fun step(
        order: TableOrder,
        printed: PrintedOrder?,
        station: Station,
        roleOf: (TableOrderItem) -> String?,
        enabledAt: Long,
        now: Long,
    ): KitchenStep? {
        if (printed?.closed == true) return null
        val status = order.status.lowercase()
        if (status !in ACTIVE && status != "cancelled") return printed?.let { KitchenStep(null, it.copy(closed = true)) }

        val created = order.created_at?.toDate()?.time ?: now
        val dueAt = maxOf(created, scheduledAt(order, created) ?: created)
        // Same rule as the kitchen screen: a scheduled order appears at its time.
        if (printed == null && scheduledAt(order, created) != null && dueAt > now) return null

        val items = if (status == "cancelled") emptyList() else order.items.filter { it.quantity > 0 && it.name.isNotBlank() }
        val wanted = items.groupBy(::key).mapValues { (_, lines) -> lines.sumOf { it.quantity } }
        val mine = items.filter { item ->
            val role = roleOf(item)
            station.role == null || role.isNullOrBlank() || role == station.role
        }
        val before = printed?.items.orEmpty()

        // Items are compared without their notes: the website drops notes when it edits an order.
        val added = if (printed == null) mine else mine.groupBy(::key).mapNotNull { (key, lines) ->
            val more = lines.sumOf { it.quantity } - (before[key]?.quantity ?: 0)
            if (more > 0) lines.last().copy(quantity = more) else null
        }
        val removed = before.mapNotNull { (key, item) ->
            val less = item.quantity - (wanted[key] ?: 0)
            if (less > 0) TableOrderItem(name = item.name, quantity = less) else null
        }
        if (added.isEmpty() && removed.isEmpty()) return null

        val after = before.mapValues { (key, item) -> item.copy(quantity = minOf(item.quantity, wanted[key] ?: 0)) }
            .filterValues { it.quantity > 0 } +
            mine.groupBy(::key).mapValues { (_, lines) -> PrintedItem(lines.last().name, lines.sumOf { it.quantity }) }
        // Orders already there when printing is switched on are known to the kitchen.
        val alreadyKnown = printed == null && dueAt < enabledAt
        return KitchenStep(
            if (alreadyKnown) null else KitchenChange(order, added, removed, isNew = printed == null),
            PrintedOrder(created, after),
        )
    }

    private fun key(item: TableOrderItem) = item.item_id.ifBlank { item.name.trim() }

    private fun scheduledAt(order: TableOrder, created: Long): Long? {
        val parts = order.scheduled_time?.split(":") ?: return null
        val hour = parts.getOrNull(0)?.toIntOrNull()?.takeIf { it in 0..23 } ?: return null
        val minute = parts.getOrNull(1)?.toIntOrNull()?.takeIf { it in 0..59 } ?: return null
        return Calendar.getInstance().apply {
            timeInMillis = created
            set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }
}
