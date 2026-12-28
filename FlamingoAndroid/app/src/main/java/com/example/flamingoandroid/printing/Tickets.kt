package com.example.flamingoandroid.printing

import com.example.flamingoandroid.data.models.DailyReport
import com.example.flamingoandroid.data.models.TableOrder
import com.example.flamingoandroid.data.models.TableOrderItem
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Content of every ticket printed by the app. */
object Tickets {
    private fun dt(value: Double) = String.format(Locale.FRANCE, "%.2f DT", value)
    private fun time(date: Date) = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(date)
    private fun plural(count: Int, word: String) = "$count $word${if (count > 1) "s" else ""}"

    private fun MutableList<TicketLine>.header(subtitle: String) {
        add(TicketLine.Text("FLAMINGO", centered = true, bold = true, big = true))
        add(TicketLine.Text("Coucou Beach", centered = true))
        add(TicketLine.Text(subtitle, centered = true, bold = true))
        add(TicketLine.Separator)
    }

    private fun MutableList<TicketLine>.items(items: List<TableOrderItem>) = items.forEach {
        add(TicketLine.Row("${it.quantity} x ${it.name}", dt(it.unit_price * it.quantity)))
    }

    /** For the kitchen: what to prepare, without prices. */
    fun kitchen(order: TableOrder): Ticket = Ticket(buildList {
        add(TicketLine.Text("CUISINE / BAR", centered = true, bold = true))
        add(TicketLine.Text(order.table_number.ifBlank { "Sans table" }, centered = true, bold = true, big = true))
        order.created_at?.let { add(TicketLine.Row("Heure", time(it.toDate()))) }
        order.scheduled_time?.takeIf { it.isNotBlank() }?.let { add(TicketLine.Row("A servir a", it, bold = true)) }
        if (order.server_name.isNotBlank()) add(TicketLine.Row("Serveur", order.server_name))
        add(TicketLine.Separator)
        order.items.forEach {
            add(TicketLine.Text("${it.quantity} x ${it.name}", bold = true, big = true))
            if (it.notes.isNotBlank()) add(TicketLine.Text("  > ${it.notes}"))
        }
        if (order.remarque.isNotBlank()) {
            add(TicketLine.Separator)
            add(TicketLine.Text("Remarque : ${order.remarque}", bold = true))
        }
    })

    /** Automatic ticket: a new order, or only what changed in an order already printed. */
    fun station(change: KitchenChange, station: Station): Ticket = Ticket(buildList {
        val order = change.order
        add(TicketLine.Text(station.label.uppercase(), centered = true, bold = true))
        if (!change.isNew) {
            val title = if (change.added.isEmpty()) "ANNULATION" else "MODIFICATION"
            add(TicketLine.Text("*** $title ***", centered = true, bold = true, big = true))
        }
        add(TicketLine.Text(order.table_number.ifBlank { "Sans table" }, centered = true, bold = true, big = true))
        order.created_at?.let { add(TicketLine.Row("Commande", time(it.toDate()))) }
        order.scheduled_time?.takeIf { it.isNotBlank() }?.let { add(TicketLine.Row("A servir a", it, bold = true)) }
        if (order.server_name.isNotBlank()) add(TicketLine.Row("Serveur", order.server_name))
        add(TicketLine.Separator)
        change.added.forEach {
            add(TicketLine.Text("${if (change.isNew) "" else "+ "}${it.quantity} x ${it.name}", bold = true, big = true))
            if (it.notes.isNotBlank()) add(TicketLine.Text("  > ${it.notes}"))
        }
        change.removed.forEach { add(TicketLine.Text("ANNULE ${it.quantity} x ${it.name}", bold = true, big = true)) }
        if (order.remarque.isNotBlank()) {
            add(TicketLine.Separator)
            add(TicketLine.Text("Remarque : ${order.remarque}", bold = true))
        }
    })

    fun test(station: Station, now: Date = Date()): Ticket = Ticket(buildList {
        header("TICKET DE TEST")
        add(TicketLine.Row("Imprimante", station.label))
        add(TicketLine.Row("Date", time(now)))
        add(TicketLine.Text("2 x Exemple", bold = true, big = true))
    })

    /** For the client. The total is the one recorded on the order. */
    fun client(order: TableOrder): Ticket = Ticket(buildList {
        val paid = order.status == "paid"
        header(if (paid) "TICKET CLIENT" else "ADDITION - NON PAYEE")
        add(TicketLine.Row("Table", order.table_number, bold = true))
        order.created_at?.let { add(TicketLine.Row("Date", time(it.toDate()))) }
        if (order.server_name.isNotBlank()) add(TicketLine.Row("Serveur", order.server_name))
        add(TicketLine.Separator)
        if (order.adults > 0 && order.customAdultPrice > 0)
            add(TicketLine.Row(plural(order.adults, "adulte"), dt(order.adults * order.customAdultPrice)))
        if (order.children > 0 && order.customChildPrice > 0)
            add(TicketLine.Row(plural(order.children, "enfant"), dt(order.children * order.customChildPrice)))
        items(order.items)
        add(TicketLine.Separator)
        if (order.discountPercent > 0) add(TicketLine.Row("Remise comprise", "${order.discountPercent} %"))
        add(TicketLine.Row("TOTAL", dt(order.finalTotal), bold = true, big = true))
        add(TicketLine.Text(""))
        add(TicketLine.Text("Merci de votre visite !", centered = true))
    })

