import SwiftUI

// MARK: – Payment screen
//
// Miroir iOS de FlamingoWeb/src/pages/Payment.tsx :
//  • grille des tables par zone (réservation / commande / payé)
//  • facture éditable (prix entrée, prix par article, remise, remarque)
//  • encaissement d'un client sans réservation
// Tous les montants sont manipulés en millimes (Int64).

private enum PaymentPalette {
    static let background = Color.oceanNight
    static let surface    = Color.raisedSurface
    static let text       = Color.pearlWhite
    static let secondary  = Color.mutedMist
    static let accent     = Color.warmAmber
    static let teal       = Color.lagoonTeal
    static let success    = Color.success
    static let danger     = Color.crimsonAlert
    static let border     = Color.outline
}

/// Pas d'ajustement des prix avec les boutons − / + (0,500 DT).
private let priceStepM: Int64 = 500

struct PaymentView: View {
    @State private var viewModel = PaymentViewModel()
    @EnvironmentObject private var auth: AuthService

    @State private var selectedTable: SelectedTable?
    @State private var showWalkIn = false

    var body: some View {
        NavigationStack {
            ZStack {
                PaymentPalette.background.ignoresSafeArea()

                if viewModel.isLoading {
                    ProgressView()
                        .tint(PaymentPalette.accent)
                        .scaleEffect(1.4)
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            PaymentLegend()

                            if viewModel.visiblePositions.isEmpty {
                                Text("Aucune position configurée dans Menus & Tables.")
                                    .font(.subheadline)
                                    .foregroundStyle(PaymentPalette.secondary)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 40)
                            } else {
                                ForEach(viewModel.visiblePositions) { position in
                                    PaymentZoneSection(position: position, viewModel: viewModel) { label in
                                        selectedTable = SelectedTable(label: label)
                                    }
                                }
                            }
                        }
                        .padding(16)
                    }
                }
            }
            .navigationTitle("Paiement")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showWalkIn = true
                    } label: {
                        Label("Sans réservation", systemImage: "person.badge.plus")
                    }
                    .tint(PaymentPalette.accent)
                    .disabled(viewModel.visiblePositions.isEmpty)
                }
            }
            .sheet(item: $selectedTable) { table in
                InvoiceSheet(
                    tableLabel: table.label,
                    reservation: viewModel.reservationByTable[table.label],
                    order: viewModel.orderByTable[table.label],
                    position: viewModel.position(for: table.label),
                    canVoid: auth.currentRole == .admin || auth.currentRole == .responsable,
                    viewModel: viewModel
                )
            }
            .sheet(isPresented: $showWalkIn) {
                WalkInSheet(positions: viewModel.visiblePositions, viewModel: viewModel)
            }
            .alert("Erreur", isPresented: Binding(
                get: { viewModel.errorMessage != nil },
                set: { if !$0 { viewModel.errorMessage = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(viewModel.errorMessage ?? "")
            }
            .onAppear { viewModel.startListening() }
            .onDisappear { viewModel.stopListening() }
        }
    }
}

struct SelectedTable: Identifiable {
    let label: String
    var id: String { label }
}

// MARK: – Legend

private struct PaymentLegend: View {
    var body: some View {
        HStack(spacing: 12) {
            legendItem(color: PaymentPalette.accent, label: "Réservation")
            legendItem(color: PaymentPalette.teal, label: "Commande")
            legendItem(color: PaymentPalette.success, label: "Les deux")
            legendItem(color: PaymentPalette.secondary, label: "Payé")
        }
        .font(.caption2.weight(.bold))
        .textCase(.uppercase)
    }

    private func legendItem(color: Color, label: String) -> some View {
        HStack(spacing: 4) {
            RoundedRectangle(cornerRadius: 2)
                .stroke(color, lineWidth: 2)
                .frame(width: 10, height: 10)
            Text(label).foregroundStyle(PaymentPalette.secondary)
        }
    }
}

// MARK: – Zone section + tiles

