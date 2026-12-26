import SwiftUI
import FirebaseFirestore

// MARK: – Dashboard View with Real-time KPIs

@Observable
@MainActor
final class DashboardViewModel {
    var totalRevenue: Double = 0
    var totalReservations: Int = 0
    var confirmedReservations: Int = 0
    var pendingReservations: Int = 0
    var totalClients: Int = 0
    var activeWorkers: Int = 0
    var staffPresent: Int = 0
    var lowStockItems: Int = 0
    var tablesServed: Int = 0
    private var paidOrders: [DailyRevenue.Amount] = []
    private var entrySales: [DailyRevenue.Amount] = []
    private var voidedTables: [String] = []

    /// Encaissé du jour : même règle que le web et Android.
    var ordersRevenue: Double {
        Money.millimesToDT(DailyRevenue.summary(paidOrders: paidOrders, entrySales: entrySales,
                                                  voidedTables: voidedTables).totalM)
    }

    /// `nil` tant que les avances, salaires ou charges ne sont pas lus (ou interdits à ce rôle).
    var netProfit: Double? {
        guard let advances = totalWorkerAdvances, let payments = totalWorkerPayments,
              let charges = totalDailyCharges else { return nil }
        return ordersRevenue - totalProductCost - advances - payments - charges
    }
    var todayReservations: Int = 0
    var cancelledToday: Int = 0
    var totalProductUnitsSold: Int = 0
    var totalProductSales: Double = 0
    var totalProductCost: Double = 0
    var totalWorkerAdvances: Double?
    var totalWorkerPayments: Double?
    var totalDailyCharges: Double?
    var dailyCharges: [DailyCharge] = []
    var isLoading = true
    var lastError: String? = nil

    private let db = Firestore.firestore()
    nonisolated(unsafe) private var listeners: [ListenerRegistration] = []

    private var todayString: String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    func startListening() {
        guard listeners.isEmpty else { return }
        isLoading = true
        listenToReservations()
        listenToWorkers()
        listenToInventory()
        listenToTableOrders()
        listenToSales()
        listenToDailyCharges()
        listenToDayTotal(of: "advances") { $0.totalWorkerAdvances = $1 }
        listenToDayTotal(of: "payments") { $0.totalWorkerPayments = $1 }
    }

    func stopListening() {
        listeners.forEach { $0.remove() }
        listeners.removeAll()
    }

