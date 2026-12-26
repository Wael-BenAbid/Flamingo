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

// Maps any raw Firestore string to a canonical OceanRole.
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

/// What the owner decided for an account. Same rules as FlamingoWeb/src/lib/access.ts.
enum OceanAccess: Equatable {
    case granted(OceanRole)
    /// The owner gave no role yet.
    case noRole
    /// The server was not reached: the person may still have a role.
    case unknown

    static func of(isOwner: Bool, isAdmin: Bool, workerRole: String?, reached: Bool) -> OceanAccess {
        if isOwner || isAdmin { return .granted(.admin) }
        let role = normalizeRole(workerRole)
        if role != .none { return .granted(role) }
        return reached ? .noRole : .unknown
    }
}

@MainActor
final class AuthService: ObservableObject {
    static let shared = AuthService()

    @Published var currentUser: User?      = nil
    @Published var currentRole: OceanRole = .none
    @Published var isLoading: Bool        = false
    @Published var errorMessage: String?  = nil
    /// This version is older than the one the owner requires; known even without signing in.
    @Published private(set) var versionRefused = false

    private let auth = Auth.auth()
    private let db   = Firestore.firestore()
    private var authStateHandle: AuthStateDidChangeListenerHandle?

    // Device tracking (web "Tracking" page) and access turned off by the owner.
    private var accessListeners: [ListenerRegistration] = []
    private var versionListener: ListenerRegistration?
    private var reportTask: Task<Void, Never>?
    private var trackedUid: String?
    private var reportRefused = false
    private var isEntering = false
    /// Same value as HEARTBEAT_MINUTES in FlamingoWeb/src/lib/tracking.ts.
    private let heartbeatMinutes = 2

    private init() {
        authStateHandle = auth.addStateDidChangeListener { [weak self] _, user in
            Task { await self?.handleAuthStateChange(user: user) }
        }
        watchVersion()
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
            await enter(user: result.user)
        } catch {
            errorMessage = friendlyError(error)
            isLoading = false
        }
    }

    func signOut() {
        closeDevice()
        try? auth.signOut()
        currentUser = nil
        currentRole = .none
    }

    // MARK: – Access
    // Nobody is known by e-mail address: the owner has an owners/{uid} document,
    // administrators admin/{uid}, the others a role in workers/{uid}.

    /// Opens the app with the role given by the owner, or asks the owner for one.
    /// `currentUser` stays nil until then, so the sign-in screen remains visible.
    private func enter(user: User) async {
        // A sign-in calls this twice: from signIn and from the authentication listener.
        guard !isEntering else { return }
        isEntering = true
        isLoading = true
        defer {
            isEntering = false
            isLoading = false
        }
        watchVersion()
        // Before any screen reads data.
        await registerSession(user: user)
        guard auth.currentUser?.uid == user.uid else { return }
        watchAccess(user: user)
        let access = await resolveAccess(uid: user.uid)
        // The owner may have closed the session meanwhile.
        guard trackedUid == user.uid else { return }

        switch access {
        case .granted(let role):
            currentRole = role
            currentUser = user
            startReporting(user: user)
        case .noRole:
            let sent = await requestAccess(user: user)
            closeSession(uid: user.uid, message: sent
                ? "Demande envoyée. Le propriétaire doit l'accepter et choisir votre rôle. Reconnectez-vous ensuite."
                : "Accès refusé : compte désactivé ou version trop ancienne. Contactez le propriétaire.")
        case .unknown:
            errorMessage = "Connexion lente. Vérifiez le réseau, puis réessayez."
        }
    }

    private struct AccessDocument: Sendable {
        var exists = false
        var role: String?
        var reached = true
    }

    private func readAccess(_ collection: String, uid: String) async -> AccessDocument {
        do {
            let document = try await db.collection(collection).document(uid).getDocument()
            return AccessDocument(exists: document.exists, role: document.data()?["role"] as? String)
        } catch {
            // A refusal is an answer; anything else means the server was not reached.
            let refused = (error as NSError).code == FirestoreErrorCode.permissionDenied.rawValue
            return AccessDocument(reached: refused)
        }
    }

    private func resolveAccess(uid: String) async -> OceanAccess {
        async let ownerRead = readAccess("owners", uid: uid)
        async let adminRead = readAccess("admin", uid: uid)
        async let workerRead = readAccess("workers", uid: uid)
        let (owner, admin, worker) = await (ownerRead, adminRead, workerRead)
        return OceanAccess.of(isOwner: owner.exists, isAdmin: admin.exists, workerRole: worker.role,
                              reached: owner.reached && admin.reached && worker.reached)
    }

    /// Tells the owner, on the web "Tracking" page, that this person would like to enter.
    private func requestAccess(user: User) async -> Bool {
        do {
            let claims = try await user.getIDTokenResult().claims
            try await db.collection("access_requests").document(user.uid).setData([
                "uid": user.uid,
                "name": String((user.displayName ?? "").prefix(100)),
                "email": claims["email"] ?? NSNull(),
                "emailVerified": claims["email_verified"] ?? false,
                "platform": "ios",
                "requestedAt": FieldValue.serverTimestamp(),
            ])
            return true
        } catch {
            return false
        }
    }

    // MARK: – Helpers

    private func handleAuthStateChange(user: User?) async {
        if let user {
            await enter(user: user)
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

    /// Refused to everyone, signed in or not; the owner undoes a mistake from the website.
    private func watchVersion() {
        guard versionListener == nil else { return }
        let build = self.build
        versionListener = db.collection("app_access").document("mobile")
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                if error != nil {
                    // The listener is finished: the next sign-in starts another one.
                    Task { @MainActor in self?.versionListener = nil }
                    return
                }
                guard let snapshot else { return }
                // The phone's own copy counts too: a refused version stays refused offline.
                // It may be older than a change, so only the server closes the session.
                let fromServer = !snapshot.metadata.isFromCache
                let data = snapshot.data() ?? [:]
                let refused = data["enabled"] as? Bool == true && build < (data["ios"] as? Int ?? 0)
                Task { @MainActor in
                    guard let self else { return }
                    self.versionRefused = refused
                    if refused, fromServer, self.auth.currentUser != nil { self.signOut() }
                }
            }
    }

    /// Signs out as soon as the owner turns this account off.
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
