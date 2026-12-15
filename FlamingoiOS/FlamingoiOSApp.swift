import SwiftUI
import FirebaseCore

@main
struct FlamingoiOSApp: App {
    // AuthService is a singleton but exposed as EnvironmentObject so every view can react to role changes.
    @StateObject private var auth: AuthService
    @State private var appModel: AppViewModel

    init() {
        // Firebase must be configured before any service touches Auth.auth() or
        // Firestore.firestore(). Stored-property initial values run before an
        // UIApplicationDelegate callback, so configuring there was too late and
        // crashed at launch (FIRIllegalStateException).
        if FirebaseApp.app() == nil {
            FirebaseApp.configure()
        }
        _auth = StateObject(wrappedValue: AuthService.shared)
        _appModel = State(initialValue: AppViewModel())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(auth)
                .environment(appModel)
        }
    }
}
