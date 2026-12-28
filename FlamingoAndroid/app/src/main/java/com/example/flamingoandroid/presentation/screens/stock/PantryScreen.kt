package com.example.flamingoandroid.presentation.screens.stock

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.data.repository.PantryRepository
import com.example.flamingoandroid.data.repository.PantryState
import com.example.flamingoandroid.presentation.access.StaffAccess
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.presentation.util.formatMoney
import com.example.flamingoandroid.util.Ingredient
import com.example.flamingoandroid.util.Pantry
import com.example.flamingoandroid.util.Purchase
import com.example.flamingoandroid.util.Shop
import com.example.flamingoandroid.util.StockLevel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

private sealed interface Load {
    data object Loading : Load
    data object Failed : Load
    data class Ready(val state: PantryState) : Load
}

private const val NEW = "new"

internal fun dayText(day: String, pattern: String = "EEEE d MMMM"): String =
    runCatching { SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(day) }.getOrNull()
        ?.let { SimpleDateFormat(pattern, Locale.FRANCE).format(it) } ?: day

private fun span(from: String, to: String) =
    if (from == to) dayText(from, "d MMM") else "${dayText(from, "d MMM")} – ${dayText(to, "d MMM")}"

private fun plural(count: Int, word: String) = "$count $word" + if (count > 1) "s" else ""

/** « Ingrédients », or « Achats » when [purchases]. Both read the same data. */
@Composable
fun PantryScreen(purchases: Boolean) {
    val repository = remember { PantryRepository() }
    val scope = rememberCoroutineScope()
    val messages = remember { SnackbarHostState() }
    var attempt by remember { mutableIntStateOf(0) }
    var load by remember { mutableStateOf<Load>(Load.Loading) }
    LaunchedEffect(attempt) {
        load = Load.Loading
        repository.observe().catch { load = Load.Failed }.collect { load = Load.Ready(it) }
    }
    var admin by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        val service = FirebaseService()
        admin = StaffAccess.normalize(service.getCurrentUserRole(service.getCurrentUser())) == StaffAccess.ROLE_ADMIN
    }

    // Ids, so that an open form survives a rotation.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var counting by rememberSaveable { mutableStateOf<String?>(null) }
    var deleting by rememberSaveable { mutableStateOf<String?>(null) }
    var paying by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }

    /** Runs a change and says how it went; [done] closes the form. */
    fun save(success: String, done: () -> Unit, change: suspend () -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            val message = try {
                withTimeout(10_000) { change() }
                done()
                success
            } catch (e: TimeoutCancellationException) {
                // Firestore keeps the change and sends it later: closing avoids a second one.
                done()
                "Pas de connexion : l'envoi se fera au retour du réseau."
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                "Non enregistré. Vérifiez la connexion et réessayez."
            } finally {
                busy = false
            }
            messages.showSnackbar(message)
        }
    }

    val state = (load as? Load.Ready)?.state
    Scaffold(
        containerColor = Color.Transparent,
        snackbarHost = { SnackbarHost(messages) },
        floatingActionButton = {
            if (state != null && !(purchases && state.ingredients.isEmpty())) {
                ExtendedFloatingActionButton(
                    onClick = { editing = NEW },
                    // The button hides its text from screen readers: the icon speaks for it.
                    icon = { Icon(Icons.Default.Add, contentDescription = if (purchases) "Achats du matin" else "Ajouter un ingrédient") },
                    text = { Text(if (purchases) "Achats du matin" else "Ajouter", fontWeight = FontWeight.SemiBold) },
                    containerColor = FlamingoColors.AccentFill,
                    contentColor = Color.White,
                )
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            when {
                load is Load.Loading -> item { Box(Modifier.fillMaxWidth().height(160.dp), Alignment.Center) { CircularProgressIndicator() } }
                state == null -> item {
                    Message("Impossible de lire les achats.", "Vérifiez la connexion.") { FilledTonalButton(onClick = { attempt++ }) { Text("Réessayer") } }
                }
                purchases -> purchaseItems(state, admin, onEdit = { editing = it.id }, onPay = { paying = true })
                else -> ingredientItems(state, admin, onEdit = { editing = it.id }, onCount = { counting = it.id }, onDelete = { deleting = it.id })
            }
        }
    }

    if (state == null) return
    editing?.let { id ->
        if (purchases) {
            val purchase = state.purchases.find { it.id == id }
            if (id == NEW || purchase != null) {
                PurchaseForm(purchase, state.ingredients, state.today, busy, onClose = { editing = null }) { date, lines, paidBy, note ->
                    save("Achat enregistré : ${formatMoney(Pantry.sum(paidBy.values))}", { editing = null }) {
                        repository.savePurchase(purchase, date, lines, paidBy, note)
                    }
                }
            }
        } else {
            val ingredient = state.ingredients.find { it.id == id }
            if (id == NEW || ingredient != null) {
                IngredientForm(ingredient, state.ingredients, busy, onClose = { editing = null }) { changed ->
                    save("${changed.name} : enregistré", { editing = null }) { repository.saveIngredient(changed, isNew = ingredient == null) }
                }
            }
        }
    }
    state.ingredients.find { it.id == counting }?.let { ingredient ->
        val left = state.levels[ingredient.id]?.left ?: 0.0
        CountDialog(ingredient, left, busy, onClose = { counting = null }) { counted ->
            save("${ingredient.name} : ${Pantry.quantityText(counted, ingredient.unit)}", { counting = null }) { repository.count(ingredient, left, counted) }
        }
    }
    state.ingredients.find { it.id == deleting }?.let { ingredient ->
        Confirm(
            "Supprimer « ${ingredient.name} » ?", "Il disparaît de la liste. Les achats déjà enregistrés restent.", "Supprimer", busy,
            onClose = { deleting = null },
        ) { save("${ingredient.name} : supprimé", { deleting = null }) { repository.deleteIngredient(ingredient) } }
    }
    if (paying && state.unpaid.isNotEmpty()) {
        val unpaid = state.unpaid
        val amount = formatMoney(Pantry.sum(unpaid.map { it.paid }))
        Confirm(
            "Marquer $amount comme payés ?",
            "${plural(unpaid.size, "achat")}, ${span(unpaid.minOf { it.date }, unpaid.maxOf { it.date })}\n" +
                "Le compteur repart à zéro et ces achats ne pourront plus être modifiés.",
            "Oui, payés", busy, onClose = { paying = false },
        ) { save("Paiement noté : $amount", { paying = false }) { repository.pay(unpaid) } }
    }
}

