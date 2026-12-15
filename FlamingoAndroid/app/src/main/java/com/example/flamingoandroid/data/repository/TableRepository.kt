package com.example.flamingoandroid.data.repository

import com.example.flamingoandroid.data.models.AppConfig
import com.example.flamingoandroid.data.models.Position
import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.util.FloorPlan
import com.example.flamingoandroid.util.PlanCell
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.util.Calendar

class TableRepository(
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
) {
    fun listenToAppConfig(): Flow<AppConfig> = callbackFlow {
        val listener = db.collection("settings")
            .document("app_config")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    trySend(AppConfig())
                    return@addSnapshotListener
                }

                val totalTablesCount = snapshot?.getLong("total_tables_count")?.toInt() ?: 0
                trySend(AppConfig(total_tables_count = totalTablesCount))
            }

        awaitClose { listener.remove() }
    }

    fun listenToPositions(): Flow<List<Position>> = callbackFlow {
        val listener = db.collection("positions")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    trySend(emptyList())
                    return@addSnapshotListener
                }

                val positions = snapshot?.documents.orEmpty().map { doc ->
                    doc.toObject(Position::class.java)?.copy(id = doc.id) ?: Position(id = doc.id)
                }
                trySend(positions)
            }

        awaitClose { listener.remove() }
    }

    /** Firestore rules accept this from admins only. */
    suspend fun saveLayout(positionId: String, layout: Map<Int, PlanCell>): Result<Unit> = try {
        db.collection("positions").document(positionId)
            .update("layout", FloorPlan.toFirestore(layout), "updatedAt", Timestamp.now())
            .await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Result.failure(e)
    }

    fun listenToActiveOrders(): Flow<List<TableOrder>> = callbackFlow {
        val startOfToday = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.time
        val startTimestamp = Timestamp(startOfToday)

        val listener = db.collection("table_orders")
            .whereGreaterThanOrEqualTo("created_at", startTimestamp)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    trySend(emptyList())
                    return@addSnapshotListener
                }

                val visibleStatuses = setOf("pending", "preparing", "ready", "paid")
                val orders = snapshot?.documents.orEmpty()
                    .mapNotNull { doc ->
                        val order = doc.toObject(TableOrder::class.java)
                        order?.copy(id = doc.id)
                    }
                    .filter { it.status in visibleStatuses }

                trySend(orders)
            }

        awaitClose { listener.remove() }
    }
}