private struct PaymentZoneSection: View {
    let position: PositionM
    let viewModel: PaymentViewModel
    let onSelect: (String) -> Void

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: 5)

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Image(systemName: "square.grid.2x2")
                    .foregroundStyle(PaymentPalette.accent)
                Text(position.type)
                    .font(.headline)
                    .foregroundStyle(PaymentPalette.text)
                Spacer()
                Text("\(Money.formatMillimes2Dec(position.priceM))/A · \(Money.formatMillimes2Dec(position.childPriceM))/ENF")
                    .font(.caption2.monospaced().weight(.bold))
                    .foregroundStyle(PaymentPalette.secondary)
            }

            if position.count > 0 {
                LazyVGrid(columns: columns, spacing: 8) {
                    ForEach(1..<(position.count + 1), id: \.self) { number in
                        let label = position.tableLabel(number: number)
                        let reservation = viewModel.reservationByTable[label]
                        let order = viewModel.orderByTable[label]
                        PaymentTableTile(
                            number: number,
                            state: viewModel.state(for: label),
                            adults: reservation?.adults ?? order?.adults,
                            children: reservation?.children ?? order?.children,
                            action: { onSelect(label) }
                        )
                    }
                }
            } else {
                Text("Aucune table configurée.")
                    .font(.caption)
                    .foregroundStyle(PaymentPalette.secondary)
            }
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 16).fill(PaymentPalette.surface))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(PaymentPalette.border, lineWidth: 1))
    }
}

private struct PaymentTableTile: View {
    let number: Int
    let state: TableTileState
    let adults: Int?
    let children: Int?
    let action: () -> Void

    private var tint: Color {
        switch state {
        case .paid:        return PaymentPalette.secondary
        case .both:        return PaymentPalette.success
        case .reservation: return PaymentPalette.accent
        case .order:       return PaymentPalette.teal
        case .empty:       return PaymentPalette.border
        }
    }

    var body: some View {
        Button(action: action) {
            VStack(spacing: 2) {
                Text("\(number)")
                    .font(.headline.weight(.bold))
                if let adults, let children, state != .empty {
                    Text("\(adults)A·\(children)E")
                        .font(.caption2.weight(.semibold))
                }
                if state == .paid {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.caption2)
                        .foregroundStyle(PaymentPalette.success)
                } else if state != .empty {
                    Image(systemName: "creditcard")
                        .font(.caption2)
                        .opacity(0.6)
                }
            }
            .foregroundStyle(state == .empty || state == .paid ? PaymentPalette.secondary : PaymentPalette.text)
            .frame(maxWidth: .infinity, minHeight: 60)
            .background(RoundedRectangle(cornerRadius: 8).fill(tint.opacity(state == .empty ? 0.05 : 0.15)))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(tint, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Table \(number)")
    }
}

// MARK: – Invoice sheet

private struct InvoiceSheet: View {
    let tableLabel: String
    let reservation: ReservationM?
    let order: PaymentTableOrder?
    let canVoid: Bool
    let viewModel: PaymentViewModel

    @Environment(\.dismiss) private var dismiss

    @State private var adultPriceM: Int64
    @State private var childPriceM: Int64
    @State private var itemPricesM: [Int64]
    @State private var discountPercent: Int
    @State private var remarque: String
    @State private var paid: Bool
    @State private var isWorking = false
    @State private var errorText: String?

    init(tableLabel: String, reservation: ReservationM?, order: PaymentTableOrder?, position: PositionM?,
         canVoid: Bool, viewModel: PaymentViewModel) {
        self.tableLabel = tableLabel
        self.reservation = reservation
        self.order = order
        self.canVoid = canVoid
        self.viewModel = viewModel
        _adultPriceM     = State(initialValue: order?.customAdultPriceM ?? position?.priceM ?? 0)
        _childPriceM     = State(initialValue: order?.customChildPriceM ?? position?.childPriceM ?? 0)
        _itemPricesM     = State(initialValue: (order?.items ?? []).map(\.unitPriceM))
        _discountPercent = State(initialValue: order?.discountPercent ?? 0)
        _remarque        = State(initialValue: order?.remarque ?? "")
        _paid            = State(initialValue: reservation?.isPaid == true || order?.isPaid == true)
    }

    // ── Derived values ──
    private var items: [TableOrderItemM] { order?.items ?? [] }
    private var isWalkIn: Bool { reservation == nil && order?.source == "walkin" }
    private var clientName: String {
        if let reservation { return reservation.fullName }
        if isWalkIn, let name = order?.clientName, !name.isEmpty { return name }
        return "—"
    }
    private var adults: Int { reservation?.adults ?? (isWalkIn ? order?.adults ?? 0 : 0) }
    private var children: Int { reservation?.children ?? (isWalkIn ? order?.children ?? 0 : 0) }

