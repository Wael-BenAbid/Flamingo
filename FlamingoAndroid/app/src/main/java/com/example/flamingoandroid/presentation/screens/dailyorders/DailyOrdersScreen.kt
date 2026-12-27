package com.example.flamingoandroid.presentation.screens.dailyorders

import android.content.Context
import android.print.PrintAttributes
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Print
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.printing.Ticket
import com.example.flamingoandroid.printing.TicketPrinter
import com.example.flamingoandroid.printing.Tickets
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.text.SimpleDateFormat
import java.util.*

// ── Design tokens ──────────────────────────────────────────────────────────────
private val Ocean get() = FlamingoColors.Background
private val Surface get() = FlamingoColors.Card
private val Outline get() = FlamingoColors.Line
private val Teal get() = FlamingoColors.Success
private val Pearl get() = FlamingoColors.Ink
private val Mist get() = FlamingoColors.InkSoft
private val Flamingo get() = FlamingoColors.AccentInk
private val Jade get() = FlamingoColors.Success
private val Amber get() = FlamingoColors.Warning

private fun fmtDt(d: Double) = String.format(Locale.FRANCE, "%.2f DT", d)

private fun tableLabel(order: TableOrder): String = when {
    order.table_number.isBlank() -> "Sans table"
    order.table_number.first().isDigit() -> "Table ${order.table_number}"
    else -> order.table_number
}

private data class StatusLook(val label: String, val color: Color)

private fun statusLook(status: String): StatusLook = when (status) {
    "paid" -> StatusLook("Payée", Jade)
    "ready" -> StatusLook("Prête", Pearl)
    "preparing" -> StatusLook("En préparation", Amber)
    "pending" -> StatusLook("En attente", Flamingo)
    else -> StatusLook(status.ifBlank { "Inconnu" }, Mist)
}

private enum class OrderFilter(val label: String) { ALL("Toutes"), OPEN("En cours"), PAID("Payées") }

// ── ViewModel ──────────────────────────────────────────────────────────────────

sealed interface DailyOrdersState {
    data object Loading : DailyOrdersState
    data object Failed : DailyOrdersState
    data class Loaded(val orders: List<TableOrder>) : DailyOrdersState
}

class DailyOrdersViewModel : ViewModel() {
    private val db = FirebaseFirestore.getInstance()

    /** Orders of the day, kept up to date while the screen is open. Cancelled ones are left out. */
    fun observeOrders(date: Date): Flow<DailyOrdersState> = callbackFlow {
        trySend(DailyOrdersState.Loading)
        val start = Calendar.getInstance().apply {
            time = date
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        val end = (start.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, 1) }
        val listener = db.collection("table_orders")
            .whereGreaterThanOrEqualTo("created_at", Timestamp(start.time))
            .whereLessThan("created_at", Timestamp(end.time))
            .orderBy("created_at", Query.Direction.ASCENDING)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                when {
                    error != null || snapshot == null -> trySend(DailyOrdersState.Failed)
                    // Nothing in the phone's copy does not mean no order: wait for the server.
                    snapshot.isEmpty && snapshot.metadata.isFromCache -> trySend(DailyOrdersState.Loading)
                    else -> trySend(DailyOrdersState.Loaded(
                        snapshot.documents
                            .mapNotNull { it.toObject(TableOrder::class.java)?.copy(id = it.id) }
                            .filter { it.status != "cancelled" }
                            .asReversed(), // latest order first
                    ))
                }
            }
        awaitClose { listener.remove() }
    }
}

// ── Main screen ────────────────────────────────────────────────────────────────

