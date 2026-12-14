import SwiftUI
import FirebaseFirestore

// MARK: – Inventory View with Sales & Alerts
//
// Mêmes écritures Firestore que FlamingoWeb/src/pages/Inventory.tsx :
//  • inventory : name, category, stockQuantity, minStock, buyPrice, sellPrice (DT)
//  • sales     : productId, productName, quantity, unitBuyPrice, unitSellPrice,
//                totalCost, totalPrice (DT), date (yyyy-MM-dd), timestamp (ms)

/// Champs éditables d'un produit (formulaires d'ajout / de modification).
struct InventoryDraft {
    var name = ""
    var category = InventoryCategory.boissons
    var stockQuantity = 0
    var minStock = 10
    var buyPrice = 0.0
    var sellPrice = 0.0

    init() {}

    init(item: InventoryItem) {
        name = item.name
        category = item.inventoryCategory
        stockQuantity = item.stockQuantity
        minStock = item.minStock
        buyPrice = item.buyPrice
        sellPrice = item.sellPrice
    }

    var isValid: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty }

    var firestoreData: [String: Any] {
        [
            "name": name.trimmingCharacters(in: .whitespaces),
            "category": category.rawValue,
            "stockQuantity": max(0, stockQuantity),
            "minStock": max(0, minStock),
            "buyPrice": max(0, buyPrice),
            "sellPrice": max(0, sellPrice)
        ]
    }
}

@Observable
@MainActor
final class InventoryViewModel {
    var items: [InventoryItem] = []
    var sales: [SaleRecord] = []
    var isLoading = true
    var errorMessage: String? = nil

    private let db = Firestore.firestore()
    private var listener: ListenerRegistration?

    var lowStockCount: Int { items.filter(\.isLowStock).count }

    var todaySalesTotal: Double {
        sales.reduce(0) { sum, s in
            sum + (s.totalPrice ?? s.totalPriceM.map { Money.millimesToDT($0) } ?? 0)
        }
    }

    func startListening() {
        guard listener == nil else { return }
        isLoading = true
        listener = db.collection("inventory")
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; self.isLoading = false; return }
                self.items = (snap?.documents.compactMap {
                    try? $0.data(as: InventoryItem.self)
                } ?? []).sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
                self.isLoading = false
            }
        loadSales()
    }

    func stopListening() {
        listener?.remove()
        listener = nil
    }

    private func loadSales() {
        db.collection("sales")
            .whereField("date", isEqualTo: Self.isoToday())
            .getDocuments { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; return }
                self.sales = snap?.documents.compactMap { try? $0.data(as: SaleRecord.self) } ?? []
            }
    }

    nonisolated private static func isoToday() -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    // MARK: Products

    func addItem(_ draft: InventoryDraft) async {
        var data = draft.firestoreData
        data["createdAt"] = Timestamp()
        data["updatedAt"] = Timestamp()
        do {
            _ = try await db.collection("inventory").addDocument(data: data)
        } catch {
            errorMessage = "Ajout impossible : \(error.localizedDescription)"
        }
    }

    func updateItem(id: String, draft: InventoryDraft) async {
        var data = draft.firestoreData
        data["updatedAt"] = Timestamp()
        do {
            try await db.collection("inventory").document(id).updateData(data)
        } catch {
            errorMessage = "Modification impossible : \(error.localizedDescription)"
        }
    }

    func adjustStock(item: InventoryItem, delta: Int) async {
        do {
            try await db.collection("inventory").document(item.id).updateData([
                "stockQuantity": max(0, item.stockQuantity + delta),
                "updatedAt": Timestamp()
            ])
        } catch {
            errorMessage = "Ajustement impossible : \(error.localizedDescription)"
        }
    }

    // MARK: Sales

    /// Vente : décrémente le stock et enregistre la vente dans une transaction.
    /// La quantité est plafonnée au stock disponible (comme le web).
    func recordSale(item: InventoryItem, quantity: Int) async {
        guard quantity > 0 else { return }
        let itemRef = db.collection("inventory").document(item.id)
        let saleRef = db.collection("sales").document()
        let today = Self.isoToday()
        let timestamp = Int64(Date().timeIntervalSince1970 * 1000)
        let name = item.name
        let productId = item.id
        let buyPrice = item.buyPrice
        let sellPrice = item.sellPrice

        do {
            _ = try await db.runTransaction { transaction, errorPointer -> Any? in
                let snapshot: DocumentSnapshot
                do {
                    snapshot = try transaction.getDocument(itemRef)
                } catch {
                    errorPointer?.pointee = error as NSError
                    return nil
                }
                let data = snapshot.data() ?? [:]
                guard snapshot.exists,
                      let stock = FirestoreValue.int(data["stockQuantity"] ?? data["quantity"]) else {
                    errorPointer?.pointee = NSError(domain: "Inventory", code: 404,
                                                    userInfo: [NSLocalizedDescriptionKey: "Produit introuvable"])
                    return nil
                }
                let sold = min(quantity, stock)
                guard sold > 0 else {
                    errorPointer?.pointee = NSError(domain: "Inventory", code: 409,
                                                    userInfo: [NSLocalizedDescriptionKey: "Stock épuisé"])
                    return nil
                }
                let now = Timestamp()
                transaction.updateData(["stockQuantity": stock - sold, "updatedAt": now], forDocument: itemRef)
                transaction.setData([
                    "productId": productId,
                    "productName": name,
                    "quantity": sold,
                    "unitBuyPrice": buyPrice,
                    "unitSellPrice": sellPrice,
                    "totalCost": Money.millimesToDT(Money.multiplyMillimes(Money.dtToMillimes(buyPrice), sold)),
                    "totalPrice": Money.millimesToDT(Money.multiplyMillimes(Money.dtToMillimes(sellPrice), sold)),
                    "date": today,
                    "timestamp": timestamp,
                    "createdAt": now,
                    "updatedAt": now
                ], forDocument: saleRef)
                return nil
            }
            loadSales()
        } catch {
            errorMessage = "Vente impossible : \(error.localizedDescription)"
        }
    }
}

