import Foundation
import Observation
import FirebaseFirestore

// MARK: – Firestore value helpers
//
// Les documents Firestore sont écrits par le web, Android et iOS : les nombres peuvent
// arriver en Int, Double ou String, et les prix sont stockés en DT. Ces helpers lisent
// les valeurs de façon tolérante, sans jamais faire échouer tout le document.

enum FirestoreValue {
    static func double(_ value: Any?) -> Double? {
        switch value {
        case let number as NSNumber:
            let d = number.doubleValue
            return d.isFinite ? d : nil
        case let text as String:
            guard let d = Double(text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")),
                  d.isFinite else { return nil }
            return d
        default:
            return nil
        }
    }

    static func int(_ value: Any?) -> Int? {
        guard let d = double(value), abs(d) < Double(Int32.max) else { return nil }
        return Int(d.rounded())
    }

    static func string(_ value: Any?) -> String? {
        switch value {
        case let text as String: return text
        case let number as NSNumber: return number.stringValue
        default: return nil
        }
    }

    /// Prix stocké en DT → millimes.
    static func millimes(_ value: Any?) -> Int64? {
        double(value).map { Money.dtToMillimes($0) }
    }

    static func bool(_ value: Any?) -> Bool? {
        value as? Bool
    }

    static func timestamp(_ value: Any?) -> Timestamp? {
        value as? Timestamp
    }
}

// MARK: – Payment Models

struct TableOrderItemM: Identifiable, Hashable {
    let id = UUID()
    var itemId: String
    var name: String
    var quantity: Int
    var notes: String
    var unitPriceM: Int64

    init(itemId: String = "", name: String, quantity: Int, notes: String = "", unitPriceM: Int64) {
        self.itemId = itemId
        self.name = name
        self.quantity = quantity
        self.notes = notes
        self.unitPriceM = unitPriceM
    }

    init(data: [String: Any]) {
        itemId     = FirestoreValue.string(data["item_id"]) ?? ""
        name       = FirestoreValue.string(data["name"]) ?? "—"
        quantity   = max(0, FirestoreValue.int(data["quantity"]) ?? 0)
        notes      = FirestoreValue.string(data["notes"]) ?? ""
        unitPriceM = max(0, FirestoreValue.millimes(data["unit_price"]) ?? 0)
    }

    var totalM: Int64 { Money.lineTotalMillimes(unitPriceMillimes: unitPriceM, quantity: quantity) }

    /// Format Firestore partagé avec le web (`table_orders.items[]`).
    var firestoreData: [String: Any] {
        [
            "item_id": itemId,
            "name": name,
            "quantity": quantity,
            "unit_price": Money.millimesToDT(unitPriceM),
            "notes": notes,
        ]
    }
}

struct PaymentTableOrder: Identifiable {
    var id: String
    var tableNumber: String
    var status: String
    var items: [TableOrderItemM]
    var totalPriceM: Int64
    var grandTotalM: Int64?
    var discountPercent: Int
    var remarque: String
    var customAdultPriceM: Int64?
    var customChildPriceM: Int64?
    var adults: Int
    var children: Int
    var clientName: String
    var serverName: String
    var source: String
    var createdAt: Timestamp?
    var paidAt: Timestamp?
    /// Set when a payment of this order was cancelled.
    var voidedAt: Timestamp?

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id               = document.documentID
        tableNumber      = FirestoreValue.string(d["table_number"] ?? d["tableNumber"])?.trimmingCharacters(in: .whitespaces) ?? ""
        status           = FirestoreValue.string(d["status"]) ?? "pending"
        items            = (d["items"] as? [[String: Any]] ?? []).map(TableOrderItemM.init(data:))
        totalPriceM      = FirestoreValue.millimes(d["total_price"] ?? d["totalPrice"]) ?? 0
        grandTotalM      = FirestoreValue.millimes(d["grandTotal"])
        discountPercent  = FirestoreValue.int(d["discountPercent"]) ?? 0
        remarque         = FirestoreValue.string(d["remarque"]) ?? ""
        customAdultPriceM = FirestoreValue.millimes(d["customAdultPrice"])
        customChildPriceM = FirestoreValue.millimes(d["customChildPrice"])
        adults           = max(0, FirestoreValue.int(d["adults"]) ?? 0)
        children         = max(0, FirestoreValue.int(d["children"]) ?? 0)
        clientName       = FirestoreValue.string(d["clientName"]) ?? ""
        serverName       = FirestoreValue.string(d["server_name"] ?? d["serverName"]) ?? ""
        source           = FirestoreValue.string(d["source"]) ?? ""
        createdAt        = FirestoreValue.timestamp(d["created_at"] ?? d["createdAt"])
        paidAt           = FirestoreValue.timestamp(d["paidAt"])
        voidedAt         = FirestoreValue.timestamp(d["voidedAt"])
    }

