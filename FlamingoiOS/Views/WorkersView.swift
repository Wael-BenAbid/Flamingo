import SwiftUI
import FirebaseFirestore

// MARK: – Workers View with Attendance & Finance

@Observable
@MainActor
final class WorkersViewModel {
    var workers: [Worker] = []
    var isLoading = true
    var errorMessage: String? = nil

    private let db = Firestore.firestore()
    private var listener: ListenerRegistration?

    func startListening() {
        guard listener == nil else { return }
        isLoading = true
        listener = db.collection("workers")
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error {
                    self.errorMessage = error.localizedDescription
                    self.isLoading = false
                    return
                }
                self.workers = (snap?.documents.compactMap {
                    try? $0.data(as: Worker.self)
                } ?? []).sorted { $0.fullName < $1.fullName }
                self.isLoading = false
            }
    }

    func stopListening() {
        listener?.remove()
        listener = nil
    }

    /// Runs an action of a button and shows why it failed.
    func perform(_ action: @escaping () async throws -> Void) {
        errorMessage = nil
        Task {
            do { try await action() } catch { errorMessage = error.localizedDescription }
        }
    }

    /// Adds a staff record. No role here: only the owner gives one, on the website.
    func addWorker(fullName: String, category: WorkerCategory, dailyWage: Double, startDate: Date) async throws {
        let now = Timestamp()
        try await db.collection("workers").document().setData([
            "fullName": fullName,
            "category": category.rawValue,
            "dailyWage": dailyWage,
            "startDate": dayFormatter().string(from: startDate),
            "isActive": true,
            "createdAt": now,
            "updatedAt": now
        ])
    }

    // Attendance
    // The monthly document is the one salaries are computed from, on the web and Android too.
    func markPresence(worker: Worker, status: String) async throws {
        let today = isoToday()
        let month = String(today.prefix(7))
        let now = Timestamp()
        let workerRef = db.collection("workers").document(worker.id)
        let batch = db.batch()
        batch.setData([
            "workerId": worker.id,
            "date": today,
            "status": status,
            "time": timeNow(),
            "timestamp": Int64(Date().timeIntervalSince1970 * 1000),
            "createdAt": now,
            "updatedAt": now
        ], forDocument: db.collection("attendance").document("\(worker.id)_\(today)"))
        batch.setData([
            "workerId": worker.id,
            "month": month,
            "days": [String(today.suffix(2)): status],
            "updatedAt": now
        ], forDocument: workerRef.collection("attendance_months").document(month), merge: true)
        batch.updateData([
            "currentPresence": status,
            "lastPresenceDate": today,
            "updatedAt": now
        ], forDocument: workerRef)
        try await batch.commit()
    }

    // Financial
    // Montants enregistrés en DT (Double), comme FlamingoWeb (Workers.tsx) et Android :
    // FinanceView / ReportsView et le web relisent `amount` en DT.

    func addAdvance(worker: Worker, amount: Double, reason: String) async throws {
        try await recordMoneyMovement(collection: "advances", worker: worker, amount: amount,
                                      extra: ["reason": reason], workerTotalField: "totalAdvances")
    }

    func addPenalty(worker: Worker, amount: Double, reason: String) async throws {
        try await recordMoneyMovement(collection: "penalties", worker: worker, amount: amount,
                                      extra: ["reason": reason], workerTotalField: "totalPenalties")
    }

    func addPayment(worker: Worker, amount: Double, method: String) async throws {
        try await recordMoneyMovement(collection: "payments", worker: worker, amount: amount,
                                      extra: ["method": method], workerTotalField: "totalPaid")
    }

    private func recordMoneyMovement(collection: String, worker: Worker, amount: Double,
                                     extra: [String: Any], workerTotalField: String) async throws {
        let amountDT = Money.millimesToDT(Money.dtToMillimes(amount))
        guard amountDT > 0 else { return }
        let db = Firestore.firestore()
        let batch = db.batch()
        var data: [String: Any] = [
            "workerId": worker.id,
            "amount": amountDT,
            "date": isoToday(),
            "timestamp": Int64(Date().timeIntervalSince1970 * 1000),
            "createdAt": Timestamp(),
            "updatedAt": Timestamp()
        ]
        data.merge(extra) { _, new in new }
        batch.setData(data, forDocument: db.collection(collection).document())
        batch.updateData([
            workerTotalField: FieldValue.increment(amountDT),
            "updatedAt": Timestamp()
        ], forDocument: db.collection("workers").document(worker.id))
        try await batch.commit()
    }

    func loadMovements(worker: Worker) async throws -> [MoneyMovement] {
        var movements: [MoneyMovement] = []
        for kind in MoneyMovement.Kind.allCases {
            let snapshot = try await db.collection(kind.rawValue)
                .whereField("workerId", isEqualTo: worker.id).getDocuments()
            movements += snapshot.documents.map { document in
                MoneyMovement(
                    id: document.documentID,
                    kind: kind,
                    amount: FirestoreValue.double(document["amount"]) ?? 0,
                    date: document["date"] as? String ?? "",
                    note: document["reason"] as? String ?? "")
            }
        }
        return movements.sorted { $0.date > $1.date }
    }

    private func dayFormatter() -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }

    private func isoToday() -> String { dayFormatter().string(from: Date()) }

    private func timeNow() -> String {
        let f = dayFormatter()
        f.dateFormat = "HH:mm:ss"
        return f.string(from: Date())
    }

}

