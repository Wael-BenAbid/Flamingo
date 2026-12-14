import SwiftUI
import FirebaseFirestore
import FirebaseAuth

// MARK: – Models

/// Article de `menu_items` (mêmes alias de champs que FlamingoWeb/PlaceOrder.tsx).
struct MenuItemM: Identifiable {
    var id: String
    var name: String
    /// Prix en DT tel que stocké dans Firestore.
    var price: Double
    var categoryId: String?
    var available: Bool

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id         = document.documentID
        name       = FirestoreValue.string(d["name"]) ?? "—"
        price      = max(0, FirestoreValue.double(d["price"]) ?? 0)
        categoryId = FirestoreValue.string(d["category_id"] ?? d["categoryId"] ?? d["category"])
        available  = (FirestoreValue.bool(d["available"]) ?? true)
            && (FirestoreValue.bool(d["is_available"]) ?? true)
            && (FirestoreValue.bool(d["isAvailable"]) ?? true)
    }

    var priceM: Int64 { Money.dtToMillimes(price) }
}

struct OrderLine: Identifiable {
    let id = UUID()
    var item: MenuItemM
    var quantity: Int
    var note: String = ""
}

@Observable
@MainActor
final class PlaceOrderViewModel {
    var menuItems: [MenuItemM] = []
    var orderLines: [OrderLine] = []
    var tableNumber: String = ""
    var category: String = "cuisine"
    var isLoading = false
    var isSubmitting = false
    var successMessage: String? = nil
    var errorMessage: String? = nil

    private let db = Firestore.firestore()

    func loadMenu() async {
        isLoading = true
        do {
            let snap = try await db.collection("menu_items").getDocuments()
            menuItems = snap.documents.map(MenuItemM.init(document:))
                .filter(\.available)
                .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    func addToOrder(_ item: MenuItemM) {
        if let idx = orderLines.firstIndex(where: { $0.item.id == item.id }) {
            orderLines[idx].quantity += 1
        } else {
            orderLines.append(OrderLine(item: item, quantity: 1))
        }
    }

    func removeFromOrder(_ item: MenuItemM) {
        if let idx = orderLines.firstIndex(where: { $0.item.id == item.id }) {
            if orderLines[idx].quantity > 1 {
                orderLines[idx].quantity -= 1
            } else {
                orderLines.remove(at: idx)
            }
        }
    }

    func quantityFor(_ item: MenuItemM) -> Int {
        orderLines.first { $0.item.id == item.id }?.quantity ?? 0
    }

    var totalM: Int64 {
        orderLines.reduce(Int64(0)) { $0 + Money.multiplyMillimes($1.item.priceM, $1.quantity) }
    }

    var total: Double { Money.millimesToDT(totalM) }

    func submitOrder() async {
        guard !tableNumber.trimmingCharacters(in: .whitespaces).isEmpty else {
            errorMessage = "Veuillez saisir un numéro de table."
            return
        }
        guard !orderLines.isEmpty else {
            errorMessage = "Le panier est vide."
            return
        }

        isSubmitting = true
        errorMessage = nil

        let user = Auth.auth().currentUser
        let serverName = user?.displayName ?? user?.email ?? "Serveur"
        let serverId = user?.uid ?? "unknown"

        // Même forme que FlamingoWeb : item_id, name, quantity, notes, unit_price (DT).
        let items: [[String: Any]] = orderLines.map { line in
            [
                "item_id": line.item.id,
                "name": line.item.name,
                "quantity": line.quantity,
                "notes": line.note,
                "unit_price": Money.millimesToDT(line.item.priceM)
            ]
        }

        let data: [String: Any] = [
            "server_id": serverId,
            "server_name": serverName,
            "table_number": tableNumber.trimmingCharacters(in: .whitespaces),
            "status": "pending",
            "items": items,
            "total_price": total,
            "category": category,
            "created_at": Timestamp(),
            "updated_at": Timestamp()
        ]

        do {
            try await db.collection("table_orders").addDocument(data: data)
            orderLines.removeAll()
            tableNumber = ""
            successMessage = "Commande envoyée en cuisine !"
        } catch {
            errorMessage = "Impossible d'envoyer la commande : \(error.localizedDescription)"
        }

        isSubmitting = false
    }
}

// MARK: – View

struct PlaceOrderView: View {
    @State private var vm = PlaceOrderViewModel()
    @State private var showCart = false

    var body: some View {
        NavigationStack {
            ZStack {
                Color.oceanNight.ignoresSafeArea()

                VStack(spacing: 0) {
                    // Category picker with visual indicators
                    Picker("Catégorie", selection: $vm.category) {
                        Label("Cuisine", systemImage: "flame").tag("cuisine")
                        Label("Bar", systemImage: "wineglass").tag("bar")
                    }
                    .pickerStyle(.segmented)
                    .padding()

                    if vm.isLoading {
                        ProgressView()
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    } else {
                        List(vm.menuItems) { item in
                            MenuItemRow(
                                item: item,
                                quantity: vm.quantityFor(item),
                                onAdd: { vm.addToOrder(item) },
                                onRemove: { vm.removeFromOrder(item) }
                            )
                        }
                        .listStyle(.plain)
                    }
                }
                .navigationTitle("Prise de commande")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            showCart = true
                        } label: {
                            Label("Panier", systemImage: "cart.fill")
                                .overlay(alignment: .topTrailing) {
                                    if !vm.orderLines.isEmpty {
                                        Text("\(vm.orderLines.count)")
                                            .font(.caption2).bold()
                                            .foregroundStyle(.white)
                                            .padding(4)
                                            .background(.red)
                                            .clipShape(Circle())
                                            .offset(x: 8, y: -8)
                                    }
                                }
                        }
                    }
                }
                .sheet(isPresented: $showCart) {
                    CartSheet(vm: vm)
                }
                .alert("Succès", isPresented: .constant(vm.successMessage != nil)) {
                    Button("OK") { vm.successMessage = nil }
                } message: {
                    Text(vm.successMessage ?? "")
                }
                .alert("Erreur", isPresented: .constant(vm.errorMessage != nil)) {
                    Button("OK") { vm.errorMessage = nil }
                } message: {
                    Text(vm.errorMessage ?? "")
                }
            }
            .task { await vm.loadMenu() }
        }
    }
}

