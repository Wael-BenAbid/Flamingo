package com.example.flamingoandroid.data.repository

import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.util.DailyRevenue
import com.example.flamingoandroid.util.Ingredient
import com.example.flamingoandroid.util.Pantry
import com.example.flamingoandroid.util.Purchase
import com.example.flamingoandroid.util.PurchaseLine
import com.example.flamingoandroid.util.Shop
import com.example.flamingoandroid.util.StockLevel
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.QuerySnapshot
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Everything the « Ingrédients » and « Achats » pages show. */
data class PantryState(
    val ingredients: List<Ingredient>,
    val levels: Map<String, StockLevel>,
    /** Latest first. */
    val purchases: List<Purchase>,
    val paidThrough: Timestamp?,
    val today: String,
) {
    fun isPaid(purchase: Purchase) = paidThrough != null && purchase.createdAt != null && purchase.createdAt <= paidThrough
    val unpaid: List<Purchase> get() = purchases.filterNot(::isPaid)
}

/** Ingredients, shopping and its account. Same collections and rules as the website. */
class PantryRepository(private val service: FirebaseService = FirebaseService()) {
    private val db = FirebaseFirestore.getInstance()

    fun today(): String = day(Date())
    private fun day(date: Date) = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date)

    private fun watch(query: Query): Flow<QuerySnapshot> = callbackFlow {
        val listener = query.addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            when {
                error != null -> close(error)
                // Nothing in the phone's copy does not mean nothing: wait for the server.
                snapshot != null && !(snapshot.isEmpty && snapshot.metadata.isFromCache) -> trySend(snapshot)
            }
        }
        awaitClose { listener.remove() }
    }

    private fun paidThrough(): Flow<Timestamp?> = callbackFlow {
        // INCLUDE: when nothing was ever paid, the server's "no such document" is only a metadata change.
        val listener = db.document("settings/purchases").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (error != null) close(error)
            else if (snapshot != null && (snapshot.exists() || !snapshot.metadata.isFromCache)) trySend(snapshot.getTimestamp("paidThrough"))
        }
        awaitClose { listener.remove() }
    }

    private data class Start(val purchasesFrom: Timestamp?, val guestsFrom: String?)

    /** Follows the server while collected; fails when it cannot be read. */
    @OptIn(ExperimentalCoroutinesApi::class)
    fun observe(): Flow<PantryState> {
        val today = today()
        val base = combine(watch(db.collection("ingredients")), paidThrough()) { snapshot, paid ->
            snapshot.documents.map(::ingredient).sortedBy { it.name.lowercase() } to paid
        }.distinctUntilChanged()
        return base.flatMapLatest { (ingredients, paid) ->
            val start = start(ingredients, paid)
            combine(purchases(start.purchasesFrom), guests(start.guestsFrom, today)) { purchases, guests ->
                PantryState(
                    ingredients, ingredients.associate { it.id to Pantry.level(it, purchases, guests, today) }, purchases, paid, today,
                )
            }
        }.distinctUntilChanged()
    }

    /** Far enough back for the oldest count and for everything that is not paid. */
    private fun start(ingredients: List<Ingredient>, paid: Timestamp?): Start {
        val recent = Timestamp(Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, -31) }.time)
        return Start(
            purchasesFrom = paid?.let { (ingredients.mapNotNull { i -> i.countedAt } + it + recent).min() },
            guestsFrom = ingredients.filter { it.perGuest > 0 }.minOfOrNull { it.countedDay },
        )
    }

    private fun purchases(from: Timestamp?): Flow<List<Purchase>> {
        val all = db.collection("purchases").orderBy("createdAt", Query.Direction.DESCENDING)
        return watch(if (from == null) all else all.whereGreaterThanOrEqualTo("createdAt", from)).map { it.documents.map(::purchase) }
    }

    /** Clients who really came, by day: reservations that arrived, and those who came without one. */
    private fun guests(from: String?, today: String): Flow<Map<String, Int>> {
        if (from == null) return flowOf(emptyMap())
        fun days(collection: String) = watch(
            db.collection(collection).whereGreaterThanOrEqualTo("date", from).whereLessThanOrEqualTo("date", today),
        ).map { it.documents }
        return combine(days("reservations"), days("sales")) { reservations, sales ->
            (reservations.filter { it.getString("status") in listOf("confirmed", "checked-in") } +
                sales.filter { it.getString("source") == DailyRevenue.ENTRY_SOURCE })
                .groupBy { it.getString("date").orEmpty() }
                .mapValues { (_, came) -> came.sumOf { number(it.get("adults")).toInt() + number(it.get("children")).toInt() } }
        }
    }

    suspend fun purchasesOf(date: String): List<Purchase> =
        db.collection("purchases").whereEqualTo("date", date).get().await().documents.map(::purchase)

    suspend fun saveIngredient(ingredient: Ingredient, isNew: Boolean) {
        val data = mutableMapOf<String, Any>(
            "name" to ingredient.name, "section" to ingredient.shop.id, "unit" to ingredient.unit, "price" to ingredient.price,
            "portion" to ingredient.portion, "portionGuests" to ingredient.portionGuests, "minimum" to ingredient.minimum,
            "updatedAt" to FieldValue.serverTimestamp(),
        )
        val document = if (isNew) db.collection("ingredients").document() else db.document("ingredients/${ingredient.id}")
        if (isNew) {
            data += mapOf(
                "counted" to ingredient.counted, "countedDay" to today(),
                "countedAt" to FieldValue.serverTimestamp(), "createdAt" to FieldValue.serverTimestamp(),
            )
            document.set(data).await()
        } else {
            document.update(data).await()
        }
        service.logAudit(
            if (isNew) "create-ingredient" else "update-ingredient", "ingredients", document.id,
            mapOf("name" to ingredient.name, "amount" to ingredient.price),
        )
    }

    suspend fun count(ingredient: Ingredient, estimated: Double, counted: Double) {
        db.document("ingredients/${ingredient.id}").update(
            mapOf(
                "counted" to counted, "countedDay" to today(),
                "countedAt" to FieldValue.serverTimestamp(), "updatedAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
        service.logAudit(
            "count-ingredient", "ingredients", ingredient.id,
            mapOf(
                "name" to ingredient.name,
                "estimated" to "prévu ${Pantry.quantityText(estimated, ingredient.unit)}",
                "counted" to "compté ${Pantry.quantityText(counted, ingredient.unit)}",
            ),
        )
    }

    suspend fun deleteIngredient(ingredient: Ingredient) {
        db.document("ingredients/${ingredient.id}").delete().await()
        service.logAudit("delete-ingredient", "ingredients", ingredient.id, mapOf("name" to ingredient.name))
    }

    /** [before] is the purchase being corrected, or null for a new one. */
    suspend fun savePurchase(before: Purchase?, date: String, lines: List<PurchaseLine>, paidBy: Map<Shop, Double>, note: String) {
        val paid = Pantry.sum(paidBy.values)
        val data = mutableMapOf<String, Any>(
            "date" to date,
            "lines" to lines.map {
                mapOf(
                    "ingredientId" to it.ingredientId, "name" to it.name, "section" to it.shop.id,
                    "unit" to it.unit, "quantity" to it.quantity, "price" to it.price,
                )
            },
            "expected" to Pantry.expected(lines), "paid" to paid, "paidBy" to paidBy.mapKeys { it.key.id },
            "note" to note, "updatedAt" to FieldValue.serverTimestamp(),
        )
        val document = before?.let { db.document("purchases/${it.id}") } ?: db.collection("purchases").document()
        if (before == null) {
            data += mapOf("addedBy" to userName(), "addedByUid" to uid(), "createdAt" to FieldValue.serverTimestamp())
            document.set(data).await()
        } else {
            document.update(data).await()
        }
        service.logAudit(
            if (before == null) "create-purchase" else "update-purchase", "purchases", document.id,
            mapOf("date" to date, "total" to paid),
        )
    }

    /** Only the purchases on the screen: one added meanwhile waits for the next payment. */
    suspend fun pay(purchases: List<Purchase>) {
        val through = purchases.mapNotNull { it.createdAt }.max()
        val amount = Pantry.sum(purchases.map { it.paid })
        val payment = db.collection("purchase_payments").document()
        db.batch()
            .set(
                payment,
                mapOf(
                    "amount" to amount, "purchases" to purchases.size,
                    "from" to purchases.minOf { it.date }, "to" to purchases.maxOf { it.date }, "through" to through,
                    "paidBy" to userName(), "paidByUid" to uid(), "createdAt" to FieldValue.serverTimestamp(),
                ),
            )
            .set(db.document("settings/purchases"), mapOf("paidThrough" to through, "updatedAt" to FieldValue.serverTimestamp()))
            .commit().await()
        service.logAudit("pay-purchases", "purchases", payment.id, mapOf("amount" to amount))
    }

    private fun uid() = FirebaseAuth.getInstance().currentUser?.uid.orEmpty()
    private fun userName() = FirebaseAuth.getInstance().currentUser?.let { it.displayName?.takeIf(String::isNotBlank) ?: it.email } ?: "Inconnu"

    private fun number(value: Any?) = (value as? Number)?.toDouble() ?: 0.0

    private fun ingredient(doc: DocumentSnapshot) = Ingredient(
        id = doc.id,
        name = doc.getString("name").orEmpty(),
        shop = Shop.of(doc.getString("section")),
        unit = doc.getString("unit") ?: "kg",
        price = number(doc.get("price")),
        portion = number(doc.get("portion")),
        portionGuests = number(doc.get("portionGuests")),
        minimum = number(doc.get("minimum")),
        counted = number(doc.get("counted")),
        countedDay = doc.getString("countedDay").orEmpty(),
        countedAt = doc.getTimestamp("countedAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE),
    )

    private fun purchase(doc: DocumentSnapshot) = Purchase(
        id = doc.id,
        date = doc.getString("date").orEmpty(),
        lines = (doc.get("lines") as? List<*>).orEmpty().filterIsInstance<Map<*, *>>().map {
            PurchaseLine(
                ingredientId = it["ingredientId"] as? String ?: "", name = it["name"] as? String ?: "", shop = Shop.of(it["section"] as? String),
                unit = it["unit"] as? String ?: "", quantity = number(it["quantity"]), price = number(it["price"]),
            )
        },
        expected = number(doc.get("expected")),
        paid = number(doc.get("paid")),
        paidBy = (doc.get("paidBy") as? Map<*, *>).orEmpty().entries.associate { (shop, amount) -> Shop.of(shop as? String) to number(amount) },
        note = doc.getString("note").orEmpty(),
        addedBy = doc.getString("addedBy").orEmpty(),
        createdAt = doc.getTimestamp("createdAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE),
        pending = doc.metadata.hasPendingWrites(),
    )
}
