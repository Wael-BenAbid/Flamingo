package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

class FloorPlanTest {
    @Test
    fun everyTableGetsItsOwnCell() {
        for (count in listOf(0, 1, 6, 12, 60, 120)) {
            val layout = FloorPlan.resolve(count)
            assertEquals((1..count).toSet(), layout.keys)
            assertEquals(count, layout.values.toSet().size)
        }
    }

    @Test
    fun defaultPlanMatchesTheWeb() {
        // FlamingoWeb resolveLayout(8)
        val expected = listOf(0 to 0, 2 to 0, 4 to 0, 0 to 1, 2 to 1, 4 to 1, 0 to 2, 2 to 2)
        assertEquals(expected, FloorPlan.resolve(8).values.map { it.col to it.row })
    }

    @Test
    fun savedCellsStayWhenTablesAreAdded() {
        val saved = mapOf(1 to PlanCell(5, 2), 2 to PlanCell(0, 0))
        val layout = FloorPlan.resolve(4, saved)
        assertEquals(saved, layout.filterKeys { it <= 2 })
        assertEquals(4, layout.values.toSet().size)
    }

    @Test
    fun malformedOrDuplicateCellsAreRepaired() {
        val raw = mapOf(
            "1" to mapOf("col" to 1L, "row" to 1L),
            "2" to mapOf("col" to 1L, "row" to 1L),
            "3" to mapOf("col" to 6L, "row" to 0L),
            "4" to "oops",
            "x" to mapOf("col" to 0L, "row" to 0L),
            "9" to mapOf("col" to 0L, "row" to 0L),
        )
        val layout = FloorPlan.resolve(4, FloorPlan.fromFirestore(raw))
        assertEquals(setOf(1, 2, 3, 4), layout.keys)
        assertEquals(PlanCell(1, 1), layout[1])
        assertEquals(4, layout.values.toSet().size)
        assertEquals(emptyMap<Int, PlanCell>(), FloorPlan.fromFirestore("nonsense"))
        assertEquals(emptyMap<Int, PlanCell>(), FloorPlan.fromFirestore(null))
    }

    @Test
    fun moveSwapsAndIgnoresTheOutside() {
        val layout = mapOf(1 to PlanCell(0, 0), 2 to PlanCell(2, 0))
        assertEquals(PlanCell(4, 1), FloorPlan.move(layout, 1, PlanCell(4, 1))[1])
        assertEquals(mapOf(1 to PlanCell(2, 0), 2 to PlanCell(0, 0)), FloorPlan.move(layout, 1, PlanCell(2, 0)))
        assertSame(layout, FloorPlan.move(layout, 1, PlanCell(-1, 0)))
    }

    @Test
    fun firestoreRoundTrip() {
        val layout = FloorPlan.resolve(7)
        assertEquals(layout, FloorPlan.fromFirestore(FloorPlan.toFirestore(layout)))
        assertEquals(6, FloorPlan.rows(mapOf(1 to PlanCell(0, 4)), editing = true))
    }
}
