import SwiftUI
import FirebaseFirestore

// MARK: – Local models (read-only — write is Admin/Responsable only)
// Mêmes champs que FlamingoWeb/MenuAndTablesManagement.tsx : display_order, category_id,
// price (DT), available / is_available. Lecture tolérante (aucun document ignoré).

struct MenuCategory: Identifiable, Hashable {
    let id: String
    var name: String
    var description: String?
    var displayOrder: Int
    var available: Bool

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id           = document.documentID
        name         = FirestoreValue.string(d["name"]) ?? "—"
        description  = FirestoreValue.string(d["description"])
        displayOrder = FirestoreValue.int(d["display_order"] ?? d["order"]) ?? 99
        available    = FirestoreValue.bool(d["available"]) ?? true
    }
}

struct MenuItemDetail: Identifiable {
    let id: String
    var name: String
    var description: String?
    /// Prix en DT tel que stocké dans Firestore.
    var price: Double
    var categoryId: String
    var available: Bool

    init(document: DocumentSnapshot) {
        let d = document.data() ?? [:]
        id          = document.documentID
        name        = FirestoreValue.string(d["name"]) ?? "—"
        description = FirestoreValue.string(d["description"])
        price       = max(0, FirestoreValue.double(d["price"]) ?? 0)
        categoryId  = FirestoreValue.string(d["category_id"] ?? d["categoryId"]) ?? ""
        available   = (FirestoreValue.bool(d["available"]) ?? true)
            && (FirestoreValue.bool(d["is_available"]) ?? true)
    }
}

// MARK: – ViewModel
@Observable
@MainActor
final class MenuTablesViewModel {

    var categories: [MenuCategory] = []
    var items: [MenuItemDetail] = []
    var isLoading = false
    var errorMessage: String? = nil

    private let db = Firestore.firestore()

    func load() async {
        isLoading = true
        errorMessage = nil
        do {
            // Pas de order(by:) côté serveur : Firestore exclurait les documents sans ce champ.
            let cats = try await db.collection(FlamingoConfig.Collections.menuCategories).getDocuments()
            let itms = try await db.collection(FlamingoConfig.Collections.menuItems).getDocuments()

            let loadedCategories: [MenuCategory] = cats.documents.map { MenuCategory(document: $0) }
            categories = loadedCategories
                .filter { $0.available }
                .sorted(by: Self.categoryOrder)
            let loadedItems: [MenuItemDetail] = itms.documents.map { MenuItemDetail(document: $0) }
            items = loadedItems.sorted { (a: MenuItemDetail, b: MenuItemDetail) -> Bool in
                a.name.localizedCaseInsensitiveCompare(b.name) == .orderedAscending
            }
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    /// Tri des catégories : display_order, puis nom.
    nonisolated private static func categoryOrder(_ a: MenuCategory, _ b: MenuCategory) -> Bool {
        if a.displayOrder != b.displayOrder { return a.displayOrder < b.displayOrder }
        return a.name.localizedCaseInsensitiveCompare(b.name) == .orderedAscending
    }

    func itemsForCategory(_ categoryId: String) -> [MenuItemDetail] {
        // Les articles indisponibles restent listés avec le badge « Indisponible ».
        items.filter { $0.categoryId == categoryId }
    }
}

// MARK: – View
struct MenuTablesView: View {

    @State private var vm = MenuTablesViewModel()
    @State private var selectedCategory: MenuCategory? = nil

    var body: some View {
        NavigationSplitView {
            // Sidebar — categories
            Group {
                if vm.isLoading {
                    ProgressView()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if vm.categories.isEmpty {
                    ContentUnavailableView(
                        "Aucune catégorie",
                        systemImage: "fork.knife",
                        description: Text("Ajoutez des catégories depuis le panel Web.")
                    )
                } else {
                    List(vm.categories, selection: $selectedCategory) { cat in
                        Label {
                            VStack(alignment: .leading) {
                                Text(cat.name).font(.subheadline)
                                Text("\(vm.itemsForCategory(cat.id).count) article(s)")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        } icon: {
                            Image(systemName: "tag.fill").foregroundStyle(.lagoonTeal)
                        }
                        .tag(cat)
                    }
                    .navigationTitle("Menu")
                }
            }
        } detail: {
            if let cat = selectedCategory {
                MenuItemListView(
                    category: cat,
                    items: vm.itemsForCategory(cat.id)
                )
            } else {
                ContentUnavailableView(
                    "Sélectionnez une catégorie",
                    systemImage: "sidebar.left"
                )
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { Task { await vm.load() } } label: {
                    Image(systemName: "arrow.clockwise")
                }
            }
        }
        .alert("Erreur", isPresented: .constant(vm.errorMessage != nil)) {
            Button("OK") { vm.errorMessage = nil }
        } message: {
            Text(vm.errorMessage ?? "")
        }
        .task { await vm.load() }
    }
}

private struct MenuItemListView: View {
    let category: MenuCategory
    let items: [MenuItemDetail]

    var body: some View {
        Group {
            if items.isEmpty {
                ContentUnavailableView(
                    "Aucun article",
                    systemImage: "tray",
                    description: Text("Cette catégorie ne contient pas encore d'articles.")
                )
            } else {
                List(items) { item in
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.name).font(.subheadline).fontWeight(.medium)
                            if let desc = item.description, !desc.isEmpty {
                                Text(desc).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 4) {
                            Text(String(format: "%.2f DT", item.price))
                                .font(.subheadline).fontWeight(.semibold)
                            if item.available == false {
                                Label("Indisponible", systemImage: "xmark.circle.fill")
                                    .font(.caption2)
                                    .foregroundStyle(.red)
                            }
                        }
                    }
                    .padding(.vertical, 2)
                }
            }
        }
        .navigationTitle(category.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