    private func listenToReservations() {
        let h = db.collection("reservations")
            .order(by: "date", descending: true)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                self.isLoading = false
                if let error { self.lastError = error.localizedDescription; return }
                let reservations = (snap?.documents ?? []).map(ReservationM.init(document:))
                self.totalReservations = reservations.count
                let today = self.todayString
                let todayRes = reservations.filter { $0.date == today }
                self.todayReservations = todayRes.count
                self.confirmedReservations = todayRes.filter { $0.status.lowercased() == "confirmed" || $0.status.lowercased() == "checked-in" }.count
                self.pendingReservations = todayRes.filter { $0.status.lowercased() == "pending" }.count
                self.totalClients = todayRes.filter { $0.status.lowercased() == "confirmed" || $0.status.lowercased() == "checked-in" }
                    .reduce(0) { $0 + ($1.adults + $1.children) }
            }
        listeners.append(h)
    }

    private func listenToWorkers() {
        let h = db.collection("workers")
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.lastError = error.localizedDescription; return }
                let workers = (snap?.documents.compactMap {
                    try? $0.data(as: Worker.self)
                } ?? [])
                self.activeWorkers = workers.filter { $0.isActive == true }.count
                self.staffPresent = workers.filter { $0.currentPresence?.lowercased() == "present" }.count
            }
        listeners.append(h)
    }

    private func listenToInventory() {
        let h = db.collection("inventory")
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.lastError = error.localizedDescription; return }
                let items = (snap?.documents.compactMap {
                    try? $0.data(as: InventoryItem.self)
                } ?? [])
                self.lowStockItems = items.filter { $0.isLowStock }.count
            }
        listeners.append(h)
    }

    private func listenToTableOrders() {
        let todayStart = Timestamp(date: Calendar.current.startOfDay(for: Date()))
        let h = db.collection("table_orders")
            .whereField("created_at", isGreaterThanOrEqualTo: todayStart)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.lastError = error.localizedDescription; return }
                let orders = (snap?.documents ?? []).map(PaymentTableOrder.init(document:))
                self.tablesServed = orders.filter { $0.isPaid }.count
                self.voidedTables = orders.filter { $0.voidedAt != nil }.map(\.tableNumber)
                self.paidOrders = orders.filter { $0.isPaid }
                    .map { .init(table: $0.tableNumber, millimes: $0.grandTotalM ?? $0.totalPriceM) }
            }
        listeners.append(h)
    }

    private func listenToSales() {
        let today = todayString
        let h = db.collection("sales")
            .whereField("date", isEqualTo: today)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.lastError = error.localizedDescription; return }
                let sales = (snap?.documents.compactMap {
                    try? $0.data(as: SaleRecord.self)
                } ?? [])
                self.entrySales = sales.filter { $0.source == DailyRevenue.entrySource }
                    .map { .init(table: $0.tableLabel ?? "",
                                 millimes: $0.totalPriceM ?? Money.dtToMillimes($0.totalPrice ?? 0)) }
                self.totalProductSales = sales.reduce(0) { sum, s in
                    sum + (s.totalPriceM.map { Money.millimesToDT($0) } ?? s.totalPrice ?? 0)
                }
                self.totalProductCost = sales.reduce(0) { sum, s in
                    sum + (s.totalCostM.map { Money.millimesToDT($0) } ?? s.totalCost ?? 0)
                }
                self.totalProductUnitsSold = sales.reduce(0) { sum, s in sum + (s.quantityM ?? s.quantity) }
            }
        listeners.append(h)
    }

    private func listenToDailyCharges() {
        let today = todayString
        let h = db.collection("daily_charges")
            .whereField("date", isEqualTo: today)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error { self.lastError = error.localizedDescription; return }
                let charges = (snap?.documents.compactMap {
                    try? $0.data(as: DailyCharge.self)
                } ?? [])
                self.dailyCharges = charges
                self.totalDailyCharges = charges.reduce(0) { sum, c in sum + c.montant }
            }
        listeners.append(h)
    }

    /// Total du jour d'une collection réservée à l'admin ; un refus laisse le total à `nil`.
    private func listenToDayTotal(of collection: String,
                                  store: @escaping @MainActor (DashboardViewModel, Double?) -> Void) {
        let h = db.collection(collection)
            .whereField("date", isEqualTo: todayString)
            .addSnapshotListener { [weak self] snap, _ in
                guard let self else { return }
                store(self, snap.map { $0.documents.reduce(0.0) { sum, doc in
                    sum + (FirestoreValue.double(doc.get("amount")) ?? 0)
                } })
            }
        listeners.append(h)
    }

    deinit {
        listeners.forEach { $0.remove() }
    }

}

// MARK: – View

struct DashboardView: View {
    @State private var viewModel = DashboardViewModel()
    @EnvironmentObject private var auth: AuthService

