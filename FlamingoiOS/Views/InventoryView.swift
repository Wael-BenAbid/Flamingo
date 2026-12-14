import SwiftUI
import FirebaseFirestore

// MARK: – Inventory View with Sales & Alerts

@Observable
@MainActor
final class InventoryViewModel {
    var items: [InventoryItem] = []
    var sales: [SaleRecord] = []
    var isLoading = true
    var errorMessage: String? = nil
    var showSaleSheet = false
    var showEditSheet = false
    var saleTarget: InventoryItem?
    var saleQuantity = 1

    private let db = Firestore.firestore()
    private var listener: ListenerRegistration?

    func startListening() {
        guard listener == nil else { return }
        isLoading = true
        listener = db.collection("inventory")
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; return }
                self.items = (snap?.documents.compactMap {
                    try? $0.data(as: InventoryItem.self)
                } ?? []).sorted { $0.name < $1.name }
                self.isLoading = false
            }
        // Load sales
        loadSales()
    }

    func stopListening() {
        listener?.remove()
        listener = nil
    }

    private func loadSales() {
        let today = isoToday()
        db.collection("sales")
            .whereField("date", isEqualTo: today)
            .getDocuments { [weak self] snap, error in
                guard let self else { return }
                if let error { self.errorMessage = error.localizedDescription; return }
                self.sales = (snap?.documents.compactMap {
                    try? $0.data(as: SaleRecord.self)
                } ?? [])
            }
    }

    private func isoToday() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    // Sales
    func recordSale(item: InventoryItem, quantity: Int) async throws {
        try await Firestore.firestore().runTransaction { transaction, errorPointer in
            // Decrement stock
            let itemRef = Firestore.firestore().collection("inventory").document(item.id)
            let itemDoc: DocumentSnapshot
            do {
                itemDoc = try transaction.getDocument(itemRef)
            } catch {
                errorPointer?.pointee = error as NSError
                return
            }
            guard let data = itemDoc.data(),
                  let stock = data["stockQuantity"] as? Int ?? data["quantity"] as? Int else {
                errorPointer?.pointee = NSError(domain: "Inventory", code: 404, userInfo: [NSLocalizedDescriptionKey: "Produit introuvable"])
                return
            }
            let newStock = max(0, stock - quantity)
            transaction.updateData(["stockQuantity": newStock, "quantity": newStock], forDocument: itemRef)

            // Record sale
            let saleRef = Firestore.firestore().collection("sales").document()
            let buyPrice = item.buyPrice
            let sellPrice = item.sellPrice
            let totalCost = buyPrice * Double(quantity)
            let totalPrice = sellPrice * Double(quantity)
            let now = Timestamp()

            transaction.setData([
                "productId": item.id,
                "productName": item.name,
                "quantity": quantity,
                "unitBuyPrice": buyPrice,
                "unitSellPrice": sellPrice,
                "totalCost": totalCost,
                "totalPrice": totalPrice,
                "date": isoToday(),
                "timestamp": Int64(Date().timeIntervalSince1970 * 1000),
                "createdAt": now,
                "updatedAt": now
            ], forDocument: saleRef)
        }

        loadSales()
    }
}

// MARK: – View

struct InventoryView: View {
    @State private var viewModel = InventoryViewModel()
    @State private var showAddSheet = false
    @State private var showSaleSheet = false
    @State private var showEditSheet = false
    @State private var selectedItem: InventoryItem?

    @State private var newName = ""
    @State private var newCategory = InventoryCategory.boissons
    @State private var newStock = 0
    @State private var newMinStock = 10
    @State private var newBuyPrice = 0.0
    @State private var newSellPrice = 0.0

    @State private var saleQuantity = 1
    @State private var editName = ""
    @State private var editCategory = InventoryCategory.boissons
    @State private var editStock = 0
    @State private var editMinStock = 0
    @State private var editBuyPrice = 0.0
    @State private var editSellPrice = 0.0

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
                            // Header Stats
                            HStack(spacing: 12) {
                                StatCard(title: "Articles", value: "\(viewModel.items.count)", icon: "cube.box.fill", color: .blue)
                                StatCard(title: "Stock critique", value: "\(viewModel.lowStockCount)", icon: "exclamationmark.triangle.fill", color: viewModel.lowStockCount > 0 ? .red : .green)
                                StatCard(title: "Ventes aujourd'hui", value: String(format: "%.2f DT", viewModel.todaySalesTotal), icon: "chart.bar.fill", color: .green)
                            }
                            .padding(.horizontal)