    var isPaid: Bool { status == "paid" }
    var isReady: Bool { status == "ready" }
    var isPreparing: Bool { status == "preparing" || status == "inProgress" }
    var isPending: Bool { status == "pending" }
    var isCancelled: Bool { status == "cancelled" }
}

struct ReservationM: Identifiable {
    var id: String
    var firstName: String
    var lastName: String
    var phone: String
    var adults: Int
    var children: Int
    var date: String
    var time: String
    var positionType: String
    var positionNumber: String?
    var status: String
    var notes: String?
    var totalPriceM: Int64
    var paidAt: Timestamp?
    var grandTotalM: Int64?

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id             = document.documentID
        firstName      = FirestoreValue.string(d["firstName"]) ?? ""
        lastName       = FirestoreValue.string(d["lastName"]) ?? ""
        phone          = FirestoreValue.string(d["phone"]) ?? ""
        adults         = max(0, FirestoreValue.int(d["adults"]) ?? 0)
        children       = max(0, FirestoreValue.int(d["children"]) ?? 0)
        date           = FirestoreValue.string(d["date"]) ?? ""
        time           = FirestoreValue.string(d["time"]) ?? ""
        positionType   = FirestoreValue.string(d["positionType"])?.trimmingCharacters(in: .whitespaces) ?? ""
        positionNumber = FirestoreValue.string(d["positionNumber"])?.trimmingCharacters(in: .whitespaces)
        status         = FirestoreValue.string(d["status"]) ?? "pending"
        notes          = FirestoreValue.string(d["notes"])
        totalPriceM    = FirestoreValue.millimes(d["totalPrice"] ?? d["total_price"]) ?? 0
        paidAt         = FirestoreValue.timestamp(d["paidAt"])
        grandTotalM    = FirestoreValue.millimes(d["grandTotal"])
    }

    var fullName: String {
        let name = "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces)
        return name.isEmpty ? "—" : name
    }

    /// Libellé de table ("Parasol 3") ou nil si la réservation n'est pas placée.
    var tableLabel: String? {
        guard !positionType.isEmpty, let number = positionNumber, !number.isEmpty else { return nil }
        return "\(positionType) \(number)"
    }

    var isPaid: Bool { paidAt != nil }
}

struct PositionM: Identifiable {
    var id: String
    var type: String
    var count: Int
    var priceM: Int64
    var childPriceM: Int64
    var displayOrder: Int
    var available: Bool

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id           = document.documentID
        type         = FirestoreValue.string(d["type"])?.trimmingCharacters(in: .whitespaces) ?? ""
        count        = max(0, FirestoreValue.int(d["count"]) ?? 0)
        priceM       = max(0, FirestoreValue.millimes(d["price"]) ?? 0)
        childPriceM  = max(0, FirestoreValue.millimes(d["childPrice"]) ?? 0)
        displayOrder = max(0, FirestoreValue.int(d["display_order"]) ?? 0)
        available    = FirestoreValue.bool(d["available"]) ?? true
    }

    func tableLabel(number: Int) -> String { "\(type) \(number)" }
}

struct WalkInCategory: Identifiable {
    var id: String
    var name: String
    var displayOrder: Int

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id           = document.documentID
        name         = FirestoreValue.string(d["name"]) ?? "—"
        displayOrder = FirestoreValue.int(d["display_order"]) ?? 99
    }
}

struct WalkInMenuItem: Identifiable {
    var id: String
    var name: String
    var categoryId: String
    var priceM: Int64
    var isAvailable: Bool

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id          = document.documentID
        name        = FirestoreValue.string(d["name"]) ?? "—"
        categoryId  = FirestoreValue.string(d["category_id"]) ?? ""
        priceM      = max(0, FirestoreValue.millimes(d["price"]) ?? 0)
        isAvailable = (FirestoreValue.bool(d["is_available"]) ?? true) && (FirestoreValue.bool(d["available"]) ?? true)
    }
}

/// État d'une table dans la grille de paiement (mêmes règles que le web).
enum TableTileState {
    case paid, both, reservation, order, empty
}