private fun LazyListScope.ingredientItems(
    state: PantryState,
    admin: Boolean,
    onEdit: (Ingredient) -> Unit,
    onCount: (Ingredient) -> Unit,
    onDelete: (Ingredient) -> Unit,
) {
    if (state.ingredients.isEmpty()) {
        item { Message("Aucun ingrédient", "Ajoutez ce que vous achetez, avec son prix habituel : felfel, batata, dela3…") }
        return
    }
    val low = state.levels.values.count { it.low }
    item {
        Text(
            "${plural(state.ingredients.size, "ingrédient")}, " + if (low > 0) "$low à racheter" else "rien à racheter",
            style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft,
        )
    }
    Shop.entries.forEach { shop ->
        val own = state.ingredients.filter { it.shop == shop }
        if (own.isEmpty()) return@forEach
        item(key = shop.id) { ShopTitle(shop) }
        items(own, key = { it.id }) { IngredientCard(it, state.levels[it.id], admin, onEdit, onCount, onDelete) }
    }
}

@Composable
private fun IngredientCard(
    ingredient: Ingredient,
    level: StockLevel?,
    admin: Boolean,
    onEdit: (Ingredient) -> Unit,
    onCount: (Ingredient) -> Unit,
    onDelete: (Ingredient) -> Unit,
) {
    Card {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(ingredient.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(
                    "${formatMoney(ingredient.price)} / ${ingredient.unit}" +
                        if (ingredient.perGuest > 0) "\n${Pantry.quantityText(ingredient.portion, ingredient.unit)} pour ${plural(ingredient.portionGuests.toInt(), "client")}" else "",
                    style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                val low = level?.low == true
                Text(
                    Pantry.quantityText(level?.left ?: 0.0, ingredient.unit),
                    style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                    color = if (low) FlamingoColors.Warning else FlamingoColors.Ink,
                )
                Text(if (low) "À racheter" else "En stock", style = MaterialTheme.typography.bodySmall, color = if (low) FlamingoColors.Warning else FlamingoColors.InkSoft)
            }
        }
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            FilledTonalButton(onClick = { onCount(ingredient) }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Compter") }
            Spacer(Modifier.weight(1f))
            IconButton(onClick = { onEdit(ingredient) }) { Icon(Icons.Outlined.Edit, contentDescription = "Modifier ${ingredient.name}", tint = FlamingoColors.InkSoft) }
            if (admin) {
                IconButton(onClick = { onDelete(ingredient) }) { Icon(Icons.Outlined.Delete, contentDescription = "Supprimer ${ingredient.name}", tint = FlamingoColors.Error) }
            }
        }
    }
}