@Composable
fun DailyOrdersScreen() {
    val context   = LocalContext.current
    val viewModel = remember { DailyOrdersViewModel() }

    var selectedDate by remember { mutableStateOf(Date()) }
    var attempt by remember { mutableIntStateOf(0) }
    var filter by rememberSaveable { mutableStateOf(OrderFilter.ALL) }
    val stateFlow = remember(selectedDate, attempt) { viewModel.observeOrders(selectedDate) }
    // Keyed so that the orders of one day never appear under the date of another.
    val state by key(selectedDate, attempt) { stateFlow.collectAsState(initial = DailyOrdersState.Loading) }

    val dateFmt    = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US) }
    val displayFmt = remember { SimpleDateFormat("EEEE d MMMM yyyy", Locale.FRANCE) }
    val orders = (state as? DailyOrdersState.Loaded)?.orders.orEmpty()

    fun moveDay(offset: Int) {
        selectedDate = Calendar.getInstance().apply {
            time = selectedDate; add(Calendar.DAY_OF_MONTH, offset)
        }.time
    }
    fun printDay() = printReport(
        context, buildDailyOrdersHtml(orders.asReversed(), selectedDate), "Commandes-${dateFmt.format(selectedDate)}")

    // The title and the menu are in the app bar of the activity.
    Column(Modifier.fillMaxSize().background(Ocean)) {
        Row(
            modifier = Modifier.fillMaxWidth().background(Surface).padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = { moveDay(-1) }) {
                Icon(Icons.Default.KeyboardArrowLeft, contentDescription = "Jour précédent", tint = Pearl)
            }
            Text(
                text = displayFmt.format(selectedDate).replaceFirstChar { it.uppercase() },
                color = Pearl, fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.bodyLarge,
                textAlign = TextAlign.Center,
                modifier = Modifier.weight(1f),
            )
            IconButton(onClick = { moveDay(1) }) {
                Icon(Icons.Default.KeyboardArrowRight, contentDescription = "Jour suivant", tint = Pearl)
            }
            PrintMenu(canPrintDay = orders.isNotEmpty(), onPrintDay = ::printDay)
        }

        when (state) {
            DailyOrdersState.Loading -> CenteredMessage("Chargement des commandes…") {
                CircularProgressIndicator(color = Flamingo)
            }
            DailyOrdersState.Failed -> CenteredMessage("Commandes non chargées. Vérifiez la connexion et les droits du compte.") {
                Button(onClick = { attempt++ }, colors = ButtonDefaults.buttonColors(containerColor = FlamingoColors.AccentFill, contentColor = Color.White)) {
                    Text("Réessayer")
                }
            }
            is DailyOrdersState.Loaded ->
                if (orders.isEmpty()) CenteredMessage("Aucune commande pour ce jour.")
                else OrdersList(orders, filter, onFilter = { filter = it })
        }
    }
}

@Composable
private fun PrintMenu(canPrintDay: Boolean, onPrintDay: () -> Unit) {
    val context = LocalContext.current
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) {
            Icon(Icons.Default.Print, contentDescription = "Impression", tint = Flamingo)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text("Rapport du jour (A4 ou PDF)") },
                enabled = canPrintDay,
                onClick = { open = false; onPrintDay() },
            )
            DropdownMenuItem(
                text = { Text("Choisir l'imprimante à tickets") },
                onClick = { open = false; TicketPrinter.choosePrinter(context) },
            )
        }
    }
}

@Composable
private fun CenteredMessage(text: String, content: @Composable () -> Unit = {}) {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
    ) {
        Text(text, color = Mist, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
        content()
    }
}

@Composable
private fun OrdersList(orders: List<TableOrder>, filter: OrderFilter, onFilter: (OrderFilter) -> Unit) {
    val (paid, open) = remember(orders) { orders.partition { it.status == "paid" } }
    val shown = when (filter) {
        OrderFilter.ALL -> orders
        OrderFilter.OPEN -> open
        OrderFilter.PAID -> paid
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(key = "summary") { SummaryCard(orders, paid, open) }
        item(key = "filters") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OrderFilter.entries.forEach { option ->
                    val count = when (option) {
                        OrderFilter.ALL -> orders.size
                        OrderFilter.OPEN -> open.size
                        OrderFilter.PAID -> paid.size
                    }
                    FilterChip(
                        selected = option == filter,
                        onClick = { onFilter(option) },
                        label = { Text("${option.label} · $count") },
                        colors = FilterChipDefaults.filterChipColors(
                            labelColor = Pearl, selectedContainerColor = Pearl, selectedLabelColor = Surface),
                    )
                }
            }
        }
        if (shown.isEmpty()) item(key = "empty") {
            Text("Aucune commande dans cette liste.", color = Mist, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(24.dp))
        }
        items(shown, key = { it.id }) { OrderCard(it) }
    }
}