// MARK: – ViewModel

@Observable
@MainActor
final class PaymentViewModel {
    var positions: [PositionM] = []
    var reservations: [ReservationM] = []
    var tableOrders: [PaymentTableOrder] = []
    var isLoading = true
    var errorMessage: String? = nil

    // Walk-in menu
    var walkInCategories: [WalkInCategory] = []
    var walkInItems: [WalkInMenuItem] = []
    var walkInMenuLoading = false

    private let db = Firestore.firestore()
    private var listeners: [ListenerRegistration] = []

    // ── Derived data ───────────────────────────────────────────────

    /// Zones visibles, triées comme sur le web (display_order puis nom).
    var visiblePositions: [PositionM] {
        positions
            .filter { $0.available && !$0.type.isEmpty }
            .sorted { $0.displayOrder != $1.displayOrder ? $0.displayOrder < $1.displayOrder : $0.type < $1.type }
    }

    var reservationByTable: [String: ReservationM] {
        var map: [String: ReservationM] = [:]
        for reservation in reservations {
            guard let label = reservation.tableLabel else { continue }
            map[label] = reservation
        }
        return map
    }

    /// Une commande par table ; en cas de doublon on garde la plus récente.
    var orderByTable: [String: PaymentTableOrder] {
        var map: [String: PaymentTableOrder] = [:]
        for order in tableOrders where !order.tableNumber.isEmpty {
            if let existing = map[order.tableNumber],
               let existingDate = existing.createdAt?.dateValue(),
               let newDate = order.createdAt?.dateValue(),
               existingDate > newDate {
                continue
            }
            map[order.tableNumber] = order
        }
        return map
    }

    func state(for tableLabel: String) -> TableTileState {
        let reservation = reservationByTable[tableLabel]
        let order = orderByTable[tableLabel]
        if reservation?.isPaid == true || order?.isPaid == true { return .paid }
        switch (reservation != nil, order != nil) {
        case (true, true):  return .both
        case (true, false): return .reservation
        case (false, true): return .order
        default:            return .empty
        }
    }

    /// Tarifs de la zone d'une table (via la réservation, sinon via le préfixe du libellé).
    func position(for tableLabel: String) -> PositionM? {
        if let type = reservationByTable[tableLabel]?.positionType.lowercased(), !type.isEmpty,
           let match = positions.first(where: { $0.type.lowercased() == type }) {
            return match
        }
        return visiblePositions.first { tableLabel.lowercased().hasPrefix($0.type.lowercased()) }
    }

    // ── Lifecycle ──────────────────────────────────────────────────

    func startListening() {
        guard listeners.isEmpty else { return }
        isLoading = true
        listenToPositions()
        listenToTableOrders()
        listenToTodayReservations()
    }

    func stopListening() {
        listeners.forEach { $0.remove() }
        listeners.removeAll()
    }

    private func listenToPositions() {
        let handle = db.collection("positions").addSnapshotListener { [weak self] snap, error in
            guard let self else { return }
            if let error { self.errorMessage = error.localizedDescription; self.isLoading = false; return }
            self.positions = (snap?.documents ?? []).map(PositionM.init(document:))
            self.isLoading = false
        }
        listeners.append(handle)
    }