private fun LazyListScope.purchaseItems(state: PantryState, admin: Boolean, onEdit: (Purchase) -> Unit, onPay: () -> Unit) {
    val unpaid = state.unpaid
    val weekAgo = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, -6) }.time)
    val week = state.purchases.filter { it.date in weekAgo..state.today }
    item {
        Surface(shape = MaterialTheme.shapes.large, color = FlamingoColors.AccentFill, contentColor = Color.White, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp)) {
                Text("À payer", style = MaterialTheme.typography.labelLarge)
                Text(formatMoney(Pantry.sum(unpaid.map { it.paid })), style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Bold)
                Text(
                    if (unpaid.isEmpty()) "Tout est payé" else "${plural(unpaid.size, "achat")}, ${span(unpaid.minOf { it.date }, unpaid.maxOf { it.date })}",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text("Achats sur 7 jours : ${formatMoney(Pantry.sum(week.map { it.paid }))}", style = MaterialTheme.typography.bodyMedium)
                if (admin && unpaid.isNotEmpty()) {
                    Spacer(Modifier.height(12.dp))
                    Surface(
                        onClick = onPay, enabled = unpaid.none { it.pending }, shape = MaterialTheme.shapes.medium,
                        color = Color.White, contentColor = FlamingoColors.AccentFill,
                    ) { Text("Noter le paiement", Modifier.padding(horizontal = 20.dp, vertical = 14.dp), fontWeight = FontWeight.Bold) }
                }
            }
        }
    }
    if (state.purchases.isEmpty()) {
        item {
            Message(
                "Aucun achat",
                if (state.ingredients.isEmpty()) "Ajoutez d'abord les ingrédients et leurs prix habituels." else "Le matin, notez les quantités et le total payé.",
            )
        }
    }
    items(state.purchases, key = { it.id }) { purchase ->
        val paid = state.isPaid(purchase)
        Card {
            Row(verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f)) {
                    Text(dayText(purchase.date).replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    if (purchase.addedBy.isNotBlank()) Text(purchase.addedBy, style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(formatMoney(purchase.paid), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    DifferenceText(purchase.difference)
                }
            }
            Pantry.byShop(listOf(purchase)).forEach { (shop, amount, lines) ->
                Row(Modifier.padding(top = 8.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(shop.label, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                        Text(lines.joinToString { "${it.name} ${Pantry.quantityText(it.quantity, it.unit)}" }, style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft)
                    }
                    Text(formatMoney(amount), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                }
            }
            if (purchase.note.isNotBlank()) Text(purchase.note, Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft)
            if (paid) {
                Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = FlamingoColors.Success)
                    Text("Payé", Modifier.padding(start = 6.dp), color = FlamingoColors.Success, fontWeight = FontWeight.SemiBold)
                }
            } else {
                TextButton(onClick = { onEdit(purchase) }, modifier = Modifier.align(Alignment.End)) { Text("Modifier", color = FlamingoColors.AccentInk) }
            }
        }
    }
}

@Composable
internal fun DifferenceText(difference: Double) = Text(
    when {
        difference == 0.0 -> "Comme prévu"
        difference > 0 -> "+${formatMoney(difference)}"
        else -> "−${formatMoney(-difference)}"
    },
    style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold,
    color = if (difference > 0) FlamingoColors.Warning else FlamingoColors.Success,
)

@Composable
internal fun ShopTitle(shop: Shop) = Row(Modifier.padding(top = 8.dp, start = 4.dp), verticalAlignment = Alignment.Bottom) {
    Text(shop.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = FlamingoColors.Ink)
    Spacer(Modifier.width(8.dp))
    Text(shop.about, style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft)
}

@Composable
internal fun Card(content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) = Surface(
    shape = MaterialTheme.shapes.large, color = FlamingoColors.Card, contentColor = FlamingoColors.Ink,
    border = BorderStroke(1.dp, FlamingoColors.Line), modifier = Modifier.fillMaxWidth(),
) { Column(Modifier.padding(16.dp), content = content) }

@Composable
private fun Message(title: String, detail: String, action: @Composable () -> Unit = {}) = Column(
    Modifier.fillMaxWidth().padding(vertical = 40.dp, horizontal = 24.dp),
    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = FlamingoColors.Ink)
    Text(detail, style = MaterialTheme.typography.bodyMedium, color = FlamingoColors.InkSoft, textAlign = TextAlign.Center)
    action()
}

@Composable
private fun Confirm(title: String, text: String, action: String, busy: Boolean, onClose: () -> Unit, onConfirm: () -> Unit) = AlertDialog(
    onDismissRequest = onClose,
    title = { Text(title) },
    text = { Text(text) },
    confirmButton = { Button(onClick = onConfirm, enabled = !busy) { Text(action) } },
    dismissButton = { TextButton(onClick = onClose) { Text("Annuler", color = FlamingoColors.AccentInk) } },
)
