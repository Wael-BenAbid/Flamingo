package com.example.flamingoandroid.presentation.screens.stock

import android.app.DatePickerDialog
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateMap
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.presentation.util.formatMoney
import com.example.flamingoandroid.util.Ingredient
import com.example.flamingoandroid.util.Money
import com.example.flamingoandroid.util.Pantry
import com.example.flamingoandroid.util.Purchase
import com.example.flamingoandroid.util.PurchaseLine
import com.example.flamingoandroid.util.Shop
import java.util.Calendar
import java.util.Locale

/** An empty box means 0; null when what is typed is not a number. */
private fun amount(text: String): Double? = if (text.isBlank()) 0.0 else Money.parseTyped(text)
private fun typed(value: Double?) = if (value == null || value == 0.0) "" else Money.toTyped(value)

private val textMap = listSaver<SnapshotStateMap<String, String>, String>(
    save = { map -> map.flatMap { listOf(it.key, it.value) } },
    restore = { list -> mutableStateMapOf<String, String>().apply { list.chunked(2).forEach { (key, value) -> put(key, value) } } },
)

/** A form over the whole screen. The button stays in sight above the keyboard. */
@Composable
private fun FullForm(
    title: String,
    problem: String?,
    busy: Boolean,
    onClose: () -> Unit,
    onSave: () -> Unit,
    footer: @Composable () -> Unit = {},
    content: @Composable ColumnScope.(tried: Boolean) -> Unit,
) {
    var tried by rememberSaveable { mutableStateOf(false) }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false, decorFitsSystemWindows = false)) {
        Surface(Modifier.fillMaxSize(), color = FlamingoColors.Background, contentColor = FlamingoColors.Ink) {
            Column(Modifier.fillMaxSize().systemBarsPadding().imePadding()) {
                Row(Modifier.padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onClose) { Icon(Icons.Default.Close, contentDescription = "Fermer") }
                    Text(title, Modifier.padding(start = 4.dp), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                }
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) { content(tried) }
                Surface(color = FlamingoColors.Card, shadowElevation = 8.dp) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        footer()
                        if (tried && problem != null) {
                            Text(problem, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = FlamingoColors.Error, fontWeight = FontWeight.SemiBold)
                        }
                        Button(
                            onClick = { tried = true; if (problem == null) onSave() },
                            enabled = !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
                        ) { Text(if (busy) "Enregistrement…" else "Enregistrer", fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }
    }
}

@Composable
private fun NumberBox(label: String, unit: String, value: String, invalid: Boolean, modifier: Modifier = Modifier, onChange: (String) -> Unit) = OutlinedTextField(
    value = value, onValueChange = { onChange(it.take(9)) }, label = { Text(label, maxLines = 1) },
    suffix = { if (unit.isNotEmpty()) Text(unit) }, singleLine = true, isError = invalid,
    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next), shape = MaterialTheme.shapes.medium, modifier = modifier.fillMaxWidth(),
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Choices(label: String, options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) = Column {
    Text(label, style = MaterialTheme.typography.labelLarge, color = FlamingoColors.InkSoft)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, text) ->
            FilterChip(selected = value == selected, onClick = { onSelect(value) }, label = { Text(text) }, modifier = Modifier.heightIn(min = 48.dp))
        }
    }
}

