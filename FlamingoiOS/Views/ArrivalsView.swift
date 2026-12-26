import SwiftUI
import Observation
import FirebaseFirestore

// MARK: – Arrivals View (Daily Check-in / Check-out)

@Observable
@MainActor
final class ArrivalsViewModel {
    var todayArrivals: [ReservationM] = []
    var isLoading = false
    var errorMessage: String? = nil

    private let db = Firestore.firestore()
    private var listener: ListenerRegistration?

    private var todayString: String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    func startListening() {
        guard listener == nil else { return }
        isLoading = true
        listener = db.collection("reservations")
            .whereField("date", isEqualTo: todayString)
            .addSnapshotListener { [weak self] snap, error in
                guard let self else { return }
                if let error {
                    self.errorMessage = error.localizedDescription
                    self.isLoading = false
                    return
                }
                self.todayArrivals = (snap?.documents ?? [])
                    .map(ReservationM.init(document:))
                    .sorted { $0.time < $1.time }
                self.isLoading = false
            }
    }

    func stopListening() {
        listener?.remove()
        listener = nil
        todayArrivals = []
        isLoading = false
    }

    /// Runs an action of a button and shows why it failed.
    func perform(_ action: @escaping () async throws -> Void) {
        errorMessage = nil
        Task {
            do { try await action() } catch { errorMessage = error.localizedDescription }
        }
    }

    func checkIn(reservation: ReservationM) async throws {
        try await Firestore.firestore().collection("reservations").document(reservation.id).updateData([
            "status": "confirmed",
            "checkIn": Timestamp(),
            "updatedAt": Timestamp()
        ])
    }

    func markAbsent(reservation: ReservationM) async throws {
        try await Firestore.firestore().collection("reservations").document(reservation.id).updateData([
            "status": "absent",
            "updatedAt": Timestamp()
        ])
    }

    func updatePosition(reservation: ReservationM, positionType: String, positionNumber: String) async throws {
        try await Firestore.firestore().collection("reservations").document(reservation.id).updateData([
            "positionType": positionType,
            "positionNumber": positionNumber,
            "updatedAt": Timestamp()
        ])
    }
}

struct ArrivalsView: View {
    @State private var viewModel = ArrivalsViewModel()

    var body: some View {
        NavigationStack {
            ZStack {
                Color.oceanNight.ignoresSafeArea()

                if viewModel.isLoading {
                    ProgressView("Chargement...")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .tint(.amber)
                } else if viewModel.todayArrivals.isEmpty {
                    ContentUnavailableView(
                        "Aucune arrivée aujourd'hui",
                        systemImage: "person.badge.clock",
                        description: Text("Aucune réservation pour aujourd'hui.")
                    )
                    .foregroundStyle(.pearl)
                } else {
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            ForEach(viewModel.todayArrivals) { res in
                                ArrivalRow(reservation: res, viewModel: viewModel)
                            }
                        }
                        .padding(16)
                    }
                }

                if let error = viewModel.errorMessage {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(.red)
                        .padding(.horizontal)
                }
            }
            .navigationTitle("Arrivées du jour")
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
}

// MARK: – Arrival Row

struct ArrivalRow: View {
    let reservation: ReservationM
    @Bindable var viewModel: ArrivalsViewModel

    @State private var showPositionPicker = false
    @State private var selectedPositionNumber = ""

    private var statusColor: Color {
        switch reservation.status.lowercased() {
        case "confirmed", "checked-in": return .jade
        case "pending": return .amber
        case "absent": return .red
        default: return .mist
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(reservation.fullName)
                        .font(.headline)
                        .foregroundStyle(.pearl)
                    Text("\(reservation.adults)A · \(reservation.children)ENF")
                        .font(.caption)
                        .foregroundStyle(.mist)
                    Text("\(reservation.positionType) \(reservation.positionNumber ?? "")")
                        .font(.caption)
                        .foregroundStyle(.lagoonTeal)
                }
                Spacer()
                StatusBadge(status: reservation.status)
            }

            // Action Buttons
            HStack(spacing: 12) {
                if reservation.status.lowercased() == "pending" {
                    Button {
                        viewModel.perform { try await viewModel.checkIn(reservation: reservation) }
                    } label: {
                        Label("Arrivée", systemImage: "checkmark.circle.fill")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(.jade)
                            .foregroundStyle(.pearl)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)

                    Button(role: .destructive) {
                        viewModel.perform { try await viewModel.markAbsent(reservation: reservation) }
                    } label: {
                        Label("Absent", systemImage: "xmark.circle.fill")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(.red.opacity(0.15))
                            .foregroundStyle(.red)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                }

                if reservation.status.lowercased() != "confirmed" && !reservation.positionType.isEmpty {
                    Button {
                        selectedPositionNumber = reservation.positionNumber ?? ""
                        showPositionPicker = true
                    } label: {
                        Label("Modifier place", systemImage: "mappin.and.ellipse")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(.lagoonTeal.opacity(0.15))
                            .foregroundStyle(.lagoonTeal)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                }
            }

            // Notes
            if let notes = reservation.notes, !notes.isEmpty {
                Text(notes)
                    .font(.caption)
                    .foregroundStyle(.mist)
                    .padding(.top, 4)
            }
        }
        .padding(16)
        .background(.raised)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(Color.outline, lineWidth: 1)
        )
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
        .alert("Modifier la place", isPresented: $showPositionPicker) {
            TextField("Numéro", text: $selectedPositionNumber)
            Button("Annuler", role: .cancel) { }
            Button("Enregistrer") {
                let number = selectedPositionNumber.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !number.isEmpty else { return }
                viewModel.perform {
                    try await viewModel.updatePosition(
                        reservation: reservation, positionType: reservation.positionType, positionNumber: number)
                }
            }
        } message: {
            Text("Nouveau numéro pour « \(reservation.positionType) »")
        }
    }
}

// MARK: – Status Badge

struct StatusBadge: View {
    let status: String

    var color: Color {
        switch status.lowercased() {
        case "confirmed", "checked-in": return .jade
        case "pending": return .amber
        case "absent": return .red
        default: return .mist
        }
    }

    var label: String {
        switch status.lowercased() {
        case "confirmed", "checked-in": return "Confirmé"
        case "pending": return "En attente"
        case "absent": return "Absent"
        default: return status.capitalized
        }
    }

    var body: some View {
        Text(label)
            .font(.caption.weight(.bold))
            .foregroundStyle(.pearl)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(color.opacity(0.18))
            .clipShape(Capsule())
            .overlay(
                Capsule()
                    .stroke(color, lineWidth: 1)
            )
    }
}