    var body: some View {
        NavigationStack {
            ZStack {
                Color.oceanNight.ignoresSafeArea()

                if viewModel.isLoading {
                    ProgressView("Chargement du tableau de bord...")
                        .scaleEffect(1.5)
                        .tint(.amber)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ScrollView {
                        VStack(spacing: 16) {
                            // Header
                            HStack {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("Tableau de Bord")
                                        .font(.title.weight(.bold))
                                        .foregroundStyle(.pearl)
                                    Text(formattedDate())
                                        .font(.caption)
                                        .foregroundStyle(.mist)
                                }
                                Spacer()
                                if let error = viewModel.lastError {
                                    Text(error)
                                        .font(.caption)
                                        .foregroundStyle(.red)
                                }
                            }

                            // KPI Grid
                            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                                KPICard(
                                    title: "Chiffre d'affaires",
                                    // Encaissé du jour = tables payées (grandTotal), comme le bilan web.
                                    value: String(format: "%.2f DT", viewModel.ordersRevenue),
                                    subtitle: "Bénéfice net: \(viewModel.netProfit.map { String(format: "%.2f DT", $0) } ?? "—")",
                                    icon: "chart.line.uptrend.xyaxis",
                                    color: .green,
                                    trend: .up
                                )
                                KPICard(
                                    title: "Réservations aujourd'hui",
                                    value: "\(viewModel.todayReservations)",
                                    subtitle: "Confirmées: \(viewModel.confirmedReservations) · En attente: \(viewModel.pendingReservations)",
                                    icon: "calendar",
                                    color: .blue
                                )
                                KPICard(
                                    title: "Clients attendus",
                                    value: "\(viewModel.totalClients)",
                                    subtitle: "Arrivées: \(viewModel.confirmedReservations) · En attente: \(viewModel.pendingReservations)",
                                    icon: "person.2.fill",
                                    color: .blue
                                )
                                KPICard(
                                    title: "Équipe",
                                    value: "\(viewModel.staffPresent)/\(viewModel.activeWorkers)",
                                    subtitle: "Présents / Actifs",
                                    icon: "person.3.fill",
                                    color: .orange
                                )
                                KPICard(
                                    title: "Tables servies",
                                    value: "\(viewModel.tablesServed)",
                                    subtitle: "CA: \(String(format: "%.2f DT", viewModel.ordersRevenue))",
                                    icon: "table.furniture.fill",
                                    color: .lagoonTeal
                                )
                                KPICard(
                                    title: "Stock critique",
                                    value: "\(viewModel.lowStockItems)",
                                    subtitle: viewModel.lowStockItems > 0 ? "Réapprovisionnement requis" : "Stock OK",
                                    icon: "exclamationmark.triangle.fill",
                                    color: viewModel.lowStockItems > 0 ? .red : .green
                                )
                            }
                            .padding(.horizontal)

                            // Daily Charges
                            if !viewModel.dailyCharges.isEmpty {
                                SectionCard(title: "Charges du jour", icon: "creditcard.fill", color: .red) {
                                    VStack(spacing: 8) {
                                        ForEach(viewModel.dailyCharges) { charge in
                                            HStack {
                                                Text(charge.objet)
                                                    .foregroundStyle(.pearl)
                                                Spacer()
                                                Text(String(format: "%.2f DT", charge.montant))
                                                    .font(.caption.monospaced().bold())
                                                    .foregroundStyle(.red)
                                            }
                                        }
                                        Divider()
                                        HStack {
                                            Text("Total charges")
                                                .font(.caption.weight(.bold))
                                                .foregroundStyle(.mist)
                                            Spacer()
                                            Text(String(format: "%.2f DT", viewModel.totalDailyCharges ?? 0))
                                                .font(.caption.monospaced().bold())
                                                .foregroundStyle(.red)
                                        }
                                    }
                                    .padding()
                                    .background(.raised)
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                }
                            }
                        }
                        .padding(16)
                    }
                }
            }
            .navigationTitle("Dashboard")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { Task { await viewModel.startListening() } } label: {
                        Image(systemName: "arrow.clockwise")
                            .foregroundStyle(.amber)
                    }
                }
            }
            .task { await viewModel.startListening() }
            .onDisappear { viewModel.stopListening() }
        }
    }

    private func formattedDate() -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "fr_FR")
        f.dateFormat = "EEEE d MMMM yyyy"
        return f.string(from: Date()).capitalized
    }
}

// MARK: – KPI Card

struct KPICard: View {
    let title: String
    let value: String
    let subtitle: String
    let icon: String
    let color: Color
    var trend: Trend = .neutral

    enum Trend { case up, down, neutral }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: icon)
                    .font(.title3)
                    .foregroundStyle(color)
                Spacer()
                if case .up = trend {
                    Image(systemName: "arrow.up.right")
                        .font(.caption)
                        .foregroundStyle(.green)
                } else if case .down = trend {
                    Image(systemName: "arrow.down.right")
                        .font(.caption)
                        .foregroundStyle(.red)
                }
            }
            Text(value)
                .font(.title2.weight(.bold))
                .foregroundStyle(.pearl)
            Text(title)
                .font(.caption)
                .foregroundStyle(.mist)
            Text(subtitle)
                .font(.caption2)
                .foregroundStyle(.mist)
        }
        .padding(16)
        .background(.raised)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.outline, lineWidth: 1)
        )
    }
}

struct SectionCard<Content: View>: View {
    let title: String
    let icon: String
    let color: Color
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(title, systemImage: icon)
                .font(.headline)
                .foregroundStyle(color)
            content()
        }
        .padding()
        .background(.regularMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}