// ── Summary card ───────────────────────────────────────────────────────────────

@Composable
private fun SummaryCard(orders: List<TableOrder>, paid: List<TableOrder>, open: List<TableOrder>) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, Outline),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Amount("Commandes payées", paid.sumOf { it.finalTotal }, Jade, Modifier.weight(1f))
                Amount("En cours", open.sumOf { it.finalTotal }, Amber, Modifier.weight(1f))
            }
            HorizontalDivider(color = Outline)
            val people = orders.sumOf { it.adults + it.children }
            val articles = orders.sumOf { order -> order.items.sumOf { it.quantity } }
            Text("Commandes : ${orders.size}  ·  Clients : $people  ·  Articles : $articles",
                color = Mist, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun Amount(label: String, value: Double, color: Color, modifier: Modifier) {
    Column(modifier) {
        Text(label, color = Mist, style = MaterialTheme.typography.bodyMedium)
        Text(fmtDt(value), color = color, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge)
    }
}

// ── Order card ─────────────────────────────────────────────────────────────────

@Composable
private fun OrderCard(order: TableOrder) {
    var expanded by rememberSaveable(order.id) { mutableStateOf(false) }
    val status = statusLook(order.status)
    val toggleLabel = if (expanded) "Masquer le détail" else "Voir le détail"
    val time = remember(order.created_at) {
        order.created_at?.let { SimpleDateFormat("HH:mm", Locale.FRANCE).format(it.toDate()) }
    }
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, Outline),
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .clickable(onClickLabel = toggleLabel) { expanded = !expanded }
                .padding(start = 16.dp, top = 14.dp, end = 16.dp, bottom = 6.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f)) {
                    Text(tableLabel(order), color = Pearl, fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleMedium)
                    Text(listOfNotNull(time, order.server_name.ifBlank { null }).joinToString(" · "),
                        color = Mist, style = MaterialTheme.typography.bodyMedium)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(fmtDt(order.finalTotal), color = Pearl, fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleMedium)
                    Text(status.label, color = status.color, fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.bodyMedium)
                }
            }
            if (expanded) OrderDetails(order)
            else if (order.items.isNotEmpty()) {
                Text(order.items.joinToString(", ") { "${it.quantity} × ${it.name}" },
                    color = Mist, style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                Text(toggleLabel, color = Flamingo, style = MaterialTheme.typography.labelLarge)
                TicketButton(order)
            }
        }
    }
}

@Composable
private fun TicketButton(order: TableOrder) {
    val context = LocalContext.current
    var menuOpen by remember { mutableStateOf(false) }
    fun print(ticket: Ticket) {
        menuOpen = false
        TicketPrinter.print(context, "Ticket - ${tableLabel(order)}", listOf(ticket))
    }
    Box {
        TextButton(onClick = { menuOpen = true }) {
            Icon(Icons.Default.Print, contentDescription = null, modifier = Modifier.size(18.dp), tint = Pearl)
            Spacer(Modifier.width(6.dp))
            Text("Ticket", color = Pearl)
        }
        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            DropdownMenuItem(
                text = { Text(if (order.status == "paid") "Ticket client" else "Addition (non payée)") },
                onClick = { print(Tickets.client(order)) },
            )
            DropdownMenuItem(
                text = { Text("Bon de cuisine") },
                enabled = order.items.isNotEmpty(),
                onClick = { print(Tickets.kitchen(order)) },
            )
        }
    }
}