    private func priceM(at index: Int) -> Int64 {
        itemPricesM.indices.contains(index) ? itemPricesM[index] : items[index].unitPriceM
    }

    private var adjustedItems: [TableOrderItemM] {
        items.indices.map { index in
            var item = items[index]
            item.unitPriceM = priceM(at: index)
            return item
        }
    }

    private var reservationTotalM: Int64 {
        Money.calculateEntryTotal(adults: adults, children: children, adultPriceMillimes: adultPriceM, childPriceMillimes: childPriceM)
    }
    private var orderTotalM: Int64 { adjustedItems.reduce(Int64(0)) { $0 + $1.totalM } }
    private var subtotalM: Int64 { Money.addMillimes(reservationTotalM, orderTotalM) }
    private var totals: Money.DiscountResult { Money.applyDiscount(subtotalMillimes: subtotalM, discountPercent: discountPercent) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    clientSection
                    itemsSection
                    discountSection
                    remarqueSection
                    summarySection
                    if let errorText {
                        Text(errorText)
                            .font(.footnote)
                            .foregroundStyle(PaymentPalette.danger)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(16)
            }
            .background(PaymentPalette.background.ignoresSafeArea())
            .navigationTitle("Facture — \(tableLabel)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                        .disabled(isWorking)
                }
            }
            .safeAreaInset(edge: .bottom) { footer }
        }
        .interactiveDismissDisabled(isWorking)
    }

    // ── Sections ──

    private var clientSection: some View {
        PaymentCard(title: "Client") {
            if reservation != nil || isWalkIn {
                KeyValueRow(label: "Nom", value: clientName)
                if let phone = reservation?.phone, !phone.isEmpty {
                    KeyValueRow(label: "Téléphone", value: phone)
                }
                if isWalkIn {
                    Text("Sans réservation")
                        .font(.caption.italic())
                        .foregroundStyle(PaymentPalette.secondary)
                }
                if adults > 0 {
                    PriceStepperRow(title: "\(adults) Adulte\(adults > 1 ? "s" : "")", quantity: adults,
                                    priceM: $adultPriceM, accent: PaymentPalette.accent, enabled: !paid)
                }
                if children > 0 {
                    PriceStepperRow(title: "\(children) Enfant\(children > 1 ? "s" : "")", quantity: children,
                                    priceM: $childPriceM, accent: PaymentPalette.teal, enabled: !paid)
                }
            } else {
                Text("Aucune réservation pour cette table.")
                    .font(.subheadline)
                    .foregroundStyle(PaymentPalette.secondary)
            }
        }
    }

    private var itemsSection: some View {
        PaymentCard(title: "Consommation — Extra / Boissons") {
            if items.isEmpty {
                Text("Aucun article dans cette commande")
                    .font(.subheadline)
                    .foregroundStyle(PaymentPalette.secondary)
            } else {
                ForEach(items.indices, id: \.self) { index in
                    let item = items[index]
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(item.name)
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(PaymentPalette.text)
                                .lineLimit(1)
                            Spacer()
                            Text("×\(item.quantity)")
                                .font(.caption)
                                .foregroundStyle(PaymentPalette.secondary)
                        }
                        PriceStepperRow(title: "Prix unitaire", quantity: item.quantity,
                                        priceM: itemPriceBinding(index), accent: PaymentPalette.text, enabled: !paid)
                        if priceM(at: index) != item.unitPriceM {
                            HStack {
                                Text("Prix initial : \(Money.formatMillimes(item.unitPriceM))")
                                Spacer()
                                if !paid {
                                    Button("Réinitialiser") { setItemPrice(index, item.unitPriceM) }
                                }
                            }
                            .font(.caption2)
                            .foregroundStyle(PaymentPalette.secondary)
                        }
                    }
                    .padding(10)
                    .background(RoundedRectangle(cornerRadius: 10).fill(PaymentPalette.background.opacity(0.6)))
                }
                KeyValueRow(label: "Total consommation", value: Money.formatMillimes(orderTotalM), emphasized: true)
            }
        }
    }

    private var discountSection: some View {
        PaymentCard(title: "Remise") {
            DiscountChipsRow(selection: $discountPercent, enabled: !paid)
            if discountPercent > 0 {
                KeyValueRow(label: "Remise \(discountPercent)% appliquée",
                            value: "− \(Money.formatMillimes(totals.discountAmount))",
                            valueColor: PaymentPalette.danger)
            }
        }
    }

    private var remarqueSection: some View {
        PaymentCard(title: "Remarque") {
            TextField("Note interne (VIP, offert, problème signalé…)", text: $remarque, axis: .vertical)
                .lineLimit(2...5)
                .textFieldStyle(.roundedBorder)
                .disabled(paid)
        }
    }

    private var summarySection: some View {
        PaymentCard(title: "Récapitulatif") {
            if adults > 0 {
                KeyValueRow(label: "\(adults)A × \(Money.formatMillimes(adultPriceM))",
                            value: Money.formatMillimes(Money.multiplyMillimes(adultPriceM, adults)))
            }
            if children > 0 {
                KeyValueRow(label: "\(children)ENF × \(Money.formatMillimes(childPriceM))",
                            value: Money.formatMillimes(Money.multiplyMillimes(childPriceM, children)))
            }
            if orderTotalM > 0 {
                KeyValueRow(label: "Consommation", value: Money.formatMillimes(orderTotalM))
            }
            if discountPercent > 0 {
                KeyValueRow(label: "Sous-total", value: Money.formatMillimes(subtotalM))
                KeyValueRow(label: "Remise \(discountPercent)%", value: "− \(Money.formatMillimes(totals.discountAmount))",
                            valueColor: PaymentPalette.danger)
            }
            Divider().overlay(PaymentPalette.border)
            HStack {
                Text("TOTAL NET")
                    .font(.headline.weight(.heavy))
                    .foregroundStyle(PaymentPalette.text)
                Spacer()
                Text(Money.formatMillimes(totals.finalTotal))
                    .font(.title3.monospacedDigit().weight(.heavy))
                    .foregroundStyle(PaymentPalette.accent)
            }
        }
    }

    private var footer: some View {
        VStack(spacing: 8) {
            if paid && canVoid {
                Button(role: .destructive) {
                    voidPayment()
                } label: {
                    Label("Annuler le paiement", systemImage: "arrow.uturn.backward")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .disabled(isWorking)
            }
            Button {
                pay()
            } label: {
                HStack {
                    if isWorking {
                        ProgressView().tint(PaymentPalette.text)
                    } else {
                        Image(systemName: paid ? "checkmark.circle.fill" : "creditcard")
                    }
                    Text(paid ? "Payé" : "Payer \(Money.formatMillimes(totals.finalTotal))")
                        .fontWeight(.bold)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .tint(paid ? PaymentPalette.success : PaymentPalette.accent)
            .disabled(isWorking || paid)
        }
        .padding(16)
        .background(.ultraThinMaterial)
    }

    // ── Bindings & actions ──

    private func itemPriceBinding(_ index: Int) -> Binding<Int64> {
        Binding(
            get: { priceM(at: index) },
            set: { setItemPrice(index, $0) }
        )
    }

    private func setItemPrice(_ index: Int, _ value: Int64) {
        var prices = itemPricesM
        while prices.count < items.count { prices.append(items[prices.count].unitPriceM) }
        guard prices.indices.contains(index) else { return }
        prices[index] = max(0, value)
        itemPricesM = prices
    }

    @MainActor
    private func pay() {
        guard !paid, !isWorking else { return }
        isWorking = true
        errorText = nil
        let itemsToCharge = adjustedItems
        Task { @MainActor in
            do {
                try await viewModel.payTable(
                    tableLabel: tableLabel,
                    reservation: reservation,
                    order: order,
                    clientName: clientName,
                    adults: adults,
                    children: children,
                    adultPriceM: adultPriceM,
                    childPriceM: childPriceM,
                    items: itemsToCharge,
                    discountPercent: discountPercent,
                    remarque: remarque
                )
                paid = true
            } catch {
                errorText = "Erreur lors de l'enregistrement du paiement : \(error.localizedDescription)"
            }
            isWorking = false
        }
    }

    @MainActor
    private func voidPayment() {
        guard paid, !isWorking else { return }
        isWorking = true
        errorText = nil
        Task { @MainActor in
            do {
                // Données à jour : un paiement de réservation seule a pu créer la commande entre-temps.
                let liveOrder = viewModel.orderByTable[tableLabel] ?? order
                let liveReservation = viewModel.reservationByTable[tableLabel] ?? reservation
                try await viewModel.voidPayment(order: liveOrder, reservation: liveReservation)
                paid = false
            } catch {
                errorText = "Erreur lors de l'annulation du paiement : \(error.localizedDescription)"
            }
            isWorking = false
        }
    }
}

// MARK: – Walk-in sheet

private struct WalkInSheet: View {
    let positions: [PositionM]
    let viewModel: PaymentViewModel

    @Environment(\.dismiss) private var dismiss

    @State private var step = 1
    @State private var clientName = ""
    @State private var positionType: String
    @State private var positionNumber = 1
    @State private var adults = 1
    @State private var children = 0
    @State private var discountPercent = 0
    @State private var remarque = ""
    @State private var cart: [String: Int] = [:]
    @State private var isPaying = false
    @State private var paid = false
    @State private var errorText: String?

    init(positions: [PositionM], viewModel: PaymentViewModel) {
        self.positions = positions
        self.viewModel = viewModel
        _positionType = State(initialValue: positions.first?.type ?? "")
    }

    private var selectedPosition: PositionM? { positions.first { $0.type == positionType } }
    private var tableLabel: String { positionType.isEmpty ? "Walk-in" : "\(positionType) \(positionNumber)" }
    private var adultPriceM: Int64 { selectedPosition?.priceM ?? 0 }
    private var childPriceM: Int64 { selectedPosition?.childPriceM ?? 0 }

    private var cartLines: [TableOrderItemM] {
        viewModel.walkInItems.compactMap { item in
            guard let quantity = cart[item.id], quantity > 0 else { return nil }
            return TableOrderItemM(itemId: item.id, name: item.name, quantity: quantity, unitPriceM: item.priceM)
        }
    }
    private var reservationTotalM: Int64 {
        Money.calculateEntryTotal(adults: adults, children: children, adultPriceMillimes: adultPriceM, childPriceMillimes: childPriceM)
    }
    private var orderTotalM: Int64 { cartLines.reduce(Int64(0)) { $0 + $1.totalM } }
    private var totals: Money.DiscountResult {
        Money.applyDiscount(subtotalMillimes: Money.addMillimes(reservationTotalM, orderTotalM), discountPercent: discountPercent)
    }

    var body: some View {
        NavigationStack {
            Group {
                if step == 1 { stepOne } else { stepTwo }
            }
            .background(PaymentPalette.background.ignoresSafeArea())
            .navigationTitle("Client sans réservation")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(paid ? "Terminer" : "Annuler") { dismiss() }
                        .disabled(isPaying)
                }
                ToolbarItem(placement: .principal) {
                    Text("Étape \(step)/2")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(PaymentPalette.secondary)
                }
            }
        }
        .interactiveDismissDisabled(isPaying)
    }

    // ── Step 1: client ──

    private var stepOne: some View {
        ScrollView {
            VStack(spacing: 16) {
                PaymentCard(title: "Client") {
                    TextField("Nom (optionnel)", text: $clientName)
                        .textFieldStyle(.roundedBorder)
                    Picker("Zone", selection: $positionType) {
                        ForEach(positions) { position in
                            Text(position.type).tag(position.type)
                        }
                    }
                    .onChange(of: positionType) { _, _ in positionNumber = 1 }
                    Picker("N° position", selection: $positionNumber) {
                        ForEach(1..<(max(1, selectedPosition?.count ?? 1) + 1), id: \.self) { number in
                            Text("N° \(number)").tag(number)
                        }
                    }
                    Stepper("Adultes : \(adults)", value: $adults, in: 0...100)
                        .foregroundStyle(PaymentPalette.text)
                    Stepper("Enfants : \(children)", value: $children, in: 0...100)
                        .foregroundStyle(PaymentPalette.text)
                }

                if reservationTotalM > 0 {
                    PaymentCard(title: "Entrée") {
                        if adults > 0 {
                            KeyValueRow(label: "\(adults) Adulte\(adults > 1 ? "s" : "") × \(Money.formatMillimes(adultPriceM))",
                                        value: Money.formatMillimes(Money.multiplyMillimes(adultPriceM, adults)))
                        }
                        if children > 0 {
                            KeyValueRow(label: "\(children) Enfant\(children > 1 ? "s" : "") × \(Money.formatMillimes(childPriceM))",
                                        value: Money.formatMillimes(Money.multiplyMillimes(childPriceM, children)))
                        }
                        KeyValueRow(label: "Total entrée", value: Money.formatMillimes(reservationTotalM), emphasized: true)
                    }
                }

                PaymentCard(title: "Remise") {
                    DiscountChipsRow(selection: $discountPercent, enabled: true)
                }

                PaymentCard(title: "Remarque") {
                    TextField("Note interne (optionnel)…", text: $remarque, axis: .vertical)
                        .lineLimit(2...4)
                        .textFieldStyle(.roundedBorder)
                }
            }
            .padding(16)
        }
        .safeAreaInset(edge: .bottom) {
            Button {
                step = 2
            } label: {
                Text("Consommation →")
                    .fontWeight(.bold)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .tint(PaymentPalette.accent)
            .disabled(positions.isEmpty)
            .padding(16)
            .background(.ultraThinMaterial)
        }
    }

    // ── Step 2: menu + payment ──

    private var stepTwo: some View {
        ScrollView {
            VStack(spacing: 16) {
                PaymentCard(title: "Total") {
                    KeyValueRow(label: "Entrée (\(adults)A + \(children)ENF)", value: Money.formatMillimes(reservationTotalM))
                    KeyValueRow(label: "Consommation (\(cartLines.count) article\(cartLines.count > 1 ? "s" : ""))",
                                value: Money.formatMillimes(orderTotalM))
                    if discountPercent > 0 {
                        KeyValueRow(label: "Remise \(discountPercent)%", value: "− \(Money.formatMillimes(totals.discountAmount))",
                                    valueColor: PaymentPalette.danger)
                    }
                    KeyValueRow(label: "Total net", value: Money.formatMillimes(totals.finalTotal), emphasized: true)
                }

                if viewModel.walkInMenuLoading {
                    ProgressView().tint(PaymentPalette.accent).padding(.vertical, 30)
                } else if viewModel.walkInItems.isEmpty {
                    Text("Aucun article de menu configuré.\nVous pouvez passer directement au paiement.")
                        .multilineTextAlignment(.center)
                        .font(.subheadline)
                        .foregroundStyle(PaymentPalette.secondary)
                        .padding(.vertical, 30)
                } else {
                    ForEach(menuGroups, id: \.title) { group in
                        PaymentCard(title: group.title) {
                            ForEach(group.items) { item in
                                menuRow(item)
                            }
                        }
                    }
                }

                if let errorText {
                    Text(errorText)
                        .font(.footnote)
                        .foregroundStyle(PaymentPalette.danger)
                }
            }
            .padding(16)
        }
        .task { await viewModel.loadMenuForWalkIn() }
        .safeAreaInset(edge: .bottom) {
            HStack(spacing: 12) {
                Button {
                    step = 1
                } label: {
                    Text("← Retour").frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .buttonStyle(.bordered)
                .disabled(paid || isPaying)

                Button {
                    pay()
                } label: {
                    HStack {
                        if isPaying { ProgressView().tint(PaymentPalette.text) }
                        Text(paid ? "Enregistré" : "Payer \(Money.formatMillimes(totals.finalTotal))")
                            .fontWeight(.bold)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                }
                .buttonStyle(.borderedProminent)
                .tint(paid ? PaymentPalette.success : PaymentPalette.accent)
                .disabled(paid || isPaying)
            }
            .padding(16)
            .background(.ultraThinMaterial)
        }
    }

    private struct MenuGroup {
        let title: String
        let items: [WalkInMenuItem]
    }

    /// Articles groupés par catégorie ; ceux sans catégorie connue vont dans « Autres ».
    private var menuGroups: [MenuGroup] {
        let categoryIds = Set(viewModel.walkInCategories.map(\.id))
        var groups = viewModel.walkInCategories.compactMap { category -> MenuGroup? in
            let items = viewModel.walkInItems.filter { $0.categoryId == category.id }
            return items.isEmpty ? nil : MenuGroup(title: category.name, items: items)
        }
        let others = viewModel.walkInItems.filter { !categoryIds.contains($0.categoryId) }
        if !others.isEmpty { groups.append(MenuGroup(title: "Autres", items: others)) }
        return groups
    }

    private func menuRow(_ item: WalkInMenuItem) -> some View {
        let quantity = cart[item.id] ?? 0
        return HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(PaymentPalette.text)
                Text(Money.formatMillimes(item.priceM))
                    .font(.caption.monospacedDigit().weight(.bold))
                    .foregroundStyle(PaymentPalette.accent)
            }
            Spacer()
            Button {
                cart[item.id] = max(0, quantity - 1)
            } label: {
                Image(systemName: "minus.circle.fill").font(.title3)
            }
            .disabled(quantity == 0 || paid)
            Text("\(quantity)")
                .font(.body.monospacedDigit().weight(.bold))
                .foregroundStyle(PaymentPalette.text)
                .frame(minWidth: 28)
            Button {
                cart[item.id] = quantity + 1
            } label: {
                Image(systemName: "plus.circle.fill").font(.title3)
            }
            .disabled(paid)
        }
        .buttonStyle(.borderless)
        .tint(PaymentPalette.accent)
    }

    @MainActor
    private func pay() {
        guard !paid, !isPaying else { return }
        isPaying = true
        errorText = nil
        let lines = cartLines
        Task { @MainActor in
            do {
                try await viewModel.payWalkIn(
                    tableLabel: tableLabel,
                    clientName: clientName,
                    adults: adults,
                    children: children,
                    adultUnitPriceM: adultPriceM,
                    childUnitPriceM: childPriceM,
                    cartItems: lines,
                    discountPercent: discountPercent,
                    remarque: remarque
                )
                paid = true
            } catch {
                errorText = "Erreur lors de l'enregistrement du paiement : \(error.localizedDescription)"
            }
            isPaying = false
        }
    }
}

// MARK: – Shared building blocks

private struct PaymentCard<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.caption.weight(.bold))
                .textCase(.uppercase)
                .foregroundStyle(PaymentPalette.secondary)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 14).fill(PaymentPalette.surface))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(PaymentPalette.border, lineWidth: 1))
    }
}

