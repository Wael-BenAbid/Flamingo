package com.example.flamingoandroid.presentation.fragments

import android.app.DatePickerDialog
import android.content.Context
import android.graphics.Typeface
import android.os.Bundle
import android.print.PrintAttributes
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.R
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.data.models.DailyCharge
import com.example.flamingoandroid.data.models.DailyReport
import com.example.flamingoandroid.data.repository.InventoryRepository
import com.example.flamingoandroid.databinding.FragmentReportsBinding
import com.example.flamingoandroid.presentation.access.StaffAccess
import com.example.flamingoandroid.presentation.util.formatMoney
import com.example.flamingoandroid.printing.TicketPrinter
import com.example.flamingoandroid.printing.Tickets
import com.example.flamingoandroid.util.Pantry
import com.example.flamingoandroid.util.ShopTotal
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.snackbar.Snackbar
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

class ReportsFragment : Fragment() {

    private var _binding: FragmentReportsBinding? = null
    private val binding get() = _binding!!
    private val firebaseService = FirebaseService()
    private val isoFormatter = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
    private val displayFormatter = SimpleDateFormat("EEEE d MMMM yyyy", Locale.FRANCE)
    private var selectedDateIso: String = ""
    private var currentUserRole: String = ""
    private var report: DailyReport? = null // the one displayed
    private var loadJob: Job? = null

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentReportsBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        if (selectedDateIso.isBlank()) selectedDateIso = isoFormatter.format(java.util.Date())
        report = null

        binding.btnPreviousDay.setOnClickListener { moveDay(-1) }
        binding.btnNextDay.setOnClickListener { moveDay(1) }
        binding.btnReportsDate.setOnClickListener { showDatePicker() }
        binding.btnReportRetry.setOnClickListener { loadReport() }
        binding.btnReportTicket.setOnClickListener { printTicket() }
        binding.btnReportExport.setOnClickListener { showExportDialog() }
        binding.btnAddCharge.setOnClickListener { showAddChargeDialog() }

        viewLifecycleOwner.lifecycleScope.launch {
            val user = firebaseService.getCurrentUser()
            currentUserRole = firebaseService.getCurrentUserRole(user) ?: ""
            val canAddCharge = currentUserRole == StaffAccess.ROLE_ADMIN ||
                               currentUserRole == StaffAccess.ROLE_RESPONSABLE
            binding.btnAddCharge.visibility = if (canAddCharge) View.VISIBLE else View.GONE
            report?.let { render(it) } // shows the edit buttons once the role is known
        }
    }

    override fun onResume() {
        super.onResume()
        loadReport()
    }

    private fun selectedDate(): java.util.Date = isoFormatter.parse(selectedDateIso) ?: java.util.Date()

    private fun dateLabel(): String =
        displayFormatter.format(selectedDate()).replaceFirstChar { it.uppercase(Locale.FRANCE) }

    private fun moveDay(offset: Int) {
        val calendar = Calendar.getInstance().apply { time = selectedDate(); add(Calendar.DAY_OF_MONTH, offset) }
        selectedDateIso = isoFormatter.format(calendar.time)
        loadReport()
    }

    private fun loadReport() {
        loadJob?.cancel() // a slow previous day must not replace the one displayed
        val date = selectedDateIso
        binding.btnReportsDate.text = dateLabel()
        if (report?.date != date) {
            report = null
            showOnly(binding.pbReport)
        }
        loadJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val loaded = firebaseService.loadDailyReport(date)
                report = loaded
                render(loaded)
                showOnly(binding.groupReport)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                report = null
                val denied = (e as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED
                binding.tvReportError.text =
                    if (denied) "Votre compte n'est pas autorisé à lire tous les montants du bilan."
                    else "Bilan non chargé. Vérifiez la connexion."
                showOnly(binding.groupReportError)
            }
        }
    }

    private fun showOnly(visible: View) {
        listOf(binding.pbReport, binding.groupReportError, binding.groupReport).forEach {
            it.visibility = if (it === visible) View.VISIBLE else View.GONE
        }
    }

    private fun printTicket() {
        val current = report ?: return
        TicketPrinter.print(requireContext(), "Bilan-$selectedDateIso", listOf(Tickets.dailyReport(current, dateLabel())))
    }

    private fun showAddChargeDialog() {
        val ctx = requireContext()
        val layout = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (16 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, 0)
        }
        val etObjet = EditText(ctx).apply {
            hint = "Objet (ex: Supermarché, Carburant…)"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            layout.addView(this)
        }
        val etMontant = EditText(ctx).apply {
            hint = "Montant (DT)"
            inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
            layout.addView(this)
        }

        MaterialAlertDialogBuilder(ctx)
            .setTitle("Charge du Jour")
            .setView(layout)
            .setPositiveButton("Enregistrer") { _, _ ->
                val objet = etObjet.text.toString().trim()
                val montantStr = etMontant.text.toString().trim().replace(',', '.')
                val montant = montantStr.toDoubleOrNull()
                if (objet.isBlank() || montant == null || montant <= 0) {
                    Snackbar.make(binding.root, "Objet et montant requis", Snackbar.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                viewLifecycleOwner.lifecycleScope.launch {
                    val result = firebaseService.addDailyCharge(objet, montant, selectedDateIso)
                    if (result.isSuccess) {
                        Snackbar.make(binding.root, "Charge enregistrée", Snackbar.LENGTH_SHORT).show()
                        loadReport()
                    } else {
                        Snackbar.make(binding.root, "Erreur : ${result.exceptionOrNull()?.message}", Snackbar.LENGTH_LONG).show()
                    }
                }
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    private fun showExportDialog() {
        val options = arrayOf("Bilan journalier", "Bilan du stock")
        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Quel bilan imprimer ?")
            .setItems(options) { _, which ->
                when (which) {
                    0 -> exportDetailedReport()
                    1 -> exportStockReport()
                }
            }
            .show()
    }

    private fun exportStockReport() {
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val html = withContext(Dispatchers.IO) { buildStockReportHtml() }
                printHtml(requireContext(), html, "Bilan-Stock-$selectedDateIso")
            } catch (e: Exception) {
                Snackbar.make(binding.root, "Erreur export : ${e.message}", Snackbar.LENGTH_LONG).show()
            }
        }
    }

    private fun exportDetailedReport() {
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val html = withContext(Dispatchers.IO) { buildBilanHtml() }
                printHtml(requireContext(), html, "Bilan-Journalier-$selectedDateIso")
            } catch (e: Exception) {
                Snackbar.make(binding.root, "Erreur export : ${e.message}", Snackbar.LENGTH_LONG).show()
            }
        }
    }

    private fun printHtml(context: Context, html: String, jobName: String) {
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

    private fun showDatePicker() {
        val calendar = Calendar.getInstance()
        try {
            isoFormatter.parse(selectedDateIso)?.let { calendar.time = it }
        } catch (_: Exception) {
            calendar.time = java.util.Date()
        }

        DatePickerDialog(
            requireContext(),
            { _, year, month, dayOfMonth ->
                calendar.set(year, month, dayOfMonth)
                val pickedDate = calendar.time
                selectedDateIso = isoFormatter.format(pickedDate)
                loadReport()
            },
            calendar.get(Calendar.YEAR),
            calendar.get(Calendar.MONTH),
            calendar.get(Calendar.DAY_OF_MONTH)
        ).show()
    }

    // ── HTML builders ─────────────────────────────────────────────────────────

    private suspend fun buildBilanHtml(): String {
        val db      = FirebaseFirestore.getInstance()
        val dateIso = selectedDateIso.ifBlank { isoFormatter.format(java.util.Date()) }
        val dispDate = displayFormatter.format(isoFormatter.parse(dateIso) ?: java.util.Date())
            .replaceFirstChar { it.uppercase() }
        val genStr  = SimpleDateFormat("dd/MM/yyyy à HH:mm", Locale.FRANCE).format(java.util.Date())
        fun dt(d: Double) = String.format(Locale.FRANCE, "%.2f&nbsp;DT", d)

        val cal = Calendar.getInstance()
        isoFormatter.parse(dateIso)?.let { cal.time = it }
        cal.set(Calendar.HOUR_OF_DAY, 0); cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0)
        val startTs = Timestamp(cal.time)
        cal.set(Calendar.HOUR_OF_DAY, 23); cal.set(Calendar.MINUTE, 59)
        cal.set(Calendar.SECOND, 59); cal.set(Calendar.MILLISECOND, 999)
        val endTs = Timestamp(cal.time)

        val summary       = firebaseService.loadDailyReport(dateIso)
        val reservations  = db.collection("reservations").whereEqualTo("date", dateIso).get().await().documents
        val orders        = db.collection("table_orders")
            .whereGreaterThanOrEqualTo("created_at", startTs)
            .whereLessThanOrEqualTo("created_at", endTs)
            .get().await().documents.filter { it.getString("status") != "cancelled" }
        val paidOrderMap  = orders.filter { it.getString("status") == "paid" }
            .associate { doc -> (doc.getString("table_number") ?: "") to doc }
        val sales         = db.collection("sales").whereEqualTo("date", dateIso).get().await().documents
        val advances      = db.collection("advances").whereEqualTo("date", dateIso).get().await().documents
        val payments      = db.collection("payments").whereEqualTo("date", dateIso).get().await().documents
        val dailyCharges  = db.collection("daily_charges").whereEqualTo("date", dateIso).get().await().documents
        val workers       = db.collection("workers").get().await().documents
        val workerNames   = workers.associate { it.id to (it.getString("fullName") ?: it.id) }

        fun row(l: String, r: String, bold: Boolean = false, rColor: String = "#000") = buildString {
            val bStyle = if (bold) "font-weight:bold;" else ""
            append("""<div class="row" style="$bStyle"><span>$l</span><span style="color:$rColor">$r</span></div>""")
        }

        // ── Réservations HTML ─────────────────────────────────────────────────
        val resHtml = if (reservations.isEmpty()) {
            """<div class="empty">Aucune réservation pour ce jour.</div>"""
        } else reservations.joinToString("") { doc ->
            val name = "${doc.getString("firstName") ?: ""} ${doc.getString("lastName") ?: ""}".trim().ifBlank { "—" }
            val pos  = "${doc.getString("positionType") ?: ""}${doc.getString("positionNumber")?.let { " N°$it" } ?: ""}"
            val adults = doc.getLong("adults") ?: 0
            val children = doc.getLong("children") ?: 0
            val status = when (doc.getString("status")) {
                "confirmed" -> "<span class='badge-ok'>CONFIRMÉ</span>"
                "absent"    -> "<span class='badge-warn'>ABSENT</span>"
                "cancelled" -> "<span class='badge-err'>ANNULÉ</span>"
                else        -> "<span class='badge-muted'>${doc.getString("status") ?: ""}</span>"
            }
            val resType = doc.getString("positionType")?.trim() ?: ""
            val resNum  = doc.getString("positionNumber")?.trim() ?: ""
            val tableLabel = listOf(resType, resNum).filter { it.isNotBlank() }.joinToString(" ")
            val paidOrd  = paidOrderMap[tableLabel]
            val customAp = paidOrd?.getDouble("customAdultPrice")
            val amt = if (customAp != null) {
                val customCp = paidOrd.getDouble("customChildPrice") ?: (customAp * 0.5)
                dt(adults.toDouble() * customAp + children.toDouble() * customCp)
            } else {
                doc.getDouble("totalPrice")?.let { dt(it) } ?: "—"
            }
            val phone = doc.getString("phone")?.let { "<br><small style='color:#888'>Tél: $it</small>" } ?: ""
            """<div class="res-row">
              <div class="res-name">$name$phone</div>
              <div class="res-pos">$pos · ${adults}A ${children}ENF</div>
              <div class="res-right">$status <strong>$amt</strong></div>
            </div>"""
        }

        // ── Commandes HTML ────────────────────────────────────────────────────
        val ordersHtml = if (orders.isEmpty()) {
            """<div class="empty">Aucune commande enregistrée.</div>"""
        } else orders.joinToString("") { doc ->
            val table   = doc.getString("table_number") ?: "?"
            val server  = doc.getString("server_name") ?: ""
            val client  = doc.getString("clientName") ?: ""
            val facture = doc.getDouble("grandTotal") ?: doc.getDouble("total_price") ?: 0.0
            val discount = doc.getLong("discountPercent") ?: 0L
            @Suppress("UNCHECKED_CAST")
            val items = doc.get("items") as? List<Map<String,Any?>> ?: emptyList()
            val itemsHtml = items.joinToString("") { item ->
                val n = item["name"] as? String ?: ""; val q = (item["quantity"] as? Number)?.toInt() ?: 0
                val p = (item["unit_price"] as? Number)?.toDouble() ?: 0.0
                """<div class="item-row"><span>&times;$q  $n</span><span>${dt(p * q)}</span></div>"""
            }
            val discountLine = if (discount > 0) """<div class="discount-row">Remise $discount%</div>""" else ""
            """<div class="order-block">
              <div class="table-header"><span>TABLE $table</span><span class="total-val">${dt(facture)}</span></div>
              ${if (server.isNotBlank()) """<div class="order-meta">${row("Serveur :", "<strong>$server</strong>")}</div>""" else ""}
              ${if (client.isNotBlank()) """<div class="order-meta">${row("Client :", client)}</div>""" else ""}
              $itemsHtml
              $discountLine
              <div class="total-box">${row("TOTAL NET", dt(facture), true)}</div>
            </div>"""
        }

        // ── Finances HTML ─────────────────────────────────────────────────────
        val finHtml = buildString {
            advances.forEach { doc ->
                val name = workerNames[doc.getString("workerId")] ?: "?"
                val amt  = doc.getDouble("amount") ?: 0.0
                val reason = doc.getString("reason") ?: ""
                append(row("Avance — $name${if (reason.isNotBlank()) " ($reason)" else ""}", dt(amt), rColor="#c87800"))
            }
            payments.forEach { doc ->
                val name = workerNames[doc.getString("workerId")] ?: "?"
                val amt  = doc.getDouble("amount") ?: 0.0
                val method = doc.getString("method") ?: ""
                append(row("Paiement — $name${if (method.isNotBlank()) " · $method" else ""}", dt(amt), rColor="#9333ea"))
            }
        }

        // ── Ventes HTML ───────────────────────────────────────────────────────
        val salesHtml = sales.joinToString("") { doc ->
            val name = doc.getString("productName") ?: "?"
            val qty  = doc.getLong("quantity") ?: 0L
            val tot  = doc.getDouble("totalPrice") ?: 0.0
            row("$name  ×$qty", dt(tot))
        }

        // ── Poissons ─────────────────────────────────────────────────────────
        val fishMap = mutableMapOf<String, Int>()
        orders.forEach { doc ->
            @Suppress("UNCHECKED_CAST")
            val items = doc.get("items") as? List<Map<String,Any?>> ?: emptyList()
            items.filter { (it["name"] as? String)?.lowercase()?.contains("poisson") == true }
                .forEach { item ->
                    val n = item["name"] as? String ?: ""; val q = (item["quantity"] as? Number)?.toInt() ?: 0
                    fishMap[n] = (fishMap[n] ?: 0) + q
                }
        }
        val totalFish = fishMap.values.sum()
        val fishHtml = if (fishMap.isEmpty()) "" else buildString {
            append("""<div class="section-header fish-header">🐟 POISSONS SORTIS — $totalFish PORTIONS</div>""")
            fishMap.entries.sortedByDescending { it.value }.forEach { (n, q) ->
                append(row(n, "$q portion${if (q > 1) "s" else ""}"))
            }
        }

        // ── Charges du jour HTML ──────────────────────────────────────────────
        val htmlChargeFmt = SimpleDateFormat("d MMMM yyyy 'à' HH:mm:ss", Locale.FRANCE)
        val totalCharges = dailyCharges.sumOf { it.getDouble("montant") ?: 0.0 }
        val chargesHtml = if (dailyCharges.isEmpty()) "" else buildString {
            append("""<div class="section-header charges-header">CHARGES DU JOUR — TOTAL : ${dt(totalCharges)}</div>""")
            dailyCharges.forEach { doc ->
                val objet   = doc.getString("objet") ?: "?"
                val montant = doc.getDouble("montant") ?: 0.0
                val dateStr = doc.getTimestamp("createdAt")?.toDate()?.let { htmlChargeFmt.format(it) } ?: ""
                val label = if (dateStr.isNotBlank()) "$objet  ·  $dateStr" else objet
                append(row(label, "− ${dt(montant)}", rColor="#b91c1c"))
            }
        }

        return """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8"/>
<title>Bilan Journalier — $dispDate</title>
<style>
  @page { margin: 8mm; size: A4; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #000; line-height: 1.5; }
  .doc-header { background: #FF7A85; color: #fff; padding: 6mm 5mm; }
  .doc-header h1 { font-size: 15px; font-weight: bold; letter-spacing: 1px; }
  .doc-header p { font-size: 9px; opacity: 0.85; margin-top: 1mm; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 2px solid #1A365D; margin: 4mm 0; }
  .kpi-cell { text-align: center; padding: 4mm 2mm; border-right: 1px solid #1A365D; }
  .kpi-cell:last-child { border-right: none; }
  .kpi-val { font-size: 14px; font-weight: bold; }
  .kpi-lbl { font-size: 8px; color: #777; text-transform: uppercase; letter-spacing: 1px; }
  .section-header { background: #1A365D; color: #fff; padding: 2mm 4mm; font-weight: bold; font-size: 10px; letter-spacing: 1px; margin: 4mm 0 0; }
  .fish-header { background: #1e6ab0; }
  .charges-header { background: #b91c1c; }
  .row { display: flex; justify-content: space-between; padding: 1.5mm 4mm; border-bottom: 1px solid #f0f0f0; background: #fafafa; }
  .row strong { font-weight: bold; }
  .res-row { display: flex; align-items: center; justify-content: space-between; padding: 2mm 4mm; border-bottom: 1px solid #eee; }
  .res-name { flex: 2; font-weight: bold; }
  .res-pos { flex: 2; color: #555; font-size: 10px; }
  .res-right { flex: 1; text-align: right; }
  .badge-ok   { background:#d1fae5; color:#065f46; padding:1px 4px; border-radius:3px; font-size:8px; font-weight:bold; }
  .badge-warn { background:#fef3c7; color:#92400e; padding:1px 4px; border-radius:3px; font-size:8px; font-weight:bold; }
  .badge-err  { background:#fee2e2; color:#991b1b; padding:1px 4px; border-radius:3px; font-size:8px; font-weight:bold; }
  .badge-muted{ background:#f3f4f6; color:#6b7280; padding:1px 4px; border-radius:3px; font-size:8px; }
  .order-block { border: 1px solid #ccc; margin: 3mm 0; page-break-inside: avoid; }
  .table-header { background: #1A365D; color: #fff; padding: 2mm 4mm; display: flex; justify-content: space-between; font-weight: bold; font-size: 12px; }
  .total-val { color: #FF7A85; }
  .order-meta { padding: 1mm 4mm; background: #f9f9f9; border-bottom: 1px solid #eee; }
  .item-row { display: flex; justify-content: space-between; padding: 1mm 4mm; }
  .discount-row { padding: 1mm 4mm; color: #c00; font-size: 9px; }
  .total-box { border-top: 2px solid #000; padding: 2mm 4mm; background: #f9f9f9; }
  .empty { padding: 3mm 4mm; color: #999; font-style: italic; }
  .profit-box { display:flex; justify-content:space-between; padding: 3mm 4mm; font-size: 13px; font-weight: bold; margin: 2mm 0; }
</style>
</head>
<body>

<div class="doc-header">
  <h1>FLAMINGO COUCOU BEACH — BILAN JOURNALIER</h1>
  <p>$dispDate &nbsp;·&nbsp; Généré le $genStr</p>
</div>

<div class="kpi-grid">
  <div class="kpi-cell"><div class="kpi-val" style="color:#FF7A85">${dt(summary.totalRevenue)}</div><div class="kpi-lbl">Revenus</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:#e63946">${dt(summary.totalExpenses)}</div><div class="kpi-lbl">Dépenses</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:${if (summary.netProfit >= 0) "#10b981" else "#e63946"}">${dt(summary.netProfit)}</div><div class="kpi-lbl">Bénéfice Net</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:#1A365D">${summary.totalClients}</div><div class="kpi-lbl">Clients</div></div>
</div>

<div class="section-header">ACTIVITÉ DU JOUR</div>
${row("Réservations du jour", summary.totalReservations.toString())}
${row("Confirmées", summary.confirmedReservations.toString(), rColor="#065f46")}
${row("Annulées", summary.cancelledReservations.toString(), rColor="#991b1b")}
${row("Tables servies (payées)", summary.totalArrivals.toString())}
${row("Clients", summary.totalClients.toString())}

<div class="section-header">RÉSUMÉ FINANCIER</div>
${row("Revenus tables payées", dt(summary.totalRevenue))}
${row("Coût produits vendus", dt(summary.totalProductCost), rColor="#c83232")}
${summary.shopping.joinToString("") { row("Achats ${it.shop.label} (${it.items.joinToString { i -> "${i.name} ${Pantry.quantityText(i.quantity, i.unit)}" }})", dt(it.paid), rColor="#c83232") }}
${row("Avances travailleurs", dt(summary.totalWorkerAdvances), rColor="#c83232")}
${row("Paiements travailleurs", dt(summary.totalWorkerPayments), rColor="#c83232")}
${if (summary.totalDailyCharges > 0) row("Charges du jour", "− ${dt(summary.totalDailyCharges)}", rColor="#b91c1c") else ""}
<div class="profit-box" style="background:${if (summary.netProfit >= 0) "#d1fae5" else "#fee2e2"};color:${if (summary.netProfit >= 0) "#065f46" else "#991b1b"}">
  <span>BÉNÉFICE NET</span><span>${dt(summary.netProfit)}</span>
</div>

$fishHtml

<div class="section-header">RÉSERVATIONS (${reservations.size})</div>
$resHtml

<div class="section-header">COMMANDES &amp; FACTURES (${orders.size} tables)</div>
$ordersHtml

${if (sales.isNotEmpty()) """<div class="section-header">VENTES PRODUITS (${sales.size} articles)</div>$salesHtml""" else ""}
${if (finHtml.isNotBlank()) """<div class="section-header">MOUVEMENTS FINANCIERS TRAVAILLEURS</div>$finHtml""" else ""}
$chargesHtml

</body>
</html>"""
    }

    private suspend fun buildStockReportHtml(): String {
        val db      = FirebaseFirestore.getInstance()
        val dateIso = selectedDateIso.ifBlank { isoFormatter.format(java.util.Date()) }
        val dispDate = displayFormatter.format(isoFormatter.parse(dateIso) ?: java.util.Date())
            .replaceFirstChar { it.uppercase() }
        val genStr  = SimpleDateFormat("dd/MM/yyyy à HH:mm", Locale.FRANCE).format(java.util.Date())
        fun dt(d: Double) = String.format(Locale.FRANCE, "%.2f&nbsp;DT", d)

        val inventory = db.collection("inventory").get().await().documents
        val sales     = db.collection("sales").whereEqualTo("date", dateIso).get().await().documents
        val left      = InventoryRepository().getInventoryItems().associateBy { it.id } // orders deducted
        val getQty = { doc: com.google.firebase.firestore.DocumentSnapshot ->
            left[doc.id]?.ordered?.let { left.getValue(doc.id).stockQuantity }
                ?: (doc.getLong("stockQuantity") ?: doc.getLong("quantity") ?: 0L).toInt()
        }
        val getMin = { doc: com.google.firebase.firestore.DocumentSnapshot ->
            (doc.getLong("minStock") ?: doc.getLong("minimumStock") ?: 0L).toInt()
        }
        val totalValue    = inventory.sumOf { (it.getDouble("buyPrice") ?: 0.0) * getQty(it) }
        val criticalCount = inventory.count { val q = getQty(it); q > 0 && q <= getMin(it) }
        val outOfStock    = inventory.count { getQty(it) == 0 }

        val salesHtml = if (sales.isEmpty()) """<div class="empty">Aucune vente enregistrée.</div>"""
        else sales.joinToString("") { doc ->
            val name = doc.getString("productName") ?: "?"
            val qty  = doc.getLong("quantity") ?: 0L
            val tot  = doc.getDouble("totalPrice") ?: 0.0
            """<div class="row"><span>$name &times;$qty</span><span>${dt(tot)}</span></div>"""
        }

        val byCategory = inventory.groupBy { it.getString("category")?.trim()?.ifBlank { "Autre" } ?: "Autre" }
        val detailHtml = byCategory.entries.sortedBy { it.key }.joinToString("") { (cat, items) ->
            buildString {
                append("""<div class="cat-header">$cat</div>""")
                items.forEach { doc ->
                    val name   = doc.getString("name") ?: "?"
                    val qty    = getQty(doc); val min = getMin(doc)
                    val val_   = (doc.getDouble("buyPrice") ?: 0.0) * qty
                    val unit   = doc.getString("unit")?.let { " $it" } ?: ""
                    val status = when { qty == 0 -> "RUPTURE"; qty <= min -> "CRITIQUE"; else -> "OK" }
                    val stColor = when (status) { "RUPTURE" -> "#c00"; "CRITIQUE" -> "#e67e00"; else -> "#065f46" }
                    append("""<div class="row">
                      <span>$name</span>
                      <span>$qty$unit / min $min — ${dt(val_)} — <strong style="color:$stColor">$status</strong></span>
                    </div>""")
                }
            }
        }

        return """<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"/><title>Bilan Stock — $dispDate</title>
<style>
  @page { margin: 8mm; size: A4; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #000; line-height: 1.5; }
  .doc-header { background: #1A365D; color: #fff; padding: 6mm 5mm; }
  .doc-header h1 { font-size: 15px; font-weight: bold; }
  .doc-header p { font-size: 9px; opacity: 0.8; margin-top: 1mm; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 2px solid #1A365D; margin: 4mm 0; }
  .kpi-cell { text-align: center; padding: 4mm 2mm; border-right: 1px solid #1A365D; }
  .kpi-cell:last-child { border-right: none; }
  .kpi-val { font-size: 14px; font-weight: bold; }
  .kpi-lbl { font-size: 8px; color: #777; text-transform: uppercase; }
  .section-header { background: #1A365D; color: #fff; padding: 2mm 4mm; font-weight: bold; font-size: 10px; margin: 4mm 0 0; }
  .cat-header { background: #e8f0fb; color: #1A365D; padding: 1.5mm 4mm; font-weight: bold; border-bottom: 1px solid #c5d8f5; }
  .row { display: flex; justify-content: space-between; padding: 1.5mm 4mm; border-bottom: 1px solid #f0f0f0; background: #fafafa; }
  .empty { padding: 3mm 4mm; color: #999; font-style: italic; }
</style>
</head><body>
<div class="doc-header">
  <h1>FLAMINGO COUCOU BEACH — BILAN STOCK</h1>
  <p>$dispDate &nbsp;·&nbsp; Généré le $genStr</p>
</div>
<div class="kpi-grid">
  <div class="kpi-cell"><div class="kpi-val" style="color:#1A365D">${inventory.size}</div><div class="kpi-lbl">Articles</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:#e67e00">$criticalCount</div><div class="kpi-lbl">Critiques</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:#c00">$outOfStock</div><div class="kpi-lbl">Rupture</div></div>
  <div class="kpi-cell"><div class="kpi-val" style="color:#FF7A85">${dt(totalValue)}</div><div class="kpi-lbl">Valeur stock</div></div>
</div>
<div class="section-header">CONSOMMÉS AUJOURD'HUI (${sales.size} articles)</div>
$salesHtml
<div class="section-header">ÉTAT DU STOCK — TOUS LES ARTICLES</div>
$detailHtml
</body></html>"""
    }

    private val chargeTimeFmt = SimpleDateFormat("'Ajoutée à' HH:mm", Locale.FRANCE)

    private fun render(report: DailyReport) {
        fun minus(amount: Double) = if (amount > 0) "− ${formatMoney(amount)}" else formatMoney(amount)

        binding.tvReportNetLabel.text = if (report.netProfit < 0) "Perte du jour" else "Bénéfice net"
        binding.tvReportNet.text = formatMoney(report.netProfit)

        binding.tvReportRevenue.text = formatMoney(report.totalRevenue)
        binding.tvReportProductCost.text = minus(report.totalProductCost)
        showShopping(report.shopping)
        binding.tvReportAdvances.text = minus(report.totalWorkerAdvances)
        binding.tvReportPayments.text = minus(report.totalWorkerPayments)
        binding.tvReportCharges.text = minus(report.totalDailyCharges)
        binding.tvReportExpenses.text = minus(report.totalExpenses + report.totalDailyCharges)

        binding.tvReportReservations.text = report.totalReservations.toString()
        binding.tvReportConfirmed.text = report.confirmedReservations.toString()
        binding.tvReportCancelled.text = report.cancelledReservations.toString()
        binding.tvReportClients.text = report.totalClients.toString()

        binding.tvNoCharges.visibility = if (report.dayCharges.isEmpty()) View.VISIBLE else View.GONE
        populateChargesList(report.dayCharges)
    }

    /** One line for each shop, with what was bought there. */
    private fun showShopping(shopping: List<ShopTotal>) {
        val ctx = requireContext()
        val gap = (8 * resources.displayMetrics.density).toInt()
        binding.llReportShopping.removeAllViews()
        shopping.forEach { (shop, paid, items) ->
            val label = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                addView(TextView(ctx).apply {
                    text = "Achats ${shop.label}"
                    setTextColor(ctx.getColor(R.color.text_primary))
                    textSize = 15f
                })
                addView(TextView(ctx).apply {
                    text = items.joinToString { "${it.name} ${Pantry.quantityText(it.quantity, it.unit)}" }
                    setTextColor(ctx.getColor(R.color.text_secondary))
                    textSize = 13f
                })
            }
            binding.llReportShopping.addView(LinearLayout(ctx).apply {
                setPadding(0, gap, 0, gap)
                addView(label)
                addView(TextView(ctx).apply {
                    text = "− ${formatMoney(paid)}"
                    setTextColor(ctx.getColor(R.color.text_primary))
                    textSize = 15f
                    setTypeface(typeface, Typeface.BOLD)
                })
            })
        }
    }

    private fun populateChargesList(charges: List<DailyCharge>) {
        val ctx = requireContext()
        val canEdit = currentUserRole == StaffAccess.ROLE_ADMIN || currentUserRole == StaffAccess.ROLE_RESPONSABLE
        val gap = (8 * resources.displayMetrics.density).toInt()
        binding.llChargesList.removeAllViews()

        charges.forEach { charge ->
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(0, gap, 0, gap)
            }
            val description = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
            description.addView(TextView(ctx).apply {
                text = charge.objet
                setTextColor(ctx.getColor(R.color.text_primary))
                textSize = 15f
            })
            charge.createdAt?.toDate()?.let { created ->
                description.addView(TextView(ctx).apply {
                    text = chargeTimeFmt.format(created)
                    setTextColor(ctx.getColor(R.color.text_secondary))
                    textSize = 13f
                })
            }
            row.addView(description)
            row.addView(TextView(ctx).apply {
                text = formatMoney(charge.montant)
                setTextColor(ctx.getColor(R.color.error))
                textSize = 15f
                setTypeface(typeface, Typeface.BOLD)
            })
            if (canEdit) {
                row.addView(MaterialButton(ctx, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                    text = "Modifier"
                    contentDescription = "Modifier la charge ${charge.objet}"
                    setOnClickListener { showEditChargeDialog(charge) }
                })
            }
            binding.llChargesList.addView(row)
        }
    }

    private fun showEditChargeDialog(charge: DailyCharge) {
        val ctx = requireContext()
        val layout = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (16 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, 0)
        }
        val etObjet = EditText(ctx).apply {
            hint = "Objet"
            setText(charge.objet)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            layout.addView(this)
        }
        val etMontant = EditText(ctx).apply {
            hint = "Montant (DT)"
            setText(charge.montant.toString())
            inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
            layout.addView(this)
        }

        MaterialAlertDialogBuilder(ctx)
            .setTitle("Modifier la charge")
            .setView(layout)
            .setPositiveButton("Enregistrer") { _, _ ->
                val objet = etObjet.text.toString().trim()
                val montant = etMontant.text.toString().trim().replace(',', '.').toDoubleOrNull()
                if (objet.isBlank() || montant == null || montant <= 0) {
                    Snackbar.make(binding.root, "Objet et montant requis", Snackbar.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                viewLifecycleOwner.lifecycleScope.launch {
                    val result = firebaseService.updateDailyCharge(charge.id, objet, montant)
                    if (result.isSuccess) {
                        Snackbar.make(binding.root, "Charge modifiée", Snackbar.LENGTH_SHORT).show()
                        loadReport()
                    } else {
                        Snackbar.make(binding.root, "Erreur : ${result.exceptionOrNull()?.message}", Snackbar.LENGTH_LONG).show()
                    }
                }
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }
}