@Composable
private fun OrderDetails(order: TableOrder) {
    Column(Modifier.fillMaxWidth().padding(top = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        HorizontalDivider(color = Outline)
        if (order.clientName.isNotBlank()) DetailRow("Client", order.clientName)
        if (order.adults > 0 || order.children > 0)
            DetailRow("Adultes / enfants", "${order.adults} / ${order.children}")
        order.scheduled_time?.takeIf { it.isNotBlank() }?.let { DetailRow("À servir à", it) }
        if (order.items.isEmpty()) Text("Aucun article", color = Mist, style = MaterialTheme.typography.bodyMedium)
        order.items.forEach { item ->
            Row(Modifier.fillMaxWidth()) {
                Text("${item.quantity} ×", color = Teal, fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(36.dp))
                Column(Modifier.weight(1f)) {
                    Text(item.name, color = Pearl, style = MaterialTheme.typography.bodyMedium)
                    if (item.notes.isNotBlank())
                        Text(item.notes, color = Mist, style = MaterialTheme.typography.bodySmall)
                }
                Text(fmtDt(item.unit_price * item.quantity), color = Pearl, style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (order.discountPercent > 0) DetailRow("Remise comprise", "${order.discountPercent} %")
        if (order.remarque.isNotBlank()) DetailRow("Remarque", order.remarque)
    }
}

@Composable
private fun DetailRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, color = Mist, style = MaterialTheme.typography.bodyMedium)
        Text(value, color = Pearl, style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.End, modifier = Modifier.weight(1f))
    }
}

// ── HTML builder ───────────────────────────────────────────────────────────────

private fun buildDailyOrdersHtml(orders: List<TableOrder>, date: Date): String {
    val dateStr    = SimpleDateFormat("EEEE dd MMMM yyyy", Locale.FRANCE).format(date)
        .replaceFirstChar { it.uppercase() }
    val genStr     = SimpleDateFormat("dd/MM/yyyy à HH:mm", Locale.FRANCE).format(Date())
    val grandTotal = orders.sumOf { it.finalTotal }
    val THIN       = "─".repeat(40)

    fun row(l: String, r: String) =
        """<div class="row"><span>$l</span><span class="bold">$r</span></div>"""
    fun dt(d: Double) = String.format(Locale.FRANCE, "%.2f&nbsp;DT", d)

    val ordersHtml = orders.joinToString("\n") { order ->
        val itemsHtml = if (order.items.isEmpty()) {
            """<div class="hint">(aucun article enregistré)</div>"""
        } else buildString {
            appendLine("""<div class="section-title">ARTICLES</div>""")
            order.items.forEach { item ->
                appendLine("""
                    <div class="row">
                      <span>${item.quantity}&times;&nbsp;${item.name}</span>
                      <span class="bold">${dt(item.unit_price * item.quantity)}</span>
                    </div>
                    <div class="hint">@ ${dt(item.unit_price)} / unité</div>
                """.trimIndent())
            }
            appendLine("""<div class="sep thin">$THIN</div>""")
            if (order.discountPercent > 0) {
                val orderSubtotal = order.items.sumOf { it.unit_price * it.quantity }
                appendLine(row("Sous-total :", dt(orderSubtotal)))
                appendLine("""<div class="row discount"><span>Remise ${order.discountPercent}%</span><span>&minus;&nbsp;${dt(orderSubtotal * order.discountPercent / 100.0)}</span></div>""")
            }
        }

        """
        <div class="order-block">
          <div class="table-header">
            <span>TABLE&nbsp;${order.table_number}</span>
            <span class="total-inline">${dt(order.finalTotal)}</span>
          </div>
          <div class="order-meta">
            ${if (order.server_name.isNotBlank()) row("Serveur&nbsp;:", "<strong>${order.server_name}</strong>") else ""}
            ${if (order.clientName.isNotBlank()) row("Client&nbsp;:", order.clientName) else ""}
            ${if (order.adults > 0 || order.children > 0) row("Personnes&nbsp;:", "${order.adults}A + ${order.children}ENF") else ""}
            ${if (order.source == "walkin") "<div class='source-badge'>Walk-in</div>" else ""}
          </div>
          $itemsHtml
          <div class="total-box">
            <div class="row total-row">
              <span>TOTAL NET</span><span>${dt(order.finalTotal)}</span>
            </div>
          </div>
        </div>
        """.trimIndent()
    }

    return """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8"/>
<title>Commandes du Jour — $dateStr</title>
<style>
  @page { margin: 8mm; size: A4; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Courier New', Courier, monospace; font-size: 11px; color: #000; line-height: 1.55; }
  .doc-header { background: #1A365D; color: #fff; padding: 6mm 5mm; margin-bottom: 5mm; }
  .doc-header h1 { font-size: 15px; font-weight: bold; letter-spacing: 1px; }
  .doc-header p { font-size: 9px; opacity: 0.75; margin-top: 1.5mm; }
  .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 2px solid #1A365D; margin-bottom: 5mm; }
  .summary-cell { text-align: center; padding: 4mm 2mm; border-right: 1px solid #1A365D; }
  .summary-cell:last-child { border-right: none; }
  .summary-cell .val { font-size: 16px; font-weight: bold; color: #FF7A85; }
  .summary-cell .lbl { font-size: 8px; color: #666; letter-spacing: 1px; text-transform: uppercase; }
  .order-block { border: 1px solid #bbb; margin-bottom: 5mm; page-break-inside: avoid; }
  .table-header { background: #1A365D; color: #fff; padding: 3mm 4mm; display: flex; justify-content: space-between; align-items: center; font-weight: bold; font-size: 13px; }
  .total-inline { color: #FF7A85; font-size: 14px; }
  .order-meta { padding: 2mm 4mm; border-bottom: 1px solid #eee; background: #f9f9f9; }
  .row { display: flex; justify-content: space-between; gap: 4px; padding: 1mm 4mm; }
  .bold { font-weight: bold; }
  .hint { font-size: 9px; color: #777; padding: 0 4mm 0 8mm; }
  .sep { padding: 0.5mm 4mm; color: #999; }
  .thin { color: #ccc; }
  .discount { color: #c00; padding: 0 4mm; }
  .source-badge { display: inline-block; background: #FCD34D; color: #333; font-size: 8px; font-weight: bold; padding: 0.5mm 2mm; border-radius: 2mm; margin: 1mm 4mm; }
  .section-title { font-weight: bold; font-size: 10px; letter-spacing: 1px; border-bottom: 1px solid #ddd; padding: 1.5mm 4mm; margin: 1mm 0; background: #f5f5f5; }
  .total-box { border-top: 2px solid #000; padding: 2mm 4mm; background: #f9f9f9; }
  .total-row { font-size: 13px; font-weight: bold; }
</style>
</head>
<body>

<div class="doc-header">
  <h1>FLAMINGO COUCOU BEACH — COMMANDES DU JOUR</h1>
  <p>$dateStr &nbsp;·&nbsp; Généré le $genStr</p>
</div>

<div class="summary-grid">
  <div class="summary-cell"><div class="val">${orders.size}</div><div class="lbl">Tables</div></div>
  <div class="summary-cell"><div class="val">${orders.sumOf { it.adults + it.children }}</div><div class="lbl">Clients</div></div>
  <div class="summary-cell"><div class="val">${orders.sumOf { o -> o.items.sumOf { it.quantity } }}</div><div class="lbl">Articles</div></div>
  <div class="summary-cell"><div class="val">${dt(grandTotal)}</div><div class="lbl">Total</div></div>
</div>

$ordersHtml

</body>
</html>"""
}

// ── Print helper ───────────────────────────────────────────────────────────────

private fun printReport(context: Context, html: String, jobName: String) {
    val webView = WebView(context)
    webView.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String) {
            val pm = context.getSystemService(android.print.PrintManager::class.java)
            pm.print(
                jobName,
                view.createPrintDocumentAdapter(jobName),
                PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(PrintAttributes.Resolution("300dpi", "300dpi", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build()
            )
        }
    }
    webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
}
