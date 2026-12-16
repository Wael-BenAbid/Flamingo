package com.example.flamingoandroid.util

/**
 * Days worked in a month, from `workers/{id}/attendance_months/{yyyy-MM}`, the
 * calendar shared with the web. The older `attendance` collection only holds
 * days marked on Android, so it must not be used for pay.
 */
object Attendance {
    fun daysWorked(days: Map<String, String>): Double = days.values.sumOf {
        when (it.trim().lowercase()) {
            "present" -> 1.0
            "half" -> 0.5
            else -> 0.0
        }
    }

    /** Reads the `days` field as stored in Firestore; anything malformed is ignored. */
    fun daysFrom(raw: Any?): Map<String, String> =
        (raw as? Map<*, *>).orEmpty().entries
            .mapNotNull { (day, status) -> (status as? String)?.let { day.toString() to it } }
            .toMap()
}