// MARK: – View

struct InventoryView: View {
    @State private var viewModel = InventoryViewModel()
    @State private var showAddSheet = false
    @State private var editTarget: InventoryItem?
    @State private var saleTarget: InventoryItem?

    var body: some View {
        NavigationStack {
            ZStack {
                Color.oceanNight.ignoresSafeArea()

                if viewModel.isLoading {
                    ProgressView()
                        .scaleEffect(1.5)
                        .tint(.amber)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ScrollView {
                        VStack(spacing: 16) {
                            HStack(spacing: 12) {
                                StatCard(title: "Articles", value: "\(viewModel.items.count)",
                                         icon: "cube.box.fill", color: .blue)
                                StatCard(title: "Stock critique", value: "\(viewModel.lowStockCount)",
                                         icon: "exclamationmark.triangle.fill",
                                         color: viewModel.lowStockCount > 0 ? .red : .green)
                                StatCard(title: "Ventes aujourd'hui",
                                         value: String(format: "%.2f DT", viewModel.todaySalesTotal),
                                         icon: "chart.bar.fill", color: .green)
                            }
                            .padding(.horizontal)

                            if viewModel.items.isEmpty {
                                ContentUnavailableView(
                                    "Inventaire vide",
                                    systemImage: "cube.box.fill",
                                    description: Text("Ajoutez des produits pour commencer")
                                )
                                .foregroundStyle(.pearl)
                                .padding(.horizontal)
                            } else {
                                LazyVStack(spacing: 10) {
                                    ForEach(viewModel.items) { item in
                                        InventoryItemCard(
                                            item: item,
                                            onAdjust: { delta in
                                                Task { await viewModel.adjustStock(item: item, delta: delta) }
                                            },
                                            onSell: { saleTarget = item },
                                            onEdit: { editTarget = item }
                                        )
                                    }
                                }
                                .padding(.horizontal)
                            }
                        }
                        .padding(.top, 8)
                    }
                }
            }
            .navigationTitle("Stock")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showAddSheet = true } label: {
                        Image(systemName: "plus").foregroundStyle(.amber)
                    }
                    .accessibilityLabel("Ajouter un produit")
                }
            }
            .task { viewModel.startListening() }
            .onDisappear { viewModel.stopListening() }
            .sheet(isPresented: $showAddSheet) {
                ItemFormSheet(title: "Nouveau Produit", confirmLabel: "Ajouter", draft: InventoryDraft()) { draft in
                    Task { await viewModel.addItem(draft) }
                }
            }
            .sheet(item: $editTarget) { item in
                ItemFormSheet(title: "Modifier Produit", confirmLabel: "Enregistrer", draft: InventoryDraft(item: item)) { draft in
                    Task { await viewModel.updateItem(id: item.id, draft: draft) }
                }
            }
            .sheet(item: $saleTarget) { item in
                SaleSheet(item: item) { quantity in
                    Task { await viewModel.recordSale(item: item, quantity: quantity) }
                }
            }
            .alert("Erreur", isPresented: Binding(
                get: { viewModel.errorMessage != nil },
                set: { if !$0 { viewModel.errorMessage = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(viewModel.errorMessage ?? "")
            }
        }
    }
}

// MARK: – Components