    private func listenToTableOrders() {
        let todayStart = Timestamp(date: Calendar.current.startOfDay(for: Date()))
        let handle = db.collection("table_orders")
            .whereField("created_at", isGreaterThanOrEqualTo: todayStart)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; return }
                self.tableOrders = (snap?.documents ?? [])
                    .map(PaymentTableOrder.init(document:))
                    .filter { !$0.isCancelled }
            }
        listeners.append(handle)
    }

    private func listenToTodayReservations() {
        let handle = db.collection("reservations")
            .whereField("date", isEqualTo: Self.todayString())
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; return }
                self.reservations = (snap?.documents ?? [])
                    .map(ReservationM.init(document:))
                    .filter { ["confirmed", "checked-in"].contains($0.status.lowercased()) && $0.tableLabel != nil }
            }
        listeners.append(handle)
    }

    // ── Payment (mêmes écritures Firestore que FlamingoWeb/src/pages/Payment.tsx) ──

    /// Encaisse une table (réservation et/ou commande).
    func payTable(
        tableLabel: String,
        reservation: ReservationM?,
        order: PaymentTableOrder?,
        clientName: String,
        adults: Int,
        children: Int,
        adultPriceM: Int64,
        childPriceM: Int64,
        items: [TableOrderItemM],
        discountPercent: Int,
        remarque: String
    ) async throws {
        let reservationTotalM = Money.calculateEntryTotal(adults: adults, children: children,
                                                          adultPriceMillimes: adultPriceM, childPriceMillimes: childPriceM)
        let orderTotalM = items.reduce(Int64(0)) { $0 + $1.totalM }
        let totals = Money.applyDiscount(subtotalMillimes: Money.addMillimes(reservationTotalM, orderTotalM),
                                         discountPercent: discountPercent)
        let now = Timestamp(date: Date())
        let today = Self.todayString()
        let batch = db.batch()

        // Ventes par article, au prix réellement encaissé
        for item in items where item.quantity > 0 {
            batch.setData([
                "productName": item.name,
                "productId": item.itemId,
                "quantity": item.quantity,
                "unitSellPrice": Money.millimesToDT(item.unitPriceM),
                "unitBuyPrice": 0,
                "totalPrice": Money.millimesToDT(item.totalM),
                "totalCost": 0,
                "date": today,
                "source": "table_payment",
                "tableLabel": tableLabel,
                "tableOrderId": order?.id ?? "",
                "createdAt": now,
            ], forDocument: db.collection("sales").document())
        }

        var orderPayload: [String: Any] = [
            "status": "paid",
            "paidAt": now,
            "updated_at": now,
            "grandTotal": Money.millimesToDT(totals.finalTotal),
            "discountPercent": discountPercent,
            "discountAmount": Money.millimesToDT(totals.discountAmount),
            "remarque": remarque.trimmingCharacters(in: .whitespacesAndNewlines),
            "customAdultPrice": Money.millimesToDT(adultPriceM),
            "customChildPrice": Money.millimesToDT(childPriceM),
            "adjustedOrderTotal": Money.millimesToDT(orderTotalM),
            "items": items.map(\.firestoreData),
            "adults": adults,
            "children": children,
            "clientName": clientName,
        ]
        if let orderId = order?.id, !orderId.isEmpty {
            batch.updateData(orderPayload, forDocument: db.collection("table_orders").document(orderId))
        } else {
            // Table avec réservation seule : on crée l'entrée table_orders maintenant
            orderPayload["table_number"] = tableLabel
            orderPayload["server_id"] = ""
            orderPayload["server_name"] = ""
            orderPayload["total_price"] = Money.millimesToDT(totals.finalTotal)
            orderPayload["created_at"] = now
            orderPayload["source"] = "reservation_payment"
            batch.setData(orderPayload, forDocument: db.collection("table_orders").document())
        }

        if let reservationId = reservation?.id, !reservationId.isEmpty {
            batch.updateData([
                "paidAt": now,
                "grandTotal": Money.millimesToDT(totals.finalTotal),
            ], forDocument: db.collection("reservations").document(reservationId))
        }

        try await batch.commit()
    }

    /// Annule un paiement (admin / responsable) : la table repasse en « prête ».
    func voidPayment(order: PaymentTableOrder?, reservation: ReservationM?) async throws {
        let orderId = order?.id ?? ""
        let reservationId = reservation?.id ?? ""
        guard !orderId.isEmpty || !reservationId.isEmpty else { throw PaymentError.invalidOrder }

        let now = Timestamp(date: Date())
        let batch = db.batch()
        if !orderId.isEmpty {
            batch.updateData([
                "status": "ready",
                "paidAt": NSNull(),
                "voidedAt": now,
                "updated_at": now,
            ], forDocument: db.collection("table_orders").document(orderId))
        }
        if !reservationId.isEmpty {
            batch.updateData([
                "paidAt": NSNull(),
                "grandTotal": NSNull(),
            ], forDocument: db.collection("reservations").document(reservationId))
        }
        try await batch.commit()
    }

    /// Encaisse un client sans réservation (entrée + consommation).
    func payWalkIn(
        tableLabel: String,
        clientName: String,
        adults: Int,
        children: Int,
        adultUnitPriceM: Int64,
        childUnitPriceM: Int64,
        cartItems: [TableOrderItemM],
        discountPercent: Int,
        remarque: String
    ) async throws {
        let reservationTotalM = Money.calculateEntryTotal(adults: adults, children: children,
                                                          adultPriceMillimes: adultUnitPriceM, childPriceMillimes: childUnitPriceM)
        let orderTotalM = cartItems.reduce(Int64(0)) { $0 + $1.totalM }
        let totals = Money.applyDiscount(subtotalMillimes: Money.addMillimes(reservationTotalM, orderTotalM),
                                         discountPercent: discountPercent)
        let name = clientName.trimmingCharacters(in: .whitespacesAndNewlines)
        let displayName = name.isEmpty ? "—" : name
        let now = Timestamp(date: Date())
        let today = Self.todayString()
        let batch = db.batch()

        for item in cartItems where item.quantity > 0 {
            batch.setData([
                "productName": item.name,
                "productId": item.itemId,
                "quantity": item.quantity,
                "unitSellPrice": Money.millimesToDT(item.unitPriceM),
                "unitBuyPrice": 0,
                "totalPrice": Money.millimesToDT(item.totalM),
                "totalCost": 0,
                "date": today,
                "source": "walkin_payment",
                "tableLabel": tableLabel,
                "createdAt": now,
            ], forDocument: db.collection("sales").document())
        }

        // Entrée enregistrée au prix non remisé ; la remise est une ligne séparée
        if reservationTotalM > 0 {
            batch.setData([
                "productName": "Entrée (\(tableLabel))",
                "productId": "walkin-entry",
                "quantity": 1,
                "unitSellPrice": Money.millimesToDT(reservationTotalM),
                "unitBuyPrice": 0,
                "totalPrice": Money.millimesToDT(reservationTotalM),
                "totalCost": 0,
                "date": today,
                "source": "walkin_entry",
                "tableLabel": tableLabel,
                "adults": adults,
                "children": children,
                "clientName": displayName,
                "createdAt": now,
            ], forDocument: db.collection("sales").document())
        }

        if totals.discountAmount > 0 {
            batch.setData([
                "productName": "Remise \(discountPercent)% — \(tableLabel)",
                "productId": "table-adjustment",
                "quantity": 1,
                "unitSellPrice": Money.millimesToDT(-totals.discountAmount),
                "unitBuyPrice": 0,
                "totalPrice": Money.millimesToDT(-totals.discountAmount),
                "totalCost": 0,
                "date": today,
                "source": "table_adjustment",
                "tableLabel": tableLabel,
                "createdAt": now,
            ], forDocument: db.collection("sales").document())
        }

        batch.setData([
            "table_number": tableLabel,
            "server_id": "",
            "server_name": name.isEmpty ? "Walk-in" : name,
            "status": "paid",
            "items": cartItems.filter { $0.quantity > 0 }.map(\.firestoreData),
            "total_price": Money.millimesToDT(totals.finalTotal),
            "created_at": now,
            "updated_at": now,
            "paidAt": now,
            "grandTotal": Money.millimesToDT(totals.finalTotal),
            "discountPercent": discountPercent,
            "discountAmount": Money.millimesToDT(totals.discountAmount),
            "remarque": remarque.trimmingCharacters(in: .whitespacesAndNewlines),
            "clientName": displayName,
            "adults": adults,
            "children": children,
            "source": "walkin",
        ], forDocument: db.collection("table_orders").document())

        try await batch.commit()
    }

    // ── Walk-in menu ───────────────────────────────────────────────

    func loadMenuForWalkIn() async {
        guard walkInCategories.isEmpty, !walkInMenuLoading else { return }
        walkInMenuLoading = true
        defer { walkInMenuLoading = false }
        do {
            let categorySnap = try await db.collection("menu_categories").getDocuments()
            let itemSnap = try await db.collection("menu_items").getDocuments()
            let availableCategories = categorySnap.documents.filter { FirestoreValue.bool($0.data()["available"]) ?? true }
            walkInCategories = availableCategories
                .map(WalkInCategory.init(document:))
                .sorted { $0.displayOrder < $1.displayOrder }
            walkInItems = itemSnap.documents
                .map(WalkInMenuItem.init(document:))
                .filter(\.isAvailable)
        } catch {
            errorMessage = "Erreur chargement menu : \(error.localizedDescription)"
        }
    }

    // ── Helpers ────────────────────────────────────────────────────

    static func todayString() -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: Date())
    }
}

// MARK: – Errors

enum PaymentError: LocalizedError {
    case invalidOrder

    var errorDescription: String? {
        switch self {
        case .invalidOrder: return "Aucune commande ni réservation à annuler"
        }
    }
}

// MARK: – Helpers

extension Optional where Wrapped == String {
    var isNilOrEmpty: Bool { self?.isEmpty ?? true }
}
