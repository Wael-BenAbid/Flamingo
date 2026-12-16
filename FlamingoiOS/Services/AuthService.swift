import Foundation
import UIKit
import FirebaseAuth
import FirebaseFirestore

// Canonical 5-role system — mirrors USER_ROLES in shared/constants.ts and Firestore rules.
enum OceanRole: String, CaseIterable {
    case admin       = "admin"
    case responsable = "responsable"
    case cuisinier   = "cuisinier"
    case barman      = "barman"
    case serveur     = "serveur"
    case none        = "none"

    var label: String {
        switch self {
        case .admin:       return "Administrateur"
        case .responsable: return "Responsable"
        case .cuisinier:   return "Cuisinier"
        case .barman:      return "Barman"
        case .serveur:     return "Serveur"
        case .none:        return "Aucun accès"
        }
    }

    // Feature access matrix — mirrors STAFF_FEATURE_ACCESS in shared/constants.ts.
        var allowedFeatures: Set<String> {
            switch self {
            case .admin:
                return ["dashboard", "reservations", "arrivals", "workers", "stock",
                        "reports", "settings", "menuTables", "kitchenOrders", "placeOrder", "finance", "payment"]
            case .responsable:
                return ["dashboard", "reservations", "arrivals", "workers", "stock",
                        "settings", "menuTables", "kitchenOrders", "placeOrder", "payment"]
            case .cuisinier:
                return ["arrivals", "stock", "kitchenOrders"]
            case .barman:
                return ["arrivals", "stock", "kitchenOrders"]
            case .serveur:
                return ["arrivals", "placeOrder", "workers", "menuTables", "payment"]
            case .none:
                return []
            }
        }
    }

// Maps any raw Firestore / Custom Claims string to a canonical OceanRole.
// Handles legacy role names (cuisine → cuisinier, chef_serveur → serveur, etc.)
// so the iOS app stays compatible during Firestore data migration.
// Internal (pas private) pour être testée directement par RoleResolutionTests.
func normalizeRole(_ raw: String?) -> OceanRole {
    guard let raw else { return .none }
    let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        .lowercased()
        .replacingOccurrences(of: " ", with: "_")
        .replacingOccurrences(of: "-", with: "_")
        .folding(options: .diacriticInsensitive, locale: nil)

    switch s {
    case "admin", "administrator", "administrateur":
        return .admin
    case "responsable", "manager", "gerant":
        return .responsable
    case "cuisinier", "cuisine", "cook", "kitchen",
         "chef_cuisine", "chef_cuisinier", "chef_de_cuisine":
        return .cuisinier
    case "barman", "bar", "barmaid", "bartender":
        return .barman
    case "serveur", "server", "waiter",
         "chef_serveur",
         "securite", "nettoyage",
         "employee", "employe", "staff":
        return .serveur
    default:
        return .none
    }
}

// Admin email whitelist — read from FlamingoConfig (single source of truth for iOS).
private var adminEmails: Set<String> { Set(FlamingoConfig.adminEmails) }

@MainActor
final class AuthService: ObservableObject {
    static let shared = AuthService()

    @Published var currentUser: User?      = nil
    @Published var currentRole: OceanRole = .none
    @Published var isLoading: Bool        = false
    @Published var errorMessage: String?  = nil

    private let auth = Auth.auth()
    private let db   = Firestore.firestore()
    private var authStateHandle: AuthStateDidChangeListenerHandle?

    // Device tracking (web "Tracking" page) and access turned off by the owner.
    private var accessListeners: [ListenerRegistration] = []
    private var reportTask: Task<Void, Never>?
    private var trackedUid: String?
    private var reportRefused = false
    /// Same value as HEARTBEAT_MINUTES in FlamingoWeb/src/lib/tracking.ts.
    private let heartbeatMinutes = 2

    private init() {
        authStateHandle = auth.addStateDidChangeListener { [weak self] _, user in
            Task { await self?.handleAuthStateChange(user: user) }
        }
    }

    deinit {
        if let handle = authStateHandle { auth.removeStateDidChangeListener(handle) }
    }

    // MARK: – Sign In