@Composable
fun IngredientForm(ingredient: Ingredient?, all: List<Ingredient>, busy: Boolean, onClose: () -> Unit, onSave: (Ingredient) -> Unit) {
    var name by rememberSaveable { mutableStateOf(ingredient?.name.orEmpty()) }
    var shop by rememberSaveable { mutableStateOf(ingredient?.shop ?: Shop.KHODHAR) }
    var unit by rememberSaveable { mutableStateOf(ingredient?.unit ?: Pantry.UNITS.first()) }
    var price by rememberSaveable { mutableStateOf(typed(ingredient?.price)) }
    var minimum by rememberSaveable { mutableStateOf(typed(ingredient?.minimum)) }
    var counted by rememberSaveable { mutableStateOf("") }
    var portion by rememberSaveable { mutableStateOf(typed(ingredient?.portion)) }
    var guests by rememberSaveable { mutableStateOf(typed(ingredient?.portionGuests ?: 4.0)) }

    val each = (amount(portion) ?: 0.0) / (amount(guests)?.takeIf { it > 0 } ?: Double.POSITIVE_INFINITY)
    val problem = when {
        name.isBlank() -> "Donnez un nom à l'ingrédient."
        all.any { it.id != ingredient?.id && it.name.trim().equals(name.trim(), ignoreCase = true) } -> "Cet ingrédient existe déjà."
        (amount(price) ?: 0.0) <= 0 -> "Entrez le prix habituel."
        amount(minimum) == null || amount(counted) == null -> "Vérifiez les quantités."
        amount(portion) == null -> "Vérifiez la quantité par client."
        amount(portion)!! > 0 && (amount(guests) ?: 0.0) <= 0 -> "Pour combien de clients ?"
        else -> null
    }
    FullForm(
        title = if (ingredient == null) "Nouvel ingrédient" else "Modifier l'ingrédient", problem = problem, busy = busy, onClose = onClose,
        onSave = {
            onSave(
                Ingredient(
                    id = ingredient?.id.orEmpty(), name = name.trim(), shop = shop, unit = unit, price = amount(price)!!,
                    portion = amount(portion)!!, portionGuests = amount(guests)?.takeIf { it > 0 } ?: 4.0, minimum = amount(minimum)!!,
                    counted = amount(counted)!!, countedDay = "", countedAt = null,
                ),
            )
        },
    ) { tried ->
        OutlinedTextField(
            value = name, onValueChange = { name = it.take(60) }, label = { Text("Nom") }, placeholder = { Text("Felfel, batata, dela3…") },
            singleLine = true, isError = tried && name.isBlank(), shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth(),
        )
        Choices("Catégorie", Shop.entries.map { it to it.label }, shop) { shop = it }
        Text(shop.about, style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft)
        Choices("Acheté par", (Pantry.UNITS + unit).distinct().map { it to it }, unit) { unit = it }
        NumberBox("Prix habituel (1 $unit)", "DT", price, tried && (amount(price) ?: 0.0) <= 0) { price = it }
        NumberBox("Prévenir en dessous de", unit, minimum, amount(minimum) == null) { minimum = it }
        if (ingredient == null) NumberBox("Quantité déjà en stock", unit, counted, amount(counted) == null) { counted = it }
        Card {
            Text("Consommation des clients", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NumberBox("Quantité", unit, portion, amount(portion) == null, Modifier.weight(1f)) { portion = it }
                NumberBox("Clients", "", guests, amount(guests) == null, Modifier.weight(1f)) { guests = it }
            }
            Text(
                if (each > 0) "40 clients arrivés = ${Pantry.quantityText(each * 40, unit)} en moins." else "Laissez vide si cela ne dépend pas du nombre de clients.",
                Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft,
            )
        }
    }
}

@Composable
fun CountDialog(ingredient: Ingredient, left: Double, busy: Boolean, onClose: () -> Unit, onSave: (Double) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    val value = Money.parseTyped(text)
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Compter : ${ingredient.name}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("L'application prévoit ${Pantry.quantityText(left, ingredient.unit)}. Comptez le matin, avant les achats et l'arrivée des clients.")
                NumberBox("Quantité réelle", ingredient.unit, text, text.isNotEmpty() && value == null) { text = it }
            }
        },
        confirmButton = { Button(onClick = { value?.let(onSave) }, enabled = value != null && !busy) { Text("Enregistrer") } },
        dismissButton = { TextButton(onClick = onClose) { Text("Annuler", color = FlamingoColors.AccentInk) } },
    )
}

