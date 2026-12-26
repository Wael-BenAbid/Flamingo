package com.example.flamingoandroid.printing

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import com.example.flamingoandroid.data.firebase.MenuOrderingFirebaseService
import com.example.flamingoandroid.data.models.MenuCategory
import com.example.flamingoandroid.data.models.MenuItem
import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.data.models.TableOrderItem
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.retryWhen
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.io.IOException

data class StationSettings(
    val enabled: Boolean = false,
    val address: String = "",
    val station: Station = Station.KITCHEN,
    val paper: PaperWidth = PaperWidth.MM80,
    val enabledAt: Long = 0,
)

/** `problem` is null when all is well; `waiting` counts the tickets not printed yet. */
data class StationStatus(val problem: String? = null, val waiting: Int = 0)

/**
 * Prints every new order on the network printer, whatever device it was sent from.
 * One device next to the printer does this, with the app open. What was printed is
 * remembered on that device, so a restart neither loses nor repeats a ticket.
 */
object KitchenStation {
    private const val RETRY_MS = 10_000L
    private const val KEEP_MS = 2 * 24 * 3_600_000L
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var prefs: SharedPreferences

    private val _settings = MutableStateFlow(StationSettings())
    val settings: StateFlow<StationSettings> = _settings.asStateFlow()
    private val _status = MutableStateFlow(StationStatus())
    val status: StateFlow<StationStatus> = _status.asStateFlow()

    fun start(context: Context) {
        prefs = context.getSharedPreferences("kitchen_station", Context.MODE_PRIVATE)
        _settings.value = StationSettings(
            enabled = prefs.getBoolean("enabled", false),
            address = prefs.getString("address", "").orEmpty(),
            station = Station.entries.firstOrNull { it.name == prefs.getString("station", null) } ?: Station.KITCHEN,
            paper = PaperWidth.entries.firstOrNull { it.name == prefs.getString("paper", null) } ?: PaperWidth.MM80,
            enabledAt = prefs.getLong("enabledAt", 0),
        )
        val user = MutableStateFlow<String?>(null)
        FirebaseAuth.getInstance().addAuthStateListener { user.value = it.currentUser?.uid }
        scope.launch {
            combine(_settings, user) { settings, uid -> settings.takeIf { it.enabled && uid != null } }
                .collectLatest { active ->
                    _status.value = StationStatus()
                    if (active != null) run(active)
                }
        }
    }

    fun save(new: StationSettings) {
        val old = _settings.value
        // Another station prints other items: start again from now, like a first activation.
        val restart = new.enabled && (!old.enabled || old.station != new.station)
        val saved = if (restart) new.copy(enabledAt = System.currentTimeMillis()) else new.copy(enabledAt = old.enabledAt)
        prefs.edit().apply {
            putBoolean("enabled", saved.enabled)
            putString("address", saved.address)
            putString("station", saved.station.name)
            putString("paper", saved.paper.name)
            putLong("enabledAt", saved.enabledAt)
            if (restart) remove("printed")
        }.commit()
        _settings.value = saved
    }

    suspend fun printTest(settings: StationSettings) = withContext(Dispatchers.IO) {
        NetworkPrinter.send(settings.address, EscPos.encode(Tickets.test(settings.station), settings.paper))
    }

    private suspend fun run(settings: StationSettings): Unit = coroutineScope {
        val service = MenuOrderingFirebaseService()
        val wake = Channel<Unit>(Channel.CONFLATED)
        var orders: List<TableOrder>? = null
        var categories: List<MenuCategory>? = null
        var menu: List<MenuItem>? = null
        launch {
            service.observeStationOrders()
                .retryWhen { error, _ ->
                    Log.w("KitchenStation", "Orders unavailable", error)
                    _status.value = _status.value.copy(problem = "Commandes inaccessibles")
                    delay(RETRY_MS)
                    true
                }
                .collect { orders = it; wake.trySend(Unit) }
        }
        launch { service.observeMenuCategories().collect { categories = it; wake.trySend(Unit) } }
        launch { service.observeMenuItems().collect { menu = it; wake.trySend(Unit) } }

        val printed = load()
        while (true) {
            val currentOrders = orders
            val currentCategories = categories
            val currentMenu = menu
            if (currentOrders != null && currentCategories != null && currentMenu != null) {
                val categoryRoles = currentCategories.associate { it.id to it.target_role }
                val itemRoles = currentMenu.associate { it.id to categoryRoles[it.category_id] }
                val problem = printAll(settings, currentOrders, printed) { itemRoles[it.item_id] }
                if (problem != null) {
                    delay(RETRY_MS)
                    continue
                }
            }
            // The timeout brings out scheduled orders when their time comes.
            withTimeoutOrNull(20_000) { wake.receive() }
        }
    }

    /** Prints what is due, oldest first. Returns the reason when a ticket could not be printed. */
    private suspend fun printAll(
        settings: StationSettings,
        orders: List<TableOrder>,
        printed: MutableMap<String, PrintedOrder>,
        roleOf: (TableOrderItem) -> String?,
    ): String? {
        val now = System.currentTimeMillis()
        val steps = orders.mapNotNull { order ->
            KitchenQueue.step(order, printed[order.id], settings.station, roleOf, settings.enabledAt, now)?.let { order.id to it }
        }
        var waiting = steps.count { it.second.change != null }
        for ((id, step) in steps) {
            // Not cancellable between the paper and the memory: the ticket would come out twice.
            val problem = withContext(NonCancellable) {
                val problem = step.change?.let { print(settings, it) }
                if (problem == null) {
                    printed[id] = step.printed
                    remember(printed, now)
                }
                problem
            }
            if (problem != null) {
                _status.value = StationStatus(problem, waiting)
                return problem
            }
            if (step.change != null) waiting--
        }
        _status.value = StationStatus()
        return null
    }

    private suspend fun print(settings: StationSettings, change: KitchenChange): String? = withContext(Dispatchers.IO) {
        try {
            NetworkPrinter.send(settings.address, EscPos.encode(Tickets.station(change, settings.station), settings.paper))
            null
        } catch (e: NetworkPrinter.NotReady) {
            e.message
        } catch (e: IOException) {
            "Imprimante injoignable"
        }
    }

    private fun load(): MutableMap<String, PrintedOrder> = try {
        val json = JSONObject(prefs.getString("printed", null) ?: "{}")
        json.keys().asSequence().associateWithTo(mutableMapOf()) { id ->
            val order = json.getJSONObject(id)
            val items = order.getJSONObject("items")
            PrintedOrder(
                createdAt = order.getLong("createdAt"),
                items = items.keys().asSequence().associateWith { key ->
                    items.getJSONObject(key).let { PrintedItem(it.getString("name"), it.getInt("quantity")) }
                },
                closed = order.getBoolean("closed"),
            )
        }
    } catch (e: org.json.JSONException) {
        Log.e("KitchenStation", "Printed tickets unreadable", e)
        mutableMapOf()
    }

    private fun remember(printed: MutableMap<String, PrintedOrder>, now: Long) {
        printed.values.removeAll { it.createdAt < now - KEEP_MS }
        val json = JSONObject()
        printed.forEach { (id, order) ->
            val items = JSONObject()
            order.items.forEach { (key, item) ->
                items.put(key, JSONObject().put("name", item.name).put("quantity", item.quantity))
            }
            json.put(id, JSONObject().put("createdAt", order.createdAt).put("closed", order.closed).put("items", items))
        }
        prefs.edit().putString("printed", json.toString()).commit()
    }
}
