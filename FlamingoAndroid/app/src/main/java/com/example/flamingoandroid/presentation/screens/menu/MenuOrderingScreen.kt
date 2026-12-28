package com.example.flamingoandroid.presentation.screens.menu

import android.widget.Toast
import androidx.activity.compose.BackHandler
import android.graphics.Bitmap
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.outlined.Cake
import androidx.compose.material.icons.outlined.LocalBar
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.RiceBowl
import androidx.compose.material.icons.outlined.Sailing
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.flamingoandroid.data.models.MenuCategory
import com.example.flamingoandroid.data.models.MenuItem
import com.example.flamingoandroid.data.models.OrderCartLine
import com.example.flamingoandroid.data.repository.PhotoRepository
import com.example.flamingoandroid.presentation.components.PillTabs
import com.example.flamingoandroid.presentation.screens.tables.TablesGridScreen
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.presentation.viewmodels.MenuOrderingViewModel
import com.example.flamingoandroid.presentation.viewmodels.TablesUiState
import com.example.flamingoandroid.presentation.viewmodels.TablesViewModel
import java.text.Normalizer
import java.util.Calendar
import java.util.Locale

@Composable
fun TableOrderingActivityContent(
    serverId: String,
    serverName: String,
    onExit: () -> Unit = {},
    viewModel: MenuOrderingViewModel = viewModel(),
    tablesViewModel: TablesViewModel = viewModel(),
) {
    val selectedTable by viewModel.selectedTable.collectAsState()
    val categories by viewModel.categories.collectAsState()
    val menuItems by viewModel.menuItems.collectAsState()
    val cart by viewModel.cart.collectAsState()
    val isSubmitting by viewModel.isSubmitting.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()
    val activeOrderId by viewModel.activeOrderId.collectAsState()
    val scheduledTime by viewModel.scheduledTime.collectAsState()
    val sentMessage by viewModel.sentMessage.collectAsState()
    val tablesState by tablesViewModel.uiState.collectAsState()

    val context = LocalContext.current
    LaunchedEffect(sentMessage) {
        sentMessage?.let {
            Toast.makeText(context, it, Toast.LENGTH_LONG).show()
            viewModel.consumeSentMessage()
        }
    }

    // Back from the menu returns to the tables; from the tables, the activity asks before leaving.
    BackHandler(enabled = selectedTable != null) { viewModel.clearSelection() }

    val table = selectedTable
    if (table == null) {
        TablesGridScreen(
            viewModel = tablesViewModel,
            onTableClick = viewModel::selectTable,
            onBack = onExit,
            modifier = Modifier.fillMaxSize(),
        )
    } else {
        TableOrderScreen(
            tableLabel = table,
            serverName = serverName,
            clients = (tablesState as? TablesUiState.Success)?.clientsPerTable?.get(table),
            categories = categories,
            menuItems = menuItems,
            cart = cart,
            editingExisting = activeOrderId != null,
            scheduledTime = scheduledTime,
            onScheduledTimeChange = viewModel::setScheduledTime,
            onAddItem = viewModel::addItem,
            onQuantityChange = viewModel::updateQuantity,
            onNotesChange = viewModel::updateNotes,
            onRemoveItem = viewModel::removeItem,
            onSendOrder = { viewModel.sendOrder(serverId, serverName) },
            onBack = viewModel::clearSelection,
            isSubmitting = isSubmitting,
            errorMessage = errorMessage,
            onDismissError = viewModel::dismissError,
        )
    }
}