struct StatCard: View {
    let title: String
    let value: String
    let icon: String
    let color: Color

    var body: some View {
        VStack(spacing: 4) {
            Image(systemName: icon)
                .font(.title2)
                .foregroundStyle(color)
            Text(value)
                .font(.title2.weight(.bold))
                .foregroundStyle(.pearl)
            Text(title)
                .font(.caption)
                .foregroundStyle(.mist)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 16)
        .background(.raised)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.outline, lineWidth: 1)
        )
    }
}

struct InventoryItemCard: View {
    let item: InventoryItem
    let onAdjust: (Int) -> Void
    let onSell: () -> Void
    let onEdit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.name)
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.pearl)
                    Text("\(item.category) · Stock \(item.stockQuantity)")
                        .foregroundStyle(.secondary)
                    Text("Achat \(item.buyPrice, specifier: "%.2f") DT · Vente \(item.sellPrice, specifier: "%.2f") DT")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                if item.isLowStock {
                    Label("Stock critique", systemImage: "exclamationmark.triangle.fill")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.red)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.red.opacity(0.15))
                        .clipShape(Capsule())
                }
            }

            HStack(spacing: 8) {
                Menu {
                    Button("+1") { onAdjust(1) }
                    Button("+10") { onAdjust(10) }
                    Button("−1") { onAdjust(-1) }
                    Button("−10") { onAdjust(-10) }
                } label: {
                    actionLabel("Ajuster", systemImage: "arrow.up.arrow.down", color: Color.lagoonTeal)
                }

                Button(action: onSell) {
                    actionLabel("Vendre", systemImage: "cart.fill", color: Color.warmAmber)
                }
                .buttonStyle(.plain)
                .disabled(item.stockQuantity <= 0)

                Button(action: onEdit) {
                    actionLabel("Modifier", systemImage: "pencil", color: Color.warmAmber)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(16)
        .background(.raised)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(Color.outline, lineWidth: 1)
        )
    }

    private func actionLabel(_ title: String, systemImage: String, color: Color) -> some View {
        Label(title, systemImage: systemImage)
            .font(.caption.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 10)
            .background(color.opacity(0.15))
            .foregroundStyle(color)
            .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

// MARK: – Add / Edit Item Sheet

struct ItemFormSheet: View {
    let title: String
    let confirmLabel: String
    let onSave: (InventoryDraft) -> Void

    @State private var draft: InventoryDraft
    @Environment(\.dismiss) private var dismiss

    init(title: String, confirmLabel: String, draft: InventoryDraft, onSave: @escaping (InventoryDraft) -> Void) {
        self.title = title
        self.confirmLabel = confirmLabel
        self.onSave = onSave
        _draft = State(initialValue: draft)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Produit") {
                    TextField("Nom du produit", text: $draft.name)
                    Picker("Catégorie", selection: $draft.category) {
                        ForEach(InventoryCategory.allCases) { Text($0.rawValue).tag($0) }
                    }
                }
                Section("Quantités") {
                    Stepper("Quantité : \(draft.stockQuantity)", value: $draft.stockQuantity, in: 0...10_000)
                    Stepper("Stock minimum : \(draft.minStock)", value: $draft.minStock, in: 0...10_000)
                }
                Section("Prix (DT)") {
                    TextField("Prix achat", value: $draft.buyPrice, format: .number)
                        .keyboardType(.decimalPad)
                    TextField("Prix vente", value: $draft.sellPrice, format: .number)
                        .keyboardType(.decimalPad)
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(confirmLabel) {
                        onSave(draft)
                        dismiss()
                    }
                    .disabled(!draft.isValid)
                }
            }
        }
    }
}

// MARK: – Sale Sheet

struct SaleSheet: View {
    let item: InventoryItem
    let onConfirm: (Int) -> Void

    @State private var quantity = 1
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Vente") {
                    HStack {
                        Text(item.name)
                            .font(.headline)
                        Spacer()
                        Text(Money.formatMillimes(Money.dtToMillimes(item.sellPrice)))
                            .font(.headline.monospaced())
                            .foregroundStyle(.amber)
                    }
                    Stepper("Quantité : \(quantity)", value: $quantity, in: 1...max(1, item.stockQuantity))
                    HStack {
                        Text("Total")
                        Spacer()
                        Text(Money.formatMillimes(Money.multiplyMillimes(Money.dtToMillimes(item.sellPrice), quantity)))
                            .font(.headline.monospacedDigit())
                    }
                }
            }
            .navigationTitle("Enregistrer une vente")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Confirmer") {
                        onConfirm(quantity)
                        dismiss()
                    }
                    .disabled(item.stockQuantity <= 0)
                }
            }
        }
    }
}
