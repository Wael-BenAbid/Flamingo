package com.example.flamingoandroid.data.repository

import com.example.flamingoandroid.util.DailyRevenue
import com.example.flamingoandroid.data.models.AdvanceRecord
import com.example.flamingoandroid.data.models.DailyReport
import com.example.flamingoandroid.data.models.DashboardStats
import com.example.flamingoandroid.data.models.PaymentRecord
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * ReportRepository — single source of truth for:
 *  • Daily report calculation and persistence
 *  • Dashboard KPI stats
 *
 * Business logic (previously inline in FirebaseService.calculateDailyReport)
 * is now isolated here, making it independently testable.
 */
class ReportRepository(
    private val reservationRepo: ReservationRepository = ReservationRepository(),
    private val workerRepo:      WorkerRepository      = WorkerRepository(),
    private val inventoryRepo:   InventoryRepository   = InventoryRepository(),
) {

    private val db = FirebaseFirestore.getInstance()

    private fun today() = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())

    // ── DAILY REPORT ──────────────────────────────────────────────────

    /** Builds a DailyReport for [date] by aggregating data from all domains. */
    suspend fun calculateDailyReport(date: String): DailyReport = coroutineScope {
        try {
            // Fan-out: all reads run concurrently
            val workersDeferred      = async { workerRepo.getWorkers() }
            val reservationsDeferred = async { reservationRepo.getReservationsByDate(date) }
            val salesDeferred        = async { inventoryRepo.getSalesByDate(date) }
            val advancesDeferred     = async { getAdvancesByDate(date) }
            val paymentsDeferred     = async { getPaymentsByDate(date) }
            val tableOrdersDeferred  = async { getTableOrdersForDate(date) }
            val dailyChargesDeferred = async {
                try {
                    db.collection("daily_charges").whereEqualTo("date", date).get().await().documents
                        .sumOf { it.getDouble("montant") ?: 0.0 }
                } catch (_: Exception) { 0.0 }
            }

            val workers       = workersDeferred.await()
            val reservations  = reservationsDeferred.await()
            val sales         = salesDeferred.await()
            val advances      = advancesDeferred.await()
            val payments      = paymentsDeferred.await()
            val dayOrders     = tableOrdersDeferred.await()
            val paidOrders    = dayOrders.filter { it.getString("status") == "paid" }
            val totalDailyCharges = dailyChargesDeferred.await()

            val confirmed = reservations.filter {
                it.status.equals("confirmed", ignoreCase = true) ||
                it.status.equals("checked-in", ignoreCase = true)
            }
            val cancelledCount = reservations.count { it.status.equals("cancelled", ignoreCase = true) }

            // Revenue = sum of grandTotal from paid table orders (includes entry + food − discounts)
            val totalSalesRevenue  = sales.sumOf { it.totalPrice }  // kept for info only
            val totalSalesCost     = sales.sumOf { it.totalCost }
            val totalAdvances      = advances.sumOf { it.amount }
            val totalPayments      = payments.sumOf { it.amount }
            val totalRevenue       = DailyRevenue.total(
                paidOrders.map { it.getString("table_number") to (it.getDouble("grandTotal") ?: 0.0) },
                sales.filter { it.source == DailyRevenue.ENTRY_SOURCE }.map { it.tableLabel to it.totalPrice },
                dayOrders.filter { it.getTimestamp("voidedAt") != null }.map { it.getString("table_number") },
            )
            val totalExpenses      = totalSalesCost + totalAdvances + totalPayments
            val totalClients       = confirmed.sumOf { it.adults + it.children }
            val totalUnitsSold     = sales.sumOf { it.quantity }

            DailyReport(
                date                  = date,
                totalRevenue          = totalRevenue,
                totalExpenses         = totalExpenses,
                totalReservations     = reservations.size,
                cancelledReservations = cancelledCount,
                confirmedReservations = confirmed.size,
                totalArrivals         = confirmed.size,
                totalClients          = totalClients,
                totalProductSales     = totalSalesRevenue,
                totalWorkerAdvances   = totalAdvances,
                totalWorkerPayments   = totalPayments,
                totalProductCost      = totalSalesCost,
                activeWorkers         = workers.count { it.isActive },
                totalDepartures       = 0,
                totalOccupiedRooms    = confirmed.size,
                staffPresent          = workers.count { it.currentPresence.equals("present", ignoreCase = true) },
                totalProductUnitsSold = totalUnitsSold,
                totalDailyCharges     = totalDailyCharges,
                netProfit             = totalRevenue - totalExpenses - totalDailyCharges,
            )
        } catch (e: Exception) {
            DailyReport(date = date)
        }
    }

    suspend fun getTodayReport(): DailyReport = calculateDailyReport(today())

    suspend fun saveDailyReport(report: DailyReport): Result<String> = try {
        val ref = db.collection("dailyReports").add(report).await()
        Result.success(ref.id)
    } catch (e: Exception) { Result.failure(e) }

    suspend fun updateDailyReport(id: String, report: DailyReport): Result<Unit> = try {
        db.collection("dailyReports").document(id).set(report).await()
        Result.success(Unit)
    } catch (e: Exception) { Result.failure(e) }

    // ── DASHBOARD STATS ───────────────────────────────────────────────

    /** Calculates live KPI stats for the Dashboard screen. */
    suspend fun getDashboardStats(): DashboardStats = coroutineScope {
        try {
            val date = today()

            val workersSnapDeferred   = async { db.collection("workers").get().await() }
            val reservationsDeferred  = async { reservationRepo.getReservationsByDate(date) }
            val lowStockCountDeferred = async { inventoryRepo.getLowStockItems().size }
            val positionsDeferred     = async { reservationRepo.getPositions() }
            val tableOrdersDeferred   = async {
                val todayStart = java.util.Calendar.getInstance().apply {
                    set(java.util.Calendar.HOUR_OF_DAY, 0)
                    set(java.util.Calendar.MINUTE, 0)
                    set(java.util.Calendar.SECOND, 0)
                    set(java.util.Calendar.MILLISECOND, 0)
                }
                db.collection("table_orders")
                    .whereGreaterThanOrEqualTo("created_at", com.google.firebase.Timestamp(todayStart.time))
                    .get().await().documents
            }

            val workersSnap   = workersSnapDeferred.await()
            val todayRes      = reservationsDeferred.await()
            val lowStockCount = lowStockCountDeferred.await()
            val orderDocs     = tableOrdersDeferred.await()
            val positions     = positionsDeferred.await()

            val confirmedRes = todayRes.filter {
                it.status.equals("confirmed", ignoreCase = true) ||
                it.status.equals("checked-in", ignoreCase = true)
            }
            val totalAdults   = confirmedRes.sumOf { it.adults }
            val totalChildren = confirmedRes.sumOf { it.children }
            val staffPresent  = workersSnap.documents.count {
                it.getString("currentPresence").equals("present", ignoreCase = true)
            }
            val paidOrders    = orderDocs.filter { it.getString("status") == "paid" }
            val tablesServed  = paidOrders.size
            val ordersRevenue = paidOrders.sumOf {
                it.getDouble("grandTotal") ?: it.getDouble("total_price") ?: 0.0
            }
            // Entry fees of the guests who arrived today — same rule as the web
            // dashboard: stored totalPrice, else the area's adult/child price.
            val positionByType = positions.associateBy { it.type.trim().lowercase() }
            val entriesRevenue = confirmedRes.sumOf { r ->
                if (r.totalPrice > 0) r.totalPrice else {
                    val pos = positionByType[r.positionType.trim().lowercase()]
                    val adultPrice = pos?.price ?: 0.0
                    val childPrice = pos?.childPrice?.takeIf { it > 0 } ?: Math.round(adultPrice * 0.5).toDouble()
                    r.adults * adultPrice + r.children * childPrice
                }
            }

            DashboardStats(
                totalGuests       = totalAdults + totalChildren,
                occupiedRooms     = confirmedRes.size,
                totalStaff        = workersSnap.size(),
                dailyRevenue      = entriesRevenue + ordersRevenue,
                entriesRevenue    = entriesRevenue,
                lowStockItems     = lowStockCount,
                pendingArrivals   = todayRes.count { it.status.equals("pending", ignoreCase = true) },
                totalAdults       = totalAdults,
                totalChildren     = totalChildren,
                tablesServed      = tablesServed,
                staffPresent      = staffPresent,
                ordersRevenue     = ordersRevenue,
                todayReservations = todayRes.size,
                cancelledToday    = todayRes.count { it.status.equals("cancelled", ignoreCase = true) },
            )
        } catch (e: Exception) {
            DashboardStats()
        }
    }

    // ── PRIVATE HELPERS ───────────────────────────────────────────────

    private suspend fun getTableOrdersForDate(date: String): List<com.google.firebase.firestore.DocumentSnapshot> = try {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
        val cal = java.util.Calendar.getInstance().also { c -> fmt.parse(date)?.let { c.time = it } }
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0); cal.set(java.util.Calendar.MINUTE, 0)
        cal.set(java.util.Calendar.SECOND, 0); cal.set(java.util.Calendar.MILLISECOND, 0)
        val startTs = Timestamp(cal.time)
        cal.set(java.util.Calendar.HOUR_OF_DAY, 23); cal.set(java.util.Calendar.MINUTE, 59)
        cal.set(java.util.Calendar.SECOND, 59); cal.set(java.util.Calendar.MILLISECOND, 999)
        val endTs = Timestamp(cal.time)
        db.collection("table_orders")
            .whereGreaterThanOrEqualTo("created_at", startTs)
            .whereLessThanOrEqualTo("created_at", endTs)
            .get().await().documents
    } catch (_: Exception) { emptyList() }

    private suspend fun getAdvancesByDate(date: String): List<AdvanceRecord> = try {
        db.collection("advances").whereEqualTo("date", date).get().await().documents
            .mapNotNull { it.toObject(AdvanceRecord::class.java) }
    } catch (e: Exception) { emptyList() }

    private suspend fun getPaymentsByDate(date: String): List<PaymentRecord> = try {
        db.collection("payments").whereEqualTo("date", date).get().await().documents
            .mapNotNull { it.toObject(PaymentRecord::class.java) }
    } catch (e: Exception) { emptyList() }
}