    data class Receipt(
        val tableLabel: String,
        val clientName: String,
        val serverName: String,
        val adults: Int,
        val children: Int,
        val adultUnitPrice: Double,
        val childUnitPrice: Double,
        val reservationTotal: Double,
        val orderItems: List<TableOrderItem>,
        val orderTotal: Double,
        val subtotal: Double,
        val discountPercent: Int,
        val discountAmount: Double,
        val finalTotal: Double,
        val remarque: String,
    )

    /** Payment page: the client's copy, then the detailed copy kept by the establishment. */
    fun payment(receipt: Receipt, now: Date = Date()): List<Ticket> = with(receipt) {
        val clientCopy = Ticket(buildList {
            header("COPIE CLIENT")
            add(TicketLine.Row("Date", time(now)))
            add(TicketLine.Row("Table", tableLabel, bold = true))
            add(TicketLine.Separator)
            items(orderItems)
            if (discountPercent > 0) add(TicketLine.Row("Remise $discountPercent %", "- ${dt(discountAmount)}"))
            add(TicketLine.Separator)
            add(TicketLine.Row("TOTAL", dt(finalTotal), bold = true, big = true))
            add(TicketLine.Text(""))
            add(TicketLine.Text("Merci de votre visite !", centered = true))
        })
        val houseCopy = Ticket(buildList {
            header("COPIE ETABLISSEMENT")
            add(TicketLine.Row("Date", time(now)))
            add(TicketLine.Row("Table", tableLabel, bold = true))
            if (clientName.isNotBlank() && clientName != "—") add(TicketLine.Row("Client", clientName))
            if (serverName.isNotBlank()) add(TicketLine.Row("Serveur", serverName))
            add(TicketLine.Separator)
            if (adults > 0) add(TicketLine.Row("${plural(adults, "adulte")} x ${dt(adultUnitPrice)}", dt(adults * adultUnitPrice)))
            if (children > 0) add(TicketLine.Row("${plural(children, "enfant")} x ${dt(childUnitPrice)}", dt(children * childUnitPrice)))
            items(orderItems)
            add(TicketLine.Separator)
            if (reservationTotal > 0) add(TicketLine.Row("Reservation", dt(reservationTotal)))
            if (orderTotal > 0) add(TicketLine.Row("Consommation", dt(orderTotal)))
            if (discountPercent > 0) {
                add(TicketLine.Row("Sous-total", dt(subtotal)))
                add(TicketLine.Row("Remise $discountPercent %", "- ${dt(discountAmount)}"))
            }
            add(TicketLine.Row("TOTAL", dt(finalTotal), bold = true, big = true))
            if (remarque.isNotBlank()) {
                add(TicketLine.Separator)
                add(TicketLine.Text("Remarque : ${remarque.trim()}"))
            }
            add(TicketLine.Text("Document interne", centered = true))
        })
        listOf(clientCopy, houseCopy)
    }

    /** Summary of the day, with the same lines as the screen. */
    fun dailyReport(report: DailyReport, dateLabel: String, now: Date = Date()): Ticket = Ticket(buildList {
        header("BILAN DU JOUR")
        add(TicketLine.Text(dateLabel, centered = true))
        add(TicketLine.Separator)
        add(TicketLine.Row("Revenus", dt(report.totalRevenue), bold = true))
        add(TicketLine.Row("Achats produits", "- ${dt(report.totalProductCost)}"))
        report.shopping.forEach { add(TicketLine.Row("Achats ${it.shop.label}", "- ${dt(it.paid)}")) }
        add(TicketLine.Row("Avances", "- ${dt(report.totalWorkerAdvances)}"))
        add(TicketLine.Row("Salaires payes", "- ${dt(report.totalWorkerPayments)}"))
        add(TicketLine.Row("Charges du jour", "- ${dt(report.totalDailyCharges)}"))
        report.dayCharges.forEach { add(TicketLine.Row("  ${it.objet}", dt(it.montant))) }
        add(TicketLine.Separator)
        add(TicketLine.Row("BENEFICE", dt(report.netProfit), bold = true, big = true))
        add(TicketLine.Separator)
        add(TicketLine.Row("Reservations", report.totalReservations.toString()))
        add(TicketLine.Row("Confirmees", report.confirmedReservations.toString()))
        add(TicketLine.Row("Annulees", report.cancelledReservations.toString()))
        add(TicketLine.Row("Clients", report.totalClients.toString()))
        add(TicketLine.Text("Imprime le ${time(now)}", centered = true))
    })
}
