package com.example.flamingoandroid.util

/** A cell of the floor plan, counted from 0. */
data class PlanCell(val col: Int, val row: Int)

/**
 * Floor plan of one area. Same rules and same Firestore format as the web app
 * (FlamingoWeb/src/lib/floor-plan.ts): `layout: { "1": { col, row }, … }` on
 * the position document, keyed by table number. Keep both in sync.
 */
object FloorPlan {
    const val COLUMNS = 6
    private const val MIN_ROWS = 3
    private const val MAX_ROWS = 40

    private fun isValid(cell: PlanCell) = cell.col in 0 until COLUMNS && cell.row in 0 until MAX_ROWS

    private fun parse(value: Any?): PlanCell? {
        val map = value as? Map<*, *> ?: return null
        val col = map["col"] as? Number ?: return null
        val row = map["row"] as? Number ?: return null
        if (col.toDouble() % 1.0 != 0.0 || row.toDouble() % 1.0 != 0.0) return null
        return PlanCell(col.toInt(), row.toInt()).takeIf(::isValid)
    }

    /** Reads whatever Firestore holds; anything malformed is ignored. */
    fun fromFirestore(raw: Any?): Map<Int, PlanCell> =
        (raw as? Map<*, *>).orEmpty().mapNotNull { (key, value) ->
            val number = key.toString().toIntOrNull()
            val cell = parse(value)
            if (number != null && cell != null) number to cell else null
        }.toMap()

    fun toFirestore(layout: Map<Int, PlanCell>): Map<String, Map<String, Int>> =
        layout.entries.associate { (number, cell) -> number.toString() to mapOf("col" to cell.col, "row" to cell.row) }

    /** A cell for every table 1..count: the saved one when valid, else the next free one. */
    fun resolve(count: Int, saved: Map<Int, PlanCell> = emptyMap()): Map<Int, PlanCell> {
        val layout = sortedMapOf<Int, PlanCell>()
        val taken = mutableSetOf<PlanCell>()
        for (n in 1..count) {
            val cell = saved[n] ?: continue
            if (isValid(cell) && taken.add(cell)) layout[n] = cell
        }
        // Every other column first, so a new plan has aisles; then any gap.
        val rows = (count + COLUMNS - 1) / COLUMNS * 2 + MIN_ROWS
        val free = sequence {
            for (start in 0..1) for (row in 0 until rows) for (col in start until COLUMNS step 2) yield(PlanCell(col, row))
        }.iterator()
        for (n in 1..count) {
            if (n in layout) continue
            while (free.hasNext()) {
                val cell = free.next()
                if (taken.add(cell)) {
                    layout[n] = cell
                    break
                }
            }
        }
        return layout
    }

    /** Moves a table; if the target cell is occupied the two tables swap. */
    fun move(layout: Map<Int, PlanCell>, table: Int, target: PlanCell): Map<Int, PlanCell> {
        val from = layout[table] ?: return layout
        if (!isValid(target) || from == target) return layout
        val other = layout.entries.firstOrNull { it.key != table && it.value == target }?.key
        return layout + (table to target) + (if (other != null) mapOf(other to from) else emptyMap())
    }

    /** Rows to draw; while editing, one spare row is always available below. */
    fun rows(layout: Map<Int, PlanCell>, editing: Boolean = false): Int {
        val used = layout.values.maxOfOrNull { it.row + 1 } ?: 0
        return minOf(MAX_ROWS, if (editing) maxOf(MIN_ROWS, used + 1) else maxOf(1, used))
    }
}