private fun String.plain(): String =
    Normalizer.normalize(lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").trim()

private fun isMainDishCategory(name: String): Boolean = name.plain().contains("plat")

/** Menu items have no photo in the database, so the category picks an icon. */
private fun categoryIcon(name: String): ImageVector {
    val n = name.plain()
    return when {
        Regex("boiss|jus|cafe|eau|cocktail|\\bbar\\b|\\bthe\\b").containsMatchIn(n) -> Icons.Outlined.LocalBar
        Regex("dessert|glace|gateau|patisserie|sucre").containsMatchIn(n) -> Icons.Outlined.Cake
        Regex("entree|salade").containsMatchIn(n) -> Icons.Outlined.RiceBowl
        Regex("extra|activite|balade|loisir|\\bmer\\b").containsMatchIn(n) -> Icons.Outlined.Sailing
        else -> Icons.Outlined.Restaurant
    }
}

private fun formatDt(amount: Double): String = String.format(Locale.FRANCE, "%.2f DT", amount)

private data class MenuSection(val id: String, val name: String, val items: List<MenuItem>)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TableOrderScreen(
    tableLabel: String,
    serverName: String,
    clients: Pair<Int, Int>?,          // (adults, children) of the arrived reservation
    categories: List<MenuCategory>,
    menuItems: List<MenuItem>,
    cart: List<OrderCartLine>,
    editingExisting: Boolean,
    scheduledTime: String?,
    onScheduledTimeChange: (String?) -> Unit,
    onAddItem: (MenuItem) -> Unit,
    onQuantityChange: (String, Int) -> Unit,
    onNotesChange: (String, String) -> Unit,
    onRemoveItem: (String) -> Unit,
    onSendOrder: () -> Unit,
    onBack: () -> Unit,
    isSubmitting: Boolean,
    errorMessage: String?,
    onDismissError: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val sections = remember(categories, menuItems) {
        val sorted = categories.sortedBy { it.display_order }
        val known = sorted.map { it.id }.toSet()
        val byCategory = menuItems.groupBy { it.category_id }
        sorted.map { MenuSection(it.id, it.name, byCategory[it.id].orEmpty()) }
            .plus(MenuSection(UNCATEGORIZED, "Non classés", menuItems.filter { it.category_id !in known }))
            .filter { it.items.isNotEmpty() }
    }
    var categoryId by rememberSaveable { mutableStateOf<String?>(null) }
    val shown = sections.filter { it.id == categoryId }.ifEmpty { sections }
    val activeCategory = categoryId?.takeIf { id -> sections.any { it.id == id } }

    val mainDishIds = remember(categories, menuItems) {
        val mainCategories = categories.filter { isMainDishCategory(it.name) }.map { it.id }.toSet()
        menuItems.filter { it.category_id in mainCategories }.map { it.id }.toSet()
    }
    val maxPersons = clients?.let { it.first + it.second }
    var limitMessage by remember { mutableStateOf<String?>(null) }
    var cartOpen by remember { mutableStateOf(false) }

    // One main dish per guest at most, as before.
    fun changeQuantity(itemId: String, quantity: Int) {
        val current = cart.firstOrNull { it.item_id == itemId }?.quantity ?: 0
        if (quantity > current && itemId in mainDishIds && maxPersons != null) {
            val dishes = cart.filter { it.item_id in mainDishIds }.sumOf { it.quantity }
            if (dishes >= maxPersons) {
                limitMessage = "Maximum atteint : $maxPersons plat${if (maxPersons > 1) "s" else ""} " +
                    "pour $maxPersons personne${if (maxPersons > 1) "s" else ""} à cette table."
                return
            }
        }
        if (current == 0 && quantity > 0) {
            menuItems.firstOrNull { it.id == itemId }?.let(onAddItem)
        } else {
            onQuantityChange(itemId, quantity)
        }
    }

    limitMessage?.let { message ->
        AlertDialog(
            onDismissRequest = { limitMessage = null },
            confirmButton = { TextButton(onClick = { limitMessage = null }) { Text("J'ai compris") } },
            title = { Text("Nombre de plats dépassé") },
            text = { Text(message) },
            containerColor = MaterialTheme.colorScheme.surface,
        )
    }

    val count = cart.sumOf { it.quantity }
    val total = cart.sumOf { it.unit_price * it.quantity }

    if (cartOpen) {
        ModalBottomSheet(
            onDismissRequest = { cartOpen = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            CartSheet(
                tableLabel = tableLabel,
                cart = cart,
                total = total,
                editingExisting = editingExisting,
                scheduledTime = scheduledTime,
                onScheduledTimeChange = onScheduledTimeChange,
                onQuantityChange = ::changeQuantity,
                onNotesChange = onNotesChange,
                onRemoveItem = onRemoveItem,
                isSubmitting = isSubmitting,
                errorMessage = errorMessage,
                onSendOrder = onSendOrder,
            )
        }
    }

    Scaffold(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Retour aux tables")
                    }
                },
                title = {
                    Column {
                        Text(tableLabel, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            clients?.let { (adults, children) ->
                                "$adults adulte${if (adults > 1) "s" else ""}" +
                                    if (children > 0) ", $children enfant${if (children > 1) "s" else ""}" else ""
                            } ?: "Servi par $serverName",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
        bottomBar = {
            OrderBar(
                count = count,
                total = total,
                canSend = cart.isNotEmpty() && !isSubmitting,
                isSubmitting = isSubmitting,
                editingExisting = editingExisting,
                onOpenCart = { cartOpen = true },
                onSend = onSendOrder,
            )
        },
    ) { padding ->
        val photos by PhotoRepository.photos.collectAsState()
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (!errorMessage.isNullOrBlank()) {
                item(key = "error") { ErrorBanner(errorMessage, onDismissError) }
            }
            if (editingExisting) {
                item(key = "editing") {
                    Surface(shape = RoundedCornerShape(12.dp), color = FlamingoColors.WarningSoft) {
                        Text(
                            "Cette table a déjà une commande en cours. Vos changements la mettront à jour.",
                            Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            color = FlamingoColors.Warning,
                        )
                    }
                }
            }
            if (sections.size > 1) {
                item(key = "categories") {
                    PillTabs(
                        options = listOf<Pair<String?, String>>(null to "Tout") + sections.map { it.id to it.name },
                        selected = activeCategory,
                        onSelect = { categoryId = it },
                    )
                }
            }
            if (sections.isEmpty()) {
                item(key = "empty") {
                    Text(
                        "Aucun article au menu. Un administrateur peut en ajouter depuis Menus & tables, sur le site web.",
                        Modifier
                            .fillMaxWidth()
                            .padding(32.dp),
                        textAlign = TextAlign.Center,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            shown.forEach { section ->
                item(key = "title-${section.id}") {
                    Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier
                                .size(width = 3.dp, height = 20.dp)
                                .background(FlamingoColors.AccentFill),
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(section.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                }
                items(section.items, key = { it.id }) { item ->
                    MenuItemCard(
                        item = item,
                        icon = categoryIcon(section.name),
                        photo = photos[PhotoRepository.menuKey(item.id)],
                        quantity = cart.firstOrNull { it.item_id == item.id }?.quantity ?: 0,
                        onQuantityChange = { changeQuantity(item.id, it) },
                    )
                }
            }
        }
    }
}

private const val UNCATEGORIZED = "__uncategorized__"

@Composable
private fun ErrorBanner(message: String, onDismiss: () -> Unit) {
    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.errorContainer) {
        Row(Modifier.padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                message,
                Modifier
                    .weight(1f)
                    .padding(vertical = 12.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onErrorContainer,
            )
            TextButton(onClick = onDismiss) { Text("Fermer") }
        }
    }
}

@Composable
private fun QuantityStepper(
    name: String,
    quantity: Int,
    canAdd: Boolean,
    onChange: (Int) -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton(
            onClick = { onChange(quantity - 1) },
            enabled = quantity > 0,
            modifier = Modifier.size(48.dp),
        ) {
            Icon(Icons.Default.Remove, contentDescription = "Retirer un $name")
        }
        Text(
            quantity.toString(),
            Modifier.widthIn(min = 28.dp),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        Spacer(Modifier.width(4.dp))
        FilledIconButton(
            onClick = { onChange(quantity + 1) },
            enabled = canAdd,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.size(48.dp),
        ) {
            Icon(Icons.Default.Add, contentDescription = "Ajouter un $name")
        }
    }
}

@Composable
private fun MenuItemCard(
    item: MenuItem,
    icon: ImageVector,
    /** Shown instead of the icon. */
    photo: Bitmap?,
    quantity: Int,
    onQuantityChange: (Int) -> Unit,
) {
    val available = item.is_available
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            if (quantity > 0) 1.5.dp else 1.dp,
            if (quantity > 0) FlamingoColors.AccentFill else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(64.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (available) FlamingoColors.AccentSoft else MaterialTheme.colorScheme.surfaceVariant),
                contentAlignment = Alignment.Center,
            ) {
                if (photo != null) {
                    Image(
                        remember(photo) { photo.asImageBitmap() },
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        alpha = if (available) 1f else 0.4f,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = if (available) FlamingoColors.AccentInk else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(30.dp),
                    )
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    item.name,
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    if (available) formatDt(item.price) else "Indisponible",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (available || quantity > 0) {
                QuantityStepper(item.name, quantity, canAdd = available, onChange = onQuantityChange)
            }
        }
    }
}

/** Always within thumb reach: opens the cart, or sends straight away. */
@Composable
private fun OrderBar(
    count: Int,
    total: Double,
    canSend: Boolean,
    isSubmitting: Boolean,
    editingExisting: Boolean,
    onOpenCart: () -> Unit,
    onSend: () -> Unit,
) {
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 10.dp) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(14.dp))
                    .clickable(enabled = count > 0, onClickLabel = "Voir le panier", onClick = onOpenCart)
                    .padding(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(FlamingoColors.AccentSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Default.ShoppingCart, contentDescription = null, tint = FlamingoColors.AccentInk)
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        "$count article${if (count > 1) "s" else ""}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(formatDt(total), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                }
                if (count > 0) {
                    Text("Panier", style = MaterialTheme.typography.labelLarge, color = FlamingoColors.AccentInk)
                    Icon(Icons.Default.KeyboardArrowUp, contentDescription = null, tint = FlamingoColors.AccentInk)
                }
            }
            Spacer(Modifier.width(10.dp))
            FilledIconButton(
                onClick = onSend,
                enabled = canSend,
                modifier = Modifier.size(56.dp),
                colors = IconButtonDefaults.filledIconButtonColors(
                    containerColor = FlamingoColors.AccentFill,
                    contentColor = Color.White,
                ),
            ) {
                if (isSubmitting) {
                    CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                } else {
                    Icon(
                        Icons.AutoMirrored.Filled.Send,
                        contentDescription = if (editingExisting) "Mettre à jour la commande" else "Envoyer en cuisine",
                    )
                }
            }
        }
    }
}

