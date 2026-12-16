package com.example.flamingoandroid.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Same cases as the web (lib/salaryCalculations.test.ts). */
class MonthlySalaryTest {
    private val days = mapOf("01" to "present", "02" to "present", "03" to "half", "04" to "absent", "05" to "off")

    private fun finance(
        month: String,
        days: Map<String, String> = this.days,
        advances: List<SalaryMovement> = emptyList(),
        penalties: List<SalaryMovement> = emptyList(),
        payments: List<SalaryMovement> = emptyList(),
    ) = MonthFinance(month, mapOf("w1" to days), advances, penalties, payments)

    @Test
    fun subtractsOnlyTheAmountsOfTheMonth() {
        val salary = finance(
            "2026-12",
            advances = listOf(SalaryMovement("w1", 30.0, "2026-12-05"), SalaryMovement("w1", 99.0, "2026-11-30"), SalaryMovement("w2", 7.0, "2026-12-05")),
            penalties = listOf(SalaryMovement("w1", 10.0, "2026-12-06")),
            payments = listOf(SalaryMovement("w1", 20.0, "2027-01-02", month = "2026-12")),
        ).salaryOf("w1", 40.0)!!
        assertEquals(2.5, salary.daysWorked, 0.0)
        assertEquals(100.0, salary.gross, 0.0)
        assertEquals(60.0, salary.net, 0.0)
        assertEquals(40.0, salary.remaining, 0.0)
        assertEquals(0.0, salary.overpaid, 0.0)
    }

    @Test
    fun salaryPaidLaterDoesNotCountForTheMonthOfItsDate() {
        val january = finance("2027-01", days = emptyMap(),
            payments = listOf(SalaryMovement("w1", 20.0, "2027-01-02", month = "2026-12")))
            .salaryOf("w1", 40.0)!!
        assertEquals(0.0, january.paid, 0.0)
        assertEquals(0.0, january.overpaid, 0.0)
    }

    @Test
    fun reportsWhatWasGivenBeyondTheSalary() {
        val salary = finance("2026-12", days = mapOf("01" to "present"),
            advances = listOf(SalaryMovement("w1", 50.0, "2026-12-05"))).salaryOf("w1", 40.0)!!
        assertEquals(0.0, salary.remaining, 0.0)
        assertEquals(10.0, salary.overpaid, 0.0)
    }

    @Test
    fun unknownCalendarGivesNoSalary() {
        assertNull(finance("2026-12").salaryOf("w9", 40.0))
    }
}
