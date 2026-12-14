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
                if let error { self.errorMessage = error.localizedDescription; return }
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

    // Attendance
    func markPresence(worker: Worker, status: String) async throws {
        let today = isoToday()
        try await Firestore.firestore().collection("attendance").document("\(worker.id)_\(today)").setData([
            "workerId": worker.id,
            "date": today,
            "status": status,
            "time": timeNow(),
            "createdAt": Timestamp()
        ])
        // Update worker presence
        try await Firestore.firestore().collection("workers").document(worker.id).updateData([
            "currentPresence": status,
            "lastPresenceDate": today,
            "updatedAt": Timestamp()
        ])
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

    private func isoToday() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    private func timeNow() -> String {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        return f.string(from: Date())
    }

}

// MARK: – View

struct WorkersView: View {
    @State private var viewModel = WorkersViewModel()
    @State private var showAddWorker = false
    @State private var selectedWorker: Worker?
    @State private var errorAlert: String?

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
                                        WorkerCard(worker: worker, viewModel: viewModel)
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
                AddWorkerSheet(onDismiss: { showAddWorker = false })
            }
            .sheet(item: $selectedWorker) { worker in
                WorkerDetailSheet(
                    worker: worker,
                    onAddAdvance: { amount, reason in
                        Task { try? await viewModel.addAdvance(worker: worker, amount: amount, reason: reason) }
                    },
                    onAddPenalty: { amount, reason in
                        Task { try? await viewModel.addPenalty(worker: worker, amount: amount, reason: reason) }
                    },
                    onAddPayment: { amount, method in
                        Task { try? await viewModel.addPayment(worker: worker, amount: amount, method: method) }
                    },
                    onDismiss: { selectedWorker = nil }
                )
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
                Button { } label: {
                    Label("Présent", systemImage: "checkmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(.jade.opacity(0.15))
                        .foregroundStyle(.jade)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button { } label: {
                    Label("Absent", systemImage: "xmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(.red.opacity(0.15))
                        .foregroundStyle(.red)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)

                Button {
                    // TODO: show finance sheet
                } label: {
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
                        // TODO: save worker
                        onDismiss()
                    }
                    .disabled(fullName.isEmpty)
                }
            }
        }
    }
}

// MARK: – Worker Detail Sheet

struct WorkerDetailSheet: View {
    let worker: Worker
    let onAddAdvance: (Double, String) -> Void
    let onAddPenalty: (Double, String) -> Void
    let onAddPayment: (Double, String) -> Void
    let onDismiss: () -> Void

    @State private var advanceAmount = ""
    @State private var advanceReason = ""
    @State private var penaltyAmount = ""
    @State private var penaltyReason = ""
    @State private var paymentAmount = ""
    @State private var paymentMethod = "cash"
    @State private var showAdvance = false
    @State private var showPenalty = false
    @State private var showPayment = false
    @State private var errorAlert: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    // Header
                    VStack(spacing: 8) {
                        Text(worker.fullName)
                            .font(.title2.weight(.bold))
                            .foregroundStyle(.pearl)
                        Text("\(worker.category) · \(Int(worker.dailyWage)) DT/jour")
                            .foregroundStyle(.mist)
                    }
                    .padding(.top)

                    // Finance Summary
                    HStack(spacing: 12) {
                        FinanceStatCard(title: "Total avances", value: "0.00 DT", color: .orange)
                        FinanceStatCard(title: "Total pénalités", value: "0.00 DT", color: .red)
                        FinanceStatCard(title: "Total payé", value: "0.00 DT", color: .green)
                    }

                    // Actions
                    VStack(spacing: 12) {
                        Button { } label: {
                            Label("Avance", systemImage: "arrow.up.circle.fill")
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(.orange.opacity(0.15))
                                .foregroundStyle(.orange)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)

                        Button { } label: {
                            Label("Pénalité", systemImage: "exclamationmark.circle.fill")
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(.red.opacity(0.15))
                                .foregroundStyle(.red)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)

                        Button { } label: {
                            Label("Paiement", systemImage: "checkmark.circle.fill")
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(.green.opacity(0.15))
                                .foregroundStyle(.green)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)
                    }

                    // TODO: History list
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Historique")
                            .font(.headline)
                            .foregroundStyle(.pearl)
                        Text("Aucun historique pour le moment")
                            .foregroundStyle(.mist)
                            .frame(maxWidth: .infinity, alignment: .center)
                            .padding(.vertical, 20)
                    }
                }
                .padding()
            }
            .navigationTitle("Détails employé")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { onDismiss() }
                }
            }
            .alert("Erreur", isPresented: .constant(false)) {
                Button("OK") { }
            } message: {
                Text("")
            }
        }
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