/** The shopping of a morning: quantities, then what was really paid to each shop. */
@Composable
fun PurchaseForm(
    purchase: Purchase?,
    ingredients: List<Ingredient>,
    today: String,
    busy: Boolean,
    onClose: () -> Unit,
    onSave: (date: String, lines: List<PurchaseLine>, paidBy: Map<Shop, Double>, note: String) -> Unit,
) {
    // A purchase keeps the prices of its day, and the ingredients deleted since.
    val rows = remember(purchase?.id) {
        val old = purchase?.lines.orEmpty()
        (old + ingredients.filter { i -> old.none { it.ingredientId == i.id } }.map { PurchaseLine(it.id, it.name, it.shop, it.unit, 0.0, it.price) })
            .sortedBy { it.name.lowercase() }
    }
    val quantities = rememberSaveable(saver = textMap) {
        mutableStateMapOf<String, String>().apply { rows.forEach { put(it.ingredientId, typed(it.quantity)) } }
    }
    val paid = rememberSaveable(saver = textMap) {
        mutableStateMapOf<String, String>().apply { Shop.entries.forEach { put(it.id, typed(purchase?.paidBy?.get(it))) } }
    }
    var date by rememberSaveable { mutableStateOf(purchase?.date ?: today) }
    var note by rememberSaveable { mutableStateOf(purchase?.note.orEmpty()) }
    val context = LocalContext.current

    fun quantity(row: PurchaseLine) = amount(quantities[row.ingredientId].orEmpty())
    val lines = rows.mapNotNull { row -> quantity(row)?.takeIf { it > 0 }?.let { row.copy(quantity = it) } }
    val shops = Shop.entries.filter { shop -> lines.any { it.shop == shop } }
    val paidBy = shops.associateWith { amount(paid[it.id].orEmpty()) ?: 0.0 }
    val missing = shops.find { paidBy.getValue(it) <= 0 }
    val bad = rows.find { quantity(it) == null }
    val problem = when {
        bad != null -> "Vérifiez la quantité : ${bad.name}."
        lines.isEmpty() -> "Entrez la quantité d'au moins un ingrédient."
        missing != null -> "Entrez le total payé : ${missing.label}."
        else -> null
    }
    FullForm(
        title = if (purchase == null) "Achats du matin" else "Modifier l'achat", problem = problem, busy = busy, onClose = onClose,
        onSave = { onSave(date, lines, paidBy, note.trim()) },
        footer = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Total payé", fontWeight = FontWeight.SemiBold)
                    Text("Prévu : ${formatMoney(Pantry.expected(lines))}", style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft)
                }
                Text(formatMoney(Pantry.sum(paidBy.values)), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = FlamingoColors.AccentInk)
            }
        },
    ) { tried ->
        Text("Mettez les quantités. Laissez vide ce qui n'a pas été acheté.", color = FlamingoColors.InkSoft)
        OutlinedButton(
            onClick = {
                val (year, month, day) = date.split("-").map { it.toInt() }
                DatePickerDialog(context, { _, y, m, d -> date = String.format(Locale.US, "%04d-%02d-%02d", y, m + 1, d) }, year, month - 1, day)
                    .apply { datePicker.maxDate = Calendar.getInstance().timeInMillis }.show()
            },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text(dayText(date).replaceFirstChar { it.uppercase() }, color = FlamingoColors.AccentInk) }

        Shop.entries.forEach { shop ->
            val own = rows.filter { it.shop == shop }
            if (own.isEmpty()) return@forEach
            ShopTitle(shop)
            Card {
                own.forEach { row ->
                    val quantity = quantity(row)
                    Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(row.name, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${formatMoney(row.price)} / ${row.unit}" +
                                    if (quantity != null && quantity > 0) " = ${formatMoney(Pantry.expected(listOf(row.copy(quantity = quantity))))}" else "",
                                style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft,
                            )
                        }
                        OutlinedTextField(
                            value = quantities[row.ingredientId].orEmpty(), onValueChange = { quantities[row.ingredientId] = it.take(8) },
                            suffix = { Text(row.unit) }, singleLine = true, isError = quantity == null, shape = MaterialTheme.shapes.medium,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                            modifier = Modifier.width(136.dp).semantics { contentDescription = "${row.name}, en ${row.unit}" },
                        )
                    }
                }
                if (shop in shops) {
                    val expected = Pantry.expected(lines.filter { it.shop == shop })
                    val given = paidBy.getValue(shop)
                    HorizontalDivider(Modifier.padding(vertical = 8.dp), color = FlamingoColors.Line)
                    NumberBox("Total payé, ${shop.label}", "DT", paid[shop.id].orEmpty(), tried && given <= 0) { paid[shop.id] = it }
                    Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Prévu : ${formatMoney(expected)}", style = MaterialTheme.typography.bodySmall, color = FlamingoColors.InkSoft)
                        if (given > 0) DifferenceText(Money.millimesToDt(Money.dtToMillimes(given) - Money.dtToMillimes(expected)))
                    }
                }
            }
        }
        OutlinedTextField(
            value = note, onValueChange = { note = it.take(200) }, label = { Text("Remarque (facultatif)") },
            placeholder = { Text("Prix en hausse, marché fermé…") }, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth(),
        )
    }
}