/// An advance, a penalty or a payment of a worker.
struct MoneyMovement: Identifiable {
    /// The raw value is the Firestore collection.
    enum Kind: String, CaseIterable {
        case advance = "advances"
        case penalty = "penalties"
        case payment = "payments"

        var label: String {
            switch self {
            case .advance: return "Avance"
            case .penalty: return "Pénalité"
            case .payment: return "Paiement"
            }
        }

        var icon: String {
            switch self {
            case .advance: return "arrow.up.circle.fill"
            case .penalty: return "exclamationmark.circle.fill"
            case .payment: return "checkmark.circle.fill"
            }
        }

        var color: Color {
            switch self {
            case .advance: return .orange
            case .penalty: return .red
            case .payment: return .green
            }
        }
    }

    let id: String
    let kind: Kind
    let amount: Double
    let date: String
    let note: String
}

// MARK: – View

struct WorkersView: View {
    @State private var viewModel = WorkersViewModel()
    @State private var showAddWorker = false
    @State private var selectedWorker: Worker?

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
                        VStack(spacing: 12) {
                            // Header Stats
                            HStack(spacing: 12) {
                                StatCard(title: "Total", value: "\(viewModel.workers.count)", icon: "person.3.fill", color: .blue)
                                StatCard(title: "Présents", value: "\(viewModel.workers.filter { $0.currentPresence?.lowercased() == "present" }.count)", icon: "checkmark.circle.fill", color: .green)
                                StatCard(title: "Absents", value: "\(viewModel.workers.filter { $0.currentPresence?.lowercased() == "absent" }.count)", icon: "xmark.circle.fill", color: .red)
                            }
                            .padding(.horizontal)

                            // Workers List
                            if viewModel.workers.isEmpty {
                                ContentUnavailableView(
                                    "Aucun employé",
                                    systemImage: "person.3.fill",
                                    description: Text("Ajoutez des employés pour commencer")
                                )
                                .foregroundStyle(.pearl)
                                .padding(.horizontal)
                            } else {
                                LazyVStack(spacing: 10) {
                                    ForEach(viewModel.workers) { worker in
                                        WorkerCard(worker: worker, viewModel: viewModel) { selectedWorker = worker }
                                    }
                                }
                                .padding(.horizontal)
                            }
                        }
                        .padding(.top, 8)
                    }
                }
            }
            .navigationTitle("Employés")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showAddWorker = true } label: {
                        Image(systemName: "plus")
                            .foregroundStyle(.amber)
                    }
                }
            }
            .task { viewModel.startListening() }
            .onDisappear { viewModel.stopListening() }
            .sheet(isPresented: $showAddWorker) {
                AddWorkerSheet(viewModel: viewModel, onDismiss: { showAddWorker = false })
            }
            .sheet(item: $selectedWorker) { worker in
                WorkerDetailSheet(worker: worker, viewModel: viewModel, onDismiss: { selectedWorker = nil })
            }
            .alert("Erreur", isPresented: Binding(
                get: { viewModel.errorMessage != nil },
                set: { if !$0 { viewModel.errorMessage = nil } }
            )) {
                Button("OK") { viewModel.errorMessage = nil }
            } message: {
                Text(viewModel.errorMessage ?? "")
            }
        }
    }
}

