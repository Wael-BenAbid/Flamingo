import Foundation

// MARK: – Money Utilities (millimes-based to avoid floating-point errors)
// 1 DT = 1000 millimes (standard tunisien).
// Miroir de FlamingoWeb/src/lib/money.ts et de util/Money.kt (Android).

enum Money {
    static let millimesPerDT: Int64 = 1000

    /// Pourcentages de remise proposés dans l'app (0 = pas de remise).
    static let allowedDiscountPercents: [Int] = [0, 5, 10, 15, 20]

    // MARK: – Conversions

    /// DT (Double) → millimes, arrondi au millime le plus proche.
    static func dtToMillimes(_ dt: Double) -> Int64 {
        guard dt.isFinite else { return 0 }
        return Int64((dt * Double(millimesPerDT)).rounded())
    }

    /// DT entiers → millimes (multiplication exacte).
    static func dtToMillimes(_ dt: Int) -> Int64 {
        Int64(dt) * millimesPerDT
    }

    /// DT entiers (Int64) → millimes (multiplication exacte).
    static func dtToMillimes(_ dt: Int64) -> Int64 {
        dt * millimesPerDT
    }

    /// Chaîne DT ("12.345" ou "12,345") → millimes. Chaîne invalide → 0.
    static func dtToMillimes(_ dt: String) -> Int64 {
        let normalized = dt.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        return dtToMillimes(Double(normalized) ?? 0)
    }

    /// Millimes → DT. `scale` < 3 arrondit (calcul sur l'entier, sans erreur de flottant).
    static func millimesToDT(_ millimes: Int64, scale: Int = 3) -> Double {
        let clampedScale = max(0, scale)
        guard clampedScale < 3 else { return Double(millimes) / Double(millimesPerDT) }
        var step: Int64 = 1
        for _ in 0..<(3 - clampedScale) { step *= 10 }
        let rounded = (Double(millimes) / Double(step)).rounded() * Double(step)
        return rounded / Double(millimesPerDT)
    }

    // MARK: – Formatting ("12,345 DT", locale fr)

    private static func makeFormatter(fractionDigits: Int) -> NumberFormatter {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "fr_FR")
        f.numberStyle = .decimal
        f.minimumFractionDigits = fractionDigits
        f.maximumFractionDigits = fractionDigits
        f.decimalSeparator = ","
        f.groupingSeparator = "\u{202F}"
        return f
    }

    private static let formatter3 = makeFormatter(fractionDigits: 3)
    private static let formatter2 = makeFormatter(fractionDigits: 2)

    /// Millimes → "12,345 DT"
    static func formatMillimes(_ millimes: Int64) -> String {
        let value = NSNumber(value: millimesToDT(millimes))
        return "\(formatter3.string(from: value) ?? "0,000") DT"
    }

    /// Millimes → "12,35 DT"
    static func formatMillimes2Dec(_ millimes: Int64) -> String {
        let value = NSNumber(value: millimesToDT(millimes, scale: 2))
        return "\(formatter2.string(from: value) ?? "0,00") DT"
    }

    // MARK: – Arithmetic

    /// Somme de montants (les montants négatifs sont ignorés).
    static func addMillimes(_ amounts: Int64...) -> Int64 {
        amounts.reduce(0) { $0 + max(0, $1) }
    }

    /// Montant × quantité (quantité négative → 0).
    static func multiplyMillimes(_ millimes: Int64, _ quantity: Int) -> Int64 {
        millimes * Int64(max(0, quantity))
    }

    /// Montant de la remise, arrondi au millime.
    static func calculateDiscountAmount(subtotalMillimes: Int64, discountPercent: Int) -> Int64 {
        guard discountPercent > 0 else { return 0 }
        return Int64((Double(subtotalMillimes) * Double(discountPercent) / 100.0).rounded())
    }

    struct DiscountResult: Equatable {
        let discountAmount: Int64
        let finalTotal: Int64
    }

    static func applyDiscount(subtotalMillimes: Int64, discountPercent: Int) -> DiscountResult {
        let discount = calculateDiscountAmount(subtotalMillimes: subtotalMillimes, discountPercent: discountPercent)
        return DiscountResult(discountAmount: discount, finalTotal: subtotalMillimes - discount)
    }

    static func unitPriceToMillimes(_ unitPriceDT: Double) -> Int64 {
        dtToMillimes(unitPriceDT)
    }

    static func lineTotalMillimes(unitPriceMillimes: Int64, quantity: Int) -> Int64 {
        multiplyMillimes(unitPriceMillimes, quantity)
    }

    static func orderTotalFromLines(_ lines: [(unitPriceMillimes: Int64, quantity: Int)]) -> Int64 {
        lines.reduce(0) { $0 + lineTotalMillimes(unitPriceMillimes: $1.unitPriceMillimes, quantity: $1.quantity) }
    }

    static func calculateEntryTotal(adults: Int, children: Int, adultPriceMillimes: Int64, childPriceMillimes: Int64) -> Int64 {
        addMillimes(
            multiplyMillimes(adultPriceMillimes, adults),
            multiplyMillimes(childPriceMillimes, children)
        )
    }

    static func millimesEqual(_ a: Int64, _ b: Int64, tolerance: Int64 = 1) -> Bool {
        abs(a - b) <= tolerance
    }

    /// Extrait un montant d'une saisie libre ("12,345 DT") → millimes.
    static func parseDtString(_ dtString: String) -> Int64 {
        let cleaned = dtString
            .replacingOccurrences(of: ",", with: ".")
            .replacingOccurrences(of: "[^0-9.]", with: "", options: .regularExpression)
        return dtToMillimes(cleaned)
    }

    static func isValidDiscountPercent(_ percent: Int) -> Bool {
        allowedDiscountPercents.contains(percent)
    }
}