    func signIn(email: String, password: String) async {
        isLoading = true
        errorMessage = nil
        do {
            let result = try await auth.signIn(withEmail: email, password: password)
            // forceRefresh = true so newly-assigned Custom Claims are visible immediately.
            await registerSession(user: result.user)
            let role = await resolveRole(for: result.user, forceRefresh: true)
            // The account may have been signed out meanwhile because its access is off.
            currentRole = auth.currentUser == nil ? .none : role
        } catch {
            errorMessage = friendlyError(error)
        }
        isLoading = false
    }

    func signOut() {
        closeDevice()
        try? auth.signOut()
        currentUser = nil
        currentRole = .none
    }

    // MARK: – Role resolution
    // Order: admin email whitelist → Custom Claims → Firestore fallback.
    private func resolveRole(for user: User, forceRefresh: Bool) async -> OceanRole {
        if let email = user.email, FlamingoConfig.isAdminEmail(email) {
            return .admin
        }
        if let claimRole = await getRoleFromClaims(user: user, forceRefresh: forceRefresh) {
            return claimRole
        }
        return await getRoleFromFirestore(uid: user.uid, email: user.email)
    }

    private func getRoleFromClaims(user: User, forceRefresh: Bool) async -> OceanRole? {
        do {
            let result = try await user.getIDTokenResult(forcingRefresh: forceRefresh)
            guard let raw = result.claims["role"] as? String else { return nil }
            let role = normalizeRole(raw)
            return role == .none ? nil : role
        } catch {
            return nil
        }
    }

    private func getRoleFromFirestore(uid: String, email: String?) async -> OceanRole {
        do {
            let byUid = try? await db.collection("workers")
                .whereField("uid", isEqualTo: uid).limit(to: 1).getDocuments()
                .documents.first

            let doc: DocumentSnapshot?
            if byUid != nil {
                doc = byUid
            } else if let email {
                doc = try? await db.collection("workers")
                    .whereField("email", isEqualTo: email).limit(to: 1).getDocuments()
                    .documents.first
            } else {
                doc = nil
            }

            guard let d = doc else { return .none }
            let raw = (d.data()?["role"] as? String)
                   ?? (d.data()?["category"] as? String)
            return normalizeRole(raw)
        } catch {
            return .none
        }
    }

    // MARK: – Helpers

    private func handleAuthStateChange(user: User?) async {
        if let user {
            // Before any screen reads data.
            await registerSession(user: user)
            guard auth.currentUser?.uid == user.uid else { return }
            currentUser = user
            watchAccess(user: user)
            let role = await resolveRole(for: user, forceRefresh: false)
            guard trackedUid == user.uid else { return }
            currentRole = role
            startReporting(user: user)
        } else {
            currentUser = nil
            currentRole = .none
            stopTracking()
        }
    }

    // MARK: – Device tracking
    // Without the matching Firestore rules, every call is refused and the app works as before.

    private var build: Int {
        Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
    }

