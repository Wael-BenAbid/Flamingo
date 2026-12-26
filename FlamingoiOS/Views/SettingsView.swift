import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var auth: AuthService

    var body: some View {
        NavigationStack {
            Form {
                Section("Compte") {
                    LabeledContent("Rôle") { Text(auth.currentRole.label) }
                    Button("Se déconnecter", role: .destructive) { auth.signOut() }
                }

                Section("Projet") {
                    LabeledContent("Version") { Text("iOS SwiftUI") }
                    LabeledContent("Nom") { Text("A G.Resto") }
                }

                Section("Notes") {
                    Text("Ce squelette iPhone reprend les modules principaux de l'app web et Android.")
                }
            }
            .navigationTitle("Paramètres")
        }
    }
}