@Composable
private fun CartSheet(
    tableLabel: String,
    cart: List<OrderCartLine>,
    total: Double,
    editingExisting: Boolean,
    scheduledTime: String?,
    onScheduledTimeChange: (String?) -> Unit,
    onQuantityChange: (String, Int) -> Unit,
    onNotesChange: (String, String) -> Unit,
    onRemoveItem: (String) -> Unit,
    isSubmitting: Boolean,
    errorMessage: String?,
    onSendOrder: () -> Unit,
) {
    Column(Modifier.padding(horizontal = 20.dp)) {
        Text("Panier", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(tableLabel, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        LazyColumn(
            Modifier
                .weight(1f, fill = false)
                .padding(top = 8.dp),
        ) {
            if (cart.isEmpty()) {
                item {
                    Text(
                        "Le panier est vide.",
                        Modifier.padding(vertical = 24.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(cart, key = { it.item_id }) { line ->
                CartLine(line, onQuantityChange, onNotesChange, onRemoveItem)
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            }
            item(key = "time") { ScheduledTimeRow(scheduledTime, onScheduledTimeChange) }
        }
        if (!errorMessage.isNullOrBlank()) {
            Text(
                errorMessage,
                Modifier.padding(top = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        Row(
            Modifier
                .fillMaxWidth()
                .padding(vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Total", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Text(formatDt(total), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        Button(
            onClick = onSendOrder,
            enabled = cart.isNotEmpty() && !isSubmitting,
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = FlamingoColors.AccentFill, contentColor = Color.White),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 54.dp),
        ) {
            Text(
                when {
                    isSubmitting -> "Envoi en cours…"
                    editingExisting -> "Mettre à jour la commande"
                    else -> "Envoyer en cuisine"
                },
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
            )
        }
        Spacer(Modifier.heightIn(min = 24.dp))
    }
}

@Composable
private fun CartLine(
    line: OrderCartLine,
    onQuantityChange: (String, Int) -> Unit,
    onNotesChange: (String, String) -> Unit,
    onRemoveItem: (String) -> Unit,
) {
    Column(Modifier.padding(vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(line.name, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold)
                Text(
                    formatDt(line.unit_price * line.quantity),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            QuantityStepper(line.name, line.quantity, canAdd = true) { onQuantityChange(line.item_id, it) }
            IconButton(onClick = { onRemoveItem(line.item_id) }) {
                Icon(Icons.Default.Delete, contentDescription = "Supprimer ${line.name}", tint = MaterialTheme.colorScheme.error)
            }
        }
        OutlinedTextField(
            value = line.notes,
            onValueChange = { onNotesChange(line.item_id, it) },
            label = { Text("Note pour la cuisine") },
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 4.dp),
            shape = RoundedCornerShape(12.dp),
            maxLines = 2,
        )
    }
}

@Composable
private fun ScheduledTimeRow(scheduledTime: String?, onChange: (String?) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var hour by remember(scheduledTime) {
        mutableStateOf(
            scheduledTime?.substringBefore(":")?.toIntOrNull()
                ?: ((Calendar.getInstance().get(Calendar.HOUR_OF_DAY) + 1) % 24),
        )
    }
    var minute by remember(scheduledTime) {
        mutableStateOf(scheduledTime?.substringAfter(":")?.toIntOrNull()?.let { (it + 2) / 5 * 5 % 60 } ?: 0)
    }

    Column(Modifier.padding(vertical = 4.dp)) {
        Row(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable(onClickLabel = "Choisir l'heure de service") { open = !open }
                .heightIn(min = 52.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.Schedule, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.width(10.dp))
            Text("Heure de service", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            Text(scheduledTime ?: "Dès que possible", style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold)
        }
        if (open) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TimeStepper(hour, "l'heure") { hour = (hour + it + 24) % 24 }
                Text(":", Modifier.padding(horizontal = 2.dp), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                TimeStepper(minute, "les minutes") { minute = (minute + it * 5 + 60) % 60 }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                if (scheduledTime != null) {
                    TextButton(onClick = {
                        onChange(null)
                        open = false
                    }) { Text("Dès que possible") }
                }
                Button(
                    onClick = {
                        onChange(String.format(Locale.ROOT, "%02d:%02d", hour, minute))
                        open = false
                    },
                    shape = RoundedCornerShape(12.dp),
                ) { Text("Valider l'heure") }
            }
        }
    }
}

@Composable
private fun TimeStepper(value: Int, label: String, onStep: (Int) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { onStep(-1) }) { Icon(Icons.Default.Remove, contentDescription = "Diminuer $label") }
        Text(
            String.format(Locale.ROOT, "%02d", value),
            Modifier.widthIn(min = 32.dp),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )
        IconButton(onClick = { onStep(1) }) { Icon(Icons.Default.Add, contentDescription = "Augmenter $label") }
    }
}