private struct KeyValueRow: View {
    let label: String
    let value: String
    var valueColor: Color = PaymentPalette.text
    var emphasized: Bool = false

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label)
                .font(emphasized ? .subheadline.weight(.bold) : .subheadline)
                .foregroundStyle(PaymentPalette.secondary)
            Spacer(minLength: 8)
            Text(value)
                .font(.subheadline.monospacedDigit().weight(emphasized ? .bold : .semibold))
                .foregroundStyle(emphasized ? PaymentPalette.accent : valueColor)
        }
    }
}

/// Prix unitaire modifiable par pas de 0,500 DT, avec le total de la ligne.
private struct PriceStepperRow: View {
    let title: String
    let quantity: Int
    @Binding var priceM: Int64
    let accent: Color
    let enabled: Bool

    var body: some View {
        HStack(spacing: 10) {
            Text(title)
                .font(.subheadline)
                .foregroundStyle(PaymentPalette.secondary)
            Spacer()
            Button {
                priceM = max(0, priceM - priceStepM)
            } label: {
                Image(systemName: "minus.circle")
            }
            .disabled(!enabled || priceM <= 0)
            Text(Money.formatMillimes(priceM))
                .font(.subheadline.monospacedDigit())
                .foregroundStyle(PaymentPalette.text)
            Button {
                priceM += priceStepM
            } label: {
                Image(systemName: "plus.circle")
            }
            .disabled(!enabled)
            Text(Money.formatMillimes(Money.multiplyMillimes(priceM, quantity)))
                .font(.subheadline.monospacedDigit().weight(.semibold))
                .foregroundStyle(accent)
                .frame(minWidth: 90, alignment: .trailing)
        }
        .buttonStyle(.borderless)
        .tint(PaymentPalette.accent)
    }
}

/// Puces de remise 5/10/15/20 % ; toucher la remise active l'annule.
private struct DiscountChipsRow: View {
    @Binding var selection: Int
    let enabled: Bool

    var body: some View {
        HStack(spacing: 8) {
            ForEach(Money.allowedDiscountPercents.filter { $0 > 0 }, id: \.self) { percent in
                let selected = selection == percent
                Button {
                    selection = selected ? 0 : percent
                } label: {
                    Text("\(percent)%")
                        .font(.caption.weight(.bold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .foregroundStyle(selected ? PaymentPalette.background : PaymentPalette.text)
                        .background(RoundedRectangle(cornerRadius: 8).fill(selected ? PaymentPalette.accent : Color.clear))
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(selected ? PaymentPalette.accent : PaymentPalette.border, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .disabled(!enabled)
            }
        }
    }
}