// MARK: – Components

struct WorkerCard: View {
    let worker: Worker
    let viewModel: WorkersViewModel
    let onFinances: () -> Void

    var presenceColor: Color {
        switch worker.currentPresence?.lowercased() {
        case "present": return .jade
        case "absent": return .red
        case "half": return .amber
        default: return .mist
        }
    }

    var presenceLabel: String {
        switch worker.currentPresence?.lowercased() {
        case "present": return "Présent"
        case "absent": return "Absent"
        case "half": return "Mi-journée"
        default: return "Repos"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(worker.fullName)
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.pearl)
                    Text("\(worker.category) · \(Int(worker.dailyWage)) DT/jour")
                        .font(.caption)
                        .foregroundStyle(.mist)
                }
                Spacer()
                // Presence Badge
                Text(presenceLabel)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.pearl)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(presenceColor.opacity(0.18))
                    .clipShape(Capsule())
                    .overlay(
                        Capsule().stroke(presenceColor, lineWidth: 1)
                    )
            }

            // Actions
            HStack(spacing: 8) {
                Button { viewModel.perform { try await viewModel.markPresence(worker: worker, status: "present") } } label: {
                    Label("Présent", systemImage: "checkmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(.jade.opacity(0.15))
                        .foregroundStyle(.jade)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button { viewModel.perform { try await viewModel.markPresence(worker: worker, status: "absent") } } label: {
                    Label("Absent", systemImage: "xmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(.red.opacity(0.15))
                        .foregroundStyle(.red)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button(action: onFinances) {
                    Label("Finances", systemImage: "creditcard")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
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

// MARK: – Add Worker Sheet

struct AddWorkerSheet: View {
    let viewModel: WorkersViewModel
    let onDismiss: () -> Void

    @State private var fullName = ""
    @State private var category = WorkerCategory.serveur
    @State private var dailyWage = 40.0
    @State private var startDate = Date.now

    var body: some View {
        NavigationStack {
            Form {
                Section("Identité") {
                    TextField("Nom complet", text: $fullName)
                    Picker("Catégorie", selection: $category) {
                        ForEach(WorkerCategory.allCases) { Text($0.rawValue).tag($0) }
                    }
                }
                Section("Conditions") {
                    DatePicker("Date d'entrée", selection: $startDate, displayedComponents: .date)
                    Stepper("Salaire journalier: \(Int(dailyWage)) DT", value: $dailyWage, in: 0...1000, step: 5)
                }
            }
            .navigationTitle("Nouveau Travailleur")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { onDismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Enregistrer") {
                        let name = fullName.trimmingCharacters(in: .whitespacesAndNewlines)
                        viewModel.perform {
                            try await viewModel.addWorker(
                                fullName: name, category: category, dailyWage: dailyWage, startDate: startDate)
                        }
                        onDismiss()
                    }
                    .disabled(fullName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }
}

// MARK: – Worker Detail Sheet

struct WorkerDetailSheet: View {
    let worker: Worker
    let viewModel: WorkersViewModel
    let onDismiss: () -> Void

    @State private var movements: [MoneyMovement] = []
    @State private var adding: MoneyMovement.Kind?
    @State private var amount = ""
    @State private var reason = ""
    @State private var method = "cash"
    @State private var isSaving = false
    @State private var errorMessage: String?

    private var parsedAmount: Double {
        Double(amount.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")) ?? 0
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 8) {
                        Text(worker.fullName)
                            .font(.title2.weight(.bold))
                            .foregroundStyle(.pearl)
                        Text("\(worker.category) · \(Int(worker.dailyWage)) DT/jour")
                            .foregroundStyle(.mist)
                    }
                    .padding(.top)

                    HStack(spacing: 12) {
                        FinanceStatCard(title: "Total avances", value: total(.advance), color: .orange)
                        FinanceStatCard(title: "Total pénalités", value: total(.penalty), color: .red)
                        FinanceStatCard(title: "Total payé", value: total(.payment), color: .green)
                    }

                    VStack(spacing: 12) {
                        ForEach(MoneyMovement.Kind.allCases, id: \.self) { kind in
                            addButton(kind)
                        }
                    }

                    if let kind = adding { entryForm(kind) }

                    if let errorMessage {
                        Text(errorMessage)
                            .font(.caption)
                            .foregroundStyle(.red)
                    }

                    history
                }
                .padding()
            }
            .navigationTitle("Détails employé")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { onDismiss() }
                }
            }
            .task { await reload() }
        }
    }

    private func addButton(_ kind: MoneyMovement.Kind) -> some View {
        Button {
            adding = adding == kind ? nil : kind
            amount = ""
            reason = ""
        } label: {
            Label(kind.label, systemImage: kind.icon)
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
                .background(kind.color.opacity(0.15))
                .foregroundStyle(kind.color)
                .clipShape(RoundedRectangle(cornerRadius: 10))
        }
        .buttonStyle(.plain)
    }

    private func entryForm(_ kind: MoneyMovement.Kind) -> some View {
        VStack(spacing: 12) {
            TextField("Montant (DT)", text: $amount)
                .keyboardType(.decimalPad)
                .textFieldStyle(.roundedBorder)
            if kind == .payment {
                Picker("Mode", selection: $method) {
                    Text("Espèces").tag("cash")
                    Text("Virement").tag("transfer")
                    Text("Chèque").tag("check")
                }
                .pickerStyle(.segmented)
            } else {
                TextField("Motif", text: $reason)
                    .textFieldStyle(.roundedBorder)
            }
            Button("Enregistrer : \(kind.label)") { Task { await save(kind) } }
                .buttonStyle(.borderedProminent)
                .disabled(isSaving || parsedAmount <= 0)
        }
        .padding()
        .background(Color.raised)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var history: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Historique")
                .font(.headline)
                .foregroundStyle(.pearl)
            if movements.isEmpty {
                Text("Aucun historique pour le moment")
                    .foregroundStyle(.mist)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.vertical, 20)
            }
            ForEach(movements) { movement in
                HStack {
                    VStack(alignment: .leading) {
                        Text(movement.kind.label).foregroundStyle(movement.kind.color)
                        Text(movement.note.isEmpty ? movement.date : "\(movement.date) · \(movement.note)")
                            .font(.caption)
                            .foregroundStyle(.mist)
                    }
                    Spacer()
                    Text(String(format: "%.2f DT", movement.amount))
                        .foregroundStyle(.pearl)
                }
                .padding(.vertical, 4)
            }
        }
    }

    private func total(_ kind: MoneyMovement.Kind) -> String {
        let sum = movements.filter { $0.kind == kind }.reduce(0.0) { $0 + $1.amount }
        return String(format: "%.2f DT", sum)
    }

    private func reload() async {
        do {
            movements = try await viewModel.loadMovements(worker: worker)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func save(_ kind: MoneyMovement.Kind) async {
        isSaving = true
        errorMessage = nil
        do {
            switch kind {
            case .advance: try await viewModel.addAdvance(worker: worker, amount: parsedAmount, reason: reason)
            case .penalty: try await viewModel.addPenalty(worker: worker, amount: parsedAmount, reason: reason)
            case .payment: try await viewModel.addPayment(worker: worker, amount: parsedAmount, method: method)
            }
            adding = nil
            await reload()
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }
}

struct FinanceStatCard: View {
    let title: String
    let value: String
    let color: Color

    var body: some View {
        VStack(spacing: 4) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.mist)
            Text(value)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(color)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .padding(.horizontal, 8)
        .background(.raised)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(
            RoundedRectangle(cornerRadius: 10)
                .stroke(Color.outline, lineWidth: 1)
        )
    }
}