import Foundation

/// Revenus d'une journée. Même règle que FlamingoWeb/src/lib/daily-revenue.ts et
/// util/DailyRevenue.kt (Android).
///
/// Un paiement enregistre son total complet (entrée + commandes − remise) dans `grandTotal`.
/// Un client sans réservation crée aussi une vente `walkin_entry`, donc déjà incluse :
/// elle ne compte à part que si sa table n'a aucun paiement ce jour-là.
enum DailyRevenue {
    static let entrySource = "walkin_entry"

    struct Amount: Equatable {
        let table: String
        let millimes: Int64
    }

    struct Summary: Equatable {
        let tablesM: Int64
        let separateEntriesM: Int64
        var totalM: Int64 { tablesM + separateEntriesM }
    }

    static func summary(paidOrders: [Amount], entrySales: [Amount]) -> Summary {
        let paidTables = Set(paidOrders.map { key($0.table) })
        let tables = paidOrders.reduce(Int64(0)) { $0 + max(0, $1.millimes) }
        let entries = entrySales
            .filter { !paidTables.contains(key($0.table)) }
            .reduce(Int64(0)) { $0 + max(0, $1.millimes) }
        return Summary(tablesM: tables, separateEntriesM: entries)
    }

    private static func key(_ table: String) -> String {
        table.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }
}