    /// Records this sign-in and version, which the rules ask for while old versions are refused.
    /// Must come before the first read; never holds the screen more than 3 seconds.
    private func registerSession(user: User) async {
        guard let token = try? await user.getIDTokenResult() else { return }
        let session = "\(user.uid)_\(Int(token.authDate.timeIntervalSince1970))"
        let key = "flamingo_session"
        let known = "\(session):\(build)"
        guard UserDefaults.standard.string(forKey: key) != known else { return }
        let data: [String: Any] = [
            "uid": user.uid, "platform": "ios", "build": build, "at": FieldValue.serverTimestamp(),
        ]
        let reference = db.collection("app_sessions").document(session)
        // Resumed once, by the server's answer or by the timeout, both on the main actor.
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            var waiting: CheckedContinuation<Void, Never>? = continuation
            let finish: @MainActor () -> Void = {
                waiting?.resume()
                waiting = nil
            }
            reference.setData(data) { error in
                if error == nil { UserDefaults.standard.set(known, forKey: key) }
                Task { @MainActor in finish() }
            }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                finish()
            }
        }
    }

    /// Signs out as soon as the owner turns this account off or refuses this version.
    private func watchAccess(user: User) {
        let uid = user.uid
        guard trackedUid != uid else { return }
        stopTracking()
        trackedUid = uid
        // The phone's own copy may be older than a reactivation: only the server decides.
        accessListeners.append(db.collection("blocked_users").document(uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, _ in
                guard let snapshot, snapshot.exists, !snapshot.metadata.isFromCache else { return }
                Task { @MainActor in
                    self?.closeSession(uid: uid, message: "Votre accès a été désactivé. Contactez un administrateur.")
                }
            })
        // Never refused, so the owner can undo a mistake.
        guard user.email?.lowercased() != FlamingoConfig.ownerEmail else { return }
        let build = self.build
        accessListeners.append(db.collection("app_access").document("mobile")
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, _ in
                guard let snapshot, !snapshot.metadata.isFromCache, let data = snapshot.data(),
                      data["enabled"] as? Bool == true, build < (data["ios"] as? Int ?? 0) else { return }
                Task { @MainActor in
                    self?.closeSession(uid: uid, message: "Cette version n'est plus acceptée. Installez la nouvelle version de Flamingo.")
                }
            })
    }

    private func closeSession(uid: String, message: String) {
        guard trackedUid == uid else { return }
        signOut()
        errorMessage = message
    }

    private func startReporting(user: User) {
        guard trackedUid == user.uid, reportTask == nil else { return }
        reportTask = Task { [weak self] in
            var first = true
            while !Task.isCancelled {
                guard let self, !self.reportRefused else { return }
                if UIApplication.shared.applicationState == .active {
                    self.report(user: user, first: first)
                    first = false
                }
                try? await Task.sleep(nanoseconds: UInt64(self.heartbeatMinutes) * 60_000_000_000)
            }
        }
    }

    private func report(user: User, first: Bool) {
        let day = DateFormatter()
        day.locale = Locale(identifier: "en_US_POSIX")
        day.dateFormat = "yyyy-MM-dd"
        var data: [String: Any] = [
            "uid": user.uid,
            "installId": installId,
            "platform": "ios",
            "deviceName": UIDevice.current.model,
            "name": String((user.displayName ?? "").prefix(100)),
            "email": user.email.map { $0 as Any } ?? NSNull(),
            "role": currentRole.rawValue,
            "online": true,
            "lastSeenAt": FieldValue.serverTimestamp(),
            "appVersion": "\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?") (\(build))",
            "minutesByDay": [day.string(from: Date()): FieldValue.increment(Int64(first ? 0 : heartbeatMinutes))],
        ]
        if first { data["connectedAt"] = FieldValue.serverTimestamp() }
        // Not awaited: offline, the write waits for the network.
        deviceRef(user.uid).setData(data, merge: true) { [weak self] error in
            guard error != nil else { return }
            Task { @MainActor in self?.reportRefused = true }
        }
    }

    /// Marks this phone as disconnected. Best effort: otherwise the page shows it offline after 5 minutes.
    private func closeDevice() {
        if let uid = trackedUid, !reportRefused {
            deviceRef(uid).setData(
                ["uid": uid, "online": false, "lastSeenAt": FieldValue.serverTimestamp()], merge: true)
        }
        stopTracking()
    }

    private func stopTracking() {
        accessListeners.forEach { $0.remove() }
        accessListeners = []
        reportTask?.cancel()
        reportTask = nil
        trackedUid = nil
        reportRefused = false
    }

    private func deviceRef(_ uid: String) -> DocumentReference {
        db.collection("devices").document("\(uid)_\(installId)")
    }

    private var installId: String {
        let key = "flamingo_install_id"
        if let known = UserDefaults.standard.string(forKey: key) { return known }
        let created = UUID().uuidString
        UserDefaults.standard.set(created, forKey: key)
        return created
    }

    private func friendlyError(_ error: Error) -> String {
        let code = AuthErrorCode(rawValue: (error as NSError).code)
        switch code {
        case .wrongPassword, .invalidCredential: return "Email ou mot de passe incorrect."
        case .userNotFound:                      return "Aucun compte trouvé avec cet email."
        case .networkError:                      return "Vérifiez votre connexion internet."
        default:                                 return error.localizedDescription
        }
    }
}
