package com.example.flamingoandroid.printing

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.Settings
import android.text.TextUtils
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.UUID

/**
 * Prints tickets on a small Bluetooth receipt printer (58 or 80 mm) already paired with the
 * phone, or through Android printing (Wi-Fi printers, PDF). The choice is remembered.
 */
object TicketPrinter {
    private const val PREFS = "ticket_printer"
    private const val KEY_ADDRESS = "address"
    private const val KEY_PAPER = "paper"
    private const val ANDROID_PRINTING = "android"
    /** The kitchen's network printer, set on the kitchen page of this device. */
    private const val KITCHEN_PRINTER = "kitchen"
    private val SERIAL_PORT: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    private val busy = Mutex()

    fun print(context: Context, jobName: String, tickets: List<Ticket>) {
        val activity = context.findActivity() ?: return
        when (val address = prefs(activity).getString(KEY_ADDRESS, null)) {
            null -> choosePrinter(activity) { print(activity, jobName, tickets) }
            ANDROID_PRINTING -> printWithAndroid(activity, jobName, tickets)
            else -> printDirectly(activity, address, jobName, tickets)
        }
    }

    /** Lets the user pick the printer, then the paper width. */
    @SuppressLint("MissingPermission") // checked by hasBluetoothPermission
    fun choosePrinter(context: Context, onChosen: () -> Unit = {}) {
        val activity = context.findActivity() ?: return
        if (!hasBluetoothPermission(activity)) {
            MaterialAlertDialogBuilder(activity)
                .setTitle("Choisir l'imprimante")
                .setMessage("Pour une petite imprimante Bluetooth, autorisez l'accès aux appareils à proximité, puis appuyez de nouveau sur Imprimer.")
                .setPositiveButton("Autoriser") { _, _ -> requestBluetoothPermission(activity) }
                .setNeutralButton("Impression Android") { _, _ -> choosePaper(activity, ANDROID_PRINTING, onChosen) }
                .setNegativeButton("Annuler", null)
                .show()
            return
        }
        val adapter = activity.getSystemService(BluetoothManager::class.java)?.adapter
        val devices: List<BluetoothDevice> =
            if (adapter?.isEnabled == true) adapter.bondedDevices.orEmpty().sortedBy { it.name.orEmpty() } else emptyList()
        val kitchen = KitchenStation.settings.value.address.isNotEmpty()
        val addresses = devices.map { it.address } + listOfNotNull(KITCHEN_PRINTER.takeIf { kitchen }) + ANDROID_PRINTING
        val labels = devices.map { it.name ?: it.address } +
            listOfNotNull("Imprimante Wi-Fi de la cuisine".takeIf { kitchen }) + "Impression Android (Wi-Fi ou PDF)"
        MaterialAlertDialogBuilder(activity)
            .setTitle(if (devices.isEmpty()) "Aucune imprimante Bluetooth associée" else "Choisir l'imprimante")
            .setItems(labels.toTypedArray()) { _, which ->
                choosePaper(activity, addresses[which], onChosen)
            }
            .setPositiveButton("Réglages Bluetooth") { _, _ ->
                activity.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    private fun choosePaper(activity: Activity, address: String, onChosen: () -> Unit) {
        val papers = PaperWidth.entries
        MaterialAlertDialogBuilder(activity)
            .setTitle("Largeur du papier")
            .setItems(papers.map { "${it.mm} mm" }.toTypedArray()) { _, which ->
                prefs(activity).edit()
                    .putString(KEY_ADDRESS, address)
                    .putString(KEY_PAPER, papers[which].name)
                    .apply()
                onChosen()
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    private fun printDirectly(activity: Activity, address: String, jobName: String, tickets: List<Ticket>) {
        if (address != KITCHEN_PRINTER && !hasBluetoothPermission(activity)) {
            requestBluetoothPermission(activity)
            return
        }
        val scope = (activity as? LifecycleOwner)?.lifecycleScope ?: return
        // A second tap while a ticket is being sent would print it twice.
        if (busy.isLocked) return
        val paper = paper(activity)
        Toast.makeText(activity, "Impression en cours…", Toast.LENGTH_SHORT).show()
        scope.launch {
            val result = busy.withLock {
                withContext(Dispatchers.IO) {
                    runCatching { send(activity, address, tickets.map { EscPos.encode(it, paper) }) }
                }
            }
            if (result.isSuccess || activity.isFinishing) return@launch
            MaterialAlertDialogBuilder(activity)
                .setTitle("Imprimante injoignable")
                .setMessage((result.exceptionOrNull() as? NetworkPrinter.NotReady)?.message
                    ?: "Vérifiez qu'elle est allumée, chargée et proche du téléphone.")
                .setPositiveButton("Réessayer") { _, _ -> print(activity, jobName, tickets) }
                .setNeutralButton("Autre imprimante") { _, _ ->
                    choosePrinter(activity) { print(activity, jobName, tickets) }
                }
                .setNegativeButton("Annuler", null)
                .show()
        }
    }

    @SuppressLint("MissingPermission") // checked by the caller
    private suspend fun send(context: Context, address: String, tickets: List<ByteArray>) {
        if (address == KITCHEN_PRINTER) {
            NetworkPrinter.send(KitchenStation.settings.value.address, tickets.reduce(ByteArray::plus))
            return
        }
        val adapter = context.getSystemService(BluetoothManager::class.java)?.adapter
        check(adapter?.isEnabled == true) { "Bluetooth éteint" }
        adapter!!.getRemoteDevice(address).createRfcommSocketToServiceRecord(SERIAL_PORT).use { socket ->
            socket.connect()
            tickets.forEach { ticket ->
                // Small printers have a small buffer: long tickets lose lines when sent at once.
                ticket.asList().chunked(512).forEach { part ->
                    socket.outputStream.write(part.toByteArray())
                    delay(40)
                }
                socket.outputStream.flush()
            }
            delay(800) // closing at once cuts the end of the ticket
        }
    }

    private fun printWithAndroid(activity: Activity, jobName: String, tickets: List<Ticket>) {
        val paper = paper(activity)
        val webView = WebView(activity)
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                val lines = tickets.maxOf { it.lines.size }
                activity.getSystemService(PrintManager::class.java).print(
                    jobName,
                    view.createPrintDocumentAdapter(jobName),
                    PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize(
                            "flamingo_${paper.mm}", "Ticket ${paper.mm} mm",
                            mils(paper.mm), mils((40 + lines * 8).coerceAtLeast(120))))
                        .setResolution(PrintAttributes.Resolution("203dpi", "203dpi", 203, 203))
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build(),
                )
            }
        }
        webView.loadDataWithBaseURL(null, html(tickets, paper), "text/html", "UTF-8", null)
    }

    private fun mils(mm: Int) = (mm / 25.4 * 1000).toInt()

    private fun html(tickets: List<Ticket>, paper: PaperWidth): String {
        fun style(bold: Boolean, big: Boolean) =
            (if (bold) "font-weight:bold;" else "") + (if (big) "font-size:16px;" else "")
        val body = tickets.joinToString("") { ticket ->
            ticket.lines.joinToString("", "<section>", "</section>") { line ->
                when (line) {
                    is TicketLine.Text ->
                        "<p style='${style(line.bold, line.big)}${if (line.centered) "text-align:center" else ""}'>${TextUtils.htmlEncode(line.text)}&nbsp;</p>"
                    is TicketLine.Row ->
                        "<div style='${style(line.bold, line.big)}'><span>${TextUtils.htmlEncode(line.left)}</span><span class='r'>${TextUtils.htmlEncode(line.right)}</span></div>"
                    TicketLine.Separator -> "<hr>"
                }
            }
        }
        return """<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>
            @page { margin: 2mm; } * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font: 11px/1.45 monospace; color: #000; max-width: ${paper.mm - 4}mm; }
            section + section { page-break-before: always; }
            div { display: flex; justify-content: space-between; gap: 6px; } .r { white-space: nowrap; }
            hr { border: 0; border-top: 1px dashed #000; margin: 1.5mm 0; }
            </style></head><body>$body</body></html>"""
    }

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun paper(context: Context): PaperWidth =
        PaperWidth.entries.firstOrNull { it.name == prefs(context).getString(KEY_PAPER, null) } ?: PaperWidth.MM58

    private fun hasBluetoothPermission(context: Context) = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    private fun requestBluetoothPermission(activity: Activity) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.BLUETOOTH_CONNECT), 5801)
        }
    }

    private tailrec fun Context.findActivity(): Activity? = when (this) {
        is Activity -> this
        is ContextWrapper -> baseContext.findActivity()
        else -> null
    }
}