                            // Items List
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
                                        InventoryItemCard(item: item, onEdit: { item in
                                            prepareEdit(item)
                                            showEditSheet = true
                                        }, onSell: { item in
                                            prepareSale(item)
                                            showSaleSheet = true
                                        })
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
                    Button { prepareAdd(); showAddSheet = true } label: {
                        Image(systemName: "plus")
                            .foregroundStyle(.amber)
                    }
                }
            }
            .task { viewModel.startListening() }
            .onDisappear { viewModel.stopListening() }
            .sheet(isPresented: $showAddSheet) { AddItemSheet(onDismiss: { showAddSheet = false }) }
            .sheet(isPresented: $showSaleSheet) {
                SaleSheet(
                    item: $viewModel.saleTarget,
                    quantity: $saleQuantity,
                    onDismiss: { showSaleSheet = false },
                    onConfirm: { qty in
                        Task {
                            if let item = viewModel.saleTarget {
                                try? await viewModel.recordSale(item: item, quantity: qty)
                            }
                            showSaleSheet = false
                        }
                    }
                )
            }
            .sheet(isPresented: $showEditSheet) { EditItemSheet(item: $selectedItem, onDismiss: { showEditSheet = false }, onSave: { item in
                // TODO: update item
            })}
            .alert("Erreur", isPresented: .constant(false)) {
                Button("OK") { }
            } message: {
                Text("")
            }
        }
    }

    // MARK: – Helpers
    private func prepareAdd() {
        newName = ""
        newCategory = .boissons
        newStock = 0
        newMinStock = 10
        newBuyPrice = 0
        newSellPrice = 0
    }

    private func prepareEdit(_ item: InventoryItem) {
        selectedItem = item
        editName = item.name
        editCategory = item.inventoryCategory
        editStock = item.stockQuantity
        editMinStock = item.minStock
        editBuyPrice = item.buyPrice
        editSellPrice = item.sellPrice
    }

    private func prepareSale(_ item: InventoryItem) {
        viewModel.saleTarget = item
        saleQuantity = 1
    }

    private var todaySalesTotal: Double {
        viewModel.sales.reduce(0) { sum, s in
            sum + (s.totalPrice ?? s.totalPriceM.map { Money.millimesToDT($0) } ?? 0)
        }
    }

    private var lowStockCount: Int {
        viewModel.items.filter { $0.isLowStock }.count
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
    let onEdit: (InventoryItem) -> Void
    let onSell: (InventoryItem) -> Void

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
                        .background(.red.opacity(0.15))
                        .clipShape(Capsule())
                }
            }

            // Actions
            HStack(spacing: 8) {
                Button {
                    // Stock adjustment
                } label: {
                    Label("Ajuster", systemImage: "arrow.up.arrow.down")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(.lagoonTeal.opacity(0.15))
                        .foregroundStyle(.lagoonTeal)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button {
                    // Sell
                } label: {
                    Label("Vendre", systemImage: "cart.fill")
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(.amber.opacity(0.15))
                        .foregroundStyle(.amber)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button {
                    // Edit
                } label: {
                    Label("Modifier", systemImage: "pencil")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(.amber.opacity(0.15))
                        .foregroundStyle(.amber)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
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
}

// MARK: – Add Item Sheet

struct AddItemSheet: View {
    let onDismiss: () -> Void

    @State private var name = ""
    @State private var category = InventoryCategory.boissons
    @State private var stock = 0
    @State private var minStock = 10
    @State private var buyPrice = 0.0
    @State private var sellPrice = 0.0

    var body: some View {
        NavigationStack {
            Form {
                Section("Produit") {
                    TextField("Nom du produit", text: $name)
                    Picker("Catégorie", selection: $category) {
                        ForEach(InventoryCategory.allCases) { Text($0.rawValue).tag($0) }
                    }
                }
                Section("Quantités") {
                    Stepper("Quantité: \(stock)", value: $stock, in: 0...1000)
                    Stepper("Stock minimum: \(minStock)", value: $minStock, in: 0...1000)
                }
                Section("Prix") {
                    TextField("Prix achat (DT)", value: $buyPrice, format: .number)
                        .keyboardType(.decimalPad)
                    TextField("Prix vente (DT)", value: $sellPrice, format: .number)
                        .keyboardType(.decimalPad)
                }
            }
            .navigationTitle("Nouveau Produit")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { onDismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Ajouter") {
                        // TODO: save
                        onDismiss()
                    }
                    .disabled(name.isEmpty)
                }
            }
        }
    }
}

// MARK: – Edit Item Sheet

struct EditItemSheet: View {
    let item: InventoryItem?
    let onDismiss: () -> Void
    let onSave: (InventoryItem) -> Void

    @State private var name = ""
    @State private var category = InventoryCategory.boissons
    @State private var stock = 0
    @State private var minStock = 10
    @State private var buyPrice = 0.0
    @State private var sellPrice = 0.0

    var body: some View {
        NavigationStack {
            Form {
                Section("Produit") {
                    TextField("Nom du produit", text: $name)
                    Picker("Catégorie", selection: $category) {
                        ForEach(InventoryCategory.allCases) { Text($0.rawValue).tag($0) }
                    }
                }
                Section("Quantités") {
                    Stepper("Quantité: \(stock)", value: $stock, in: 0...1000)
                    Stepper("Stock minimum: \(minStock)", value: $minStock, in: 0...1000)
                }
                Section("Prix") {
                    TextField("Prix achat (DT)", value: $buyPrice, format: .number)
                        .keyboardType(.decimalPad)
                    TextField("Prix vente (DT)", value: $sellPrice, format: .number)
                        .keyboardType(.decimalPad)
                }
            }
            .navigationTitle("Modifier Produit")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { onDismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Enregistrer") {
                        // TODO: save
                        onDismiss()
                    }
                    .disabled(name.isEmpty)
                }
            }
        }
    }
}

// MARK: – Sale Sheet

struct SaleSheet: View {
    @Binding var item: InventoryItem?
    @Binding var quantity: Int
    let onDismiss: () -> Void
    let onConfirm: (Int) -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section("Vente") {
                    if let item {
                        HStack {
                            Text(item.name)
                                .font(.headline)
                            Spacer()
                            Text(Money.formatMillimes(Money.dtToMillimes(item.sellPrice)))
                                .font(.headline.monospaced())
                                .foregroundStyle(.amber)
                        }
                        Stepper("Quantité: \(quantity)", value: $quantity, in: 1...max(1, item.stockQuantity))
                    }
                }
            }
            .navigationTitle("Enregistrer une vente")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { onDismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Confirmer") { onConfirm(quantity) }
                        .disabled(item == nil || quantity <= 0)
                }
            }
        }
    }
}