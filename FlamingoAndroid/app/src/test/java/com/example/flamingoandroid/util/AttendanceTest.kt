package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Test

class AttendanceTest {
    @Test
    fun countsFullAndHalfDaysOnly() {
        val days = (1..10).associate { "%02d".format(it) to "present" } +
            mapOf("11" to "half", "12" to "absent", "13" to "off", "14" to "Present")
        assertEquals(11.5, Attendance.daysWorked(days), 0.0)
    }

    @Test
    fun ignoresMalformedData() {
        assertEquals(mapOf("01" to "present"), Attendance.daysFrom(mapOf("01" to "present", "02" to 3L, "03" to null)))
        assertEquals(0.0, Attendance.daysWorked(Attendance.daysFrom("nonsense")), 0.0)
        assertEquals(0.0, Attendance.daysWorked(Attendance.daysFrom(null)), 0.0)
    }
}