private struct MenuItemRow: View {
    let item: MenuItemM
    let quantity: Int
    let onAdd: () -> Void
    let onRemove: () -> Void

    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).font(.subheadline).fontWeight(.medium)
                Text(String(format: "%.2f DT", item.price))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            if quantity > 0 {
                HStack(spacing: 12) {
                    Button(action: onRemove) {
                        Image(systemName: "minus.circle.fill").foregroundStyle(.red)
                    }
                    Text("\(quantity)").font(.subheadline).fontWeight(.bold).frame(minWidth: 20)
                    Button(action: onAdd) {
                        Image(systemName: "plus.circle.fill").foregroundStyle(.lagoonTeal)
                    }
                }
                .buttonStyle(.plain)
            } else {
                Button(action: onAdd) {
                    Image(systemName: "plus.circle.fill")
                        .foregroundStyle(.lagoonTeal).font(.title3)
                }
                .buttonStyle(.plain)
            }
        }
    }

}

private struct CartSheet: View {
    @Bindable var vm: PlaceOrderViewModel
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Table") {
                    TextField("Numéro de table", text: $vm.tableNumber)
                        .keyboardType(.numberPad)
                }

                Section("Articles (\(vm.orderLines.count))") {
                    ForEach(vm.orderLines) { line in
                        HStack {
                            Text(line.item.name)
                            Spacer()
                            Text("×\(line.quantity)")
                                .foregroundStyle(.secondary)
                            Text(String(format: "%.2f DT", line.item.price * Double(line.quantity)))
                                .fontWeight(.medium)
                        }
                    }
                }

                Section {
                    HStack {
                        Text("Total").fontWeight(.bold)
                        Spacer()
                        Text(String(format: "%.2f DT", vm.total))
                            .fontWeight(.bold).foregroundStyle(.lagoonTeal)
                    }
                }

                Section {
                    Button {
                        Task {
                            await vm.submitOrder()
                            if vm.errorMessage == nil { dismiss() }
                        }
                    } label: {
                        if vm.isSubmitting {
                            ProgressView()
                        } else {
                            Label("Envoyer la commande", systemImage: "paperplane.fill")
                                .frame(maxWidth: .infinity)
                        }
                    }
                    .disabled(vm.isSubmitting || vm.orderLines.isEmpty)
                }
            }
            .navigationTitle("Panier")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Fermer") { dismiss() }
                }
            }
        }
    }
}

// MARK: – Visual Table Grid (for future PlaceOrderView enhancement)

enum TableStatus { case free, reserved, occupied }

struct TableGridView: View {
    let positions: [PositionM]
    let reservations: [ReservationM]
    let activeOrders: [PaymentTableOrder]
    let onTableTap: (String) -> Void

    private func reservation(for label: String) -> ReservationM? {
        reservations.first { $0.tableLabel == label }
    }

    private func order(for label: String) -> PaymentTableOrder? {
        activeOrders.first { $0.tableNumber == label }
    }

    private func tableStatus(_ label: String) -> TableStatus {
        if order(for: label) != nil { return .occupied }
        if let res = reservation(for: label), ["confirmed", "checked-in"].contains(res.status.lowercased()) {
            return .reserved
        }
        return .free
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 16) {
                ForEach(positions) { pos in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(pos.type).font(.headline.weight(.bold)).foregroundStyle(.pearl)
                            Spacer()
                            Text("\(pos.count) places").font(.caption).foregroundStyle(.mist)
                        }
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 4), spacing: 12) {
                            ForEach(1..<(pos.count + 1), id: \.self) { i in
                                let label = pos.tableLabel(number: i)
                                TableTile(
                                    label: label,
                                    status: tableStatus(label),
                                    reservation: reservation(for: label),
                                    order: order(for: label),
                                    onTap: { onTableTap(label) }
                                )
                            }
                        }
                    }
                    .padding(16)
                    .background(.raised)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.outline, lineWidth: 1))
                }
            }
            .padding()
        }
    }
}

// Simplified table tile for grid view
struct TableTile: View {
    let label: String
    let status: TableStatus
    let reservation: ReservationM?
    let order: PaymentTableOrder?
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            ZStack {
                RoundedRectangle(cornerRadius: 12)
                    .fill(containerColor)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12)
                            .stroke(borderColor, lineWidth: 1)
                    )

                VStack(spacing: 4) {
                    Text(label.components(separatedBy: " ").last ?? label)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(.pearl)

                    if let res = reservation {
                        Text("\(res.adults)A · \(res.children)ENF")
                            .font(.caption2)
                            .foregroundStyle(.lagoonTeal)
                    } else if order != nil {
                        Text("Commande")
                            .font(.caption2)
                            .foregroundStyle(.amber)
                    }
                }
            }
            .frame(height: 80)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private var accent: Color {
        switch status {
        case .free:     return Color.lagoonTeal
        case .reserved: return Color.warmAmber
        case .occupied: return Color.crimsonAlert
        }
    }

    private var containerColor: Color {
        accent.opacity(status == .free ? 0.04 : 0.15)
    }

    private var borderColor: Color {
        accent.opacity(status == .free ? 0.3 : 0.8)
    }
}
