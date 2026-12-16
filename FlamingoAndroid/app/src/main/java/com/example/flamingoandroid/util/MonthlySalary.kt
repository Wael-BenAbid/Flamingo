package com.example.flamingoandroid.util

import kotlin.math.max
import kotlin.math.round

/** A dated amount of an employee: advance, penalty or salary payment. */
data class SalaryMovement(
    val workerId: String,
    val amount: Double,
    val date: String,
    val month: String = "",
) {
    /**
     * Month the amount counts for. December's salary paid on January 2 carries
     * `month = "2026-12"`; older records have no month and use their date.
     */
    val salaryMonth: String get() = month.ifBlank { date.take(7) }
}

/** Salary of one employee for one month. Keep in sync with the web (lib/salaryCalculations.ts). */
data class MonthlySalary(
    val daysWorked: Double,
    val dailyWage: Double,
    val advances: Double,
    val penalties: Double,
    val paid: Double,
) {
    val gross: Double get() = roundDT(daysWorked * dailyWage)
    val net: Double get() = roundDT(max(0.0, gross - advances - penalties))
    val remaining: Double get() = roundDT(max(0.0, net - paid))
    val overpaid: Double get() = roundDT(max(0.0, advances + penalties + paid - gross))
}

/** Everything read from Firestore for one month. */
data class MonthFinance(
    val month: String,
    val days: Map<String, Map<String, String>>,
    val advances: List<SalaryMovement>,
    val penalties: List<SalaryMovement>,
    val payments: List<SalaryMovement>,
) {
    fun salaryOf(workerId: String, dailyWage: Double): MonthlySalary? {
        val workerDays = days[workerId] ?: return null
        return MonthlySalary(
            daysWorked = Attendance.daysWorked(workerDays),
            dailyWage = dailyWage,
            advances = total(advances, workerId),
            penalties = total(penalties, workerId),
            paid = total(payments, workerId),
        )
    }

    private fun total(movements: List<SalaryMovement>, workerId: String): Double =
        roundDT(movements.filter { it.workerId == workerId && it.salaryMonth == month }.sumOf { it.amount })
}

private fun roundDT(value: Double): Double = round(value * 1000) / 1000
