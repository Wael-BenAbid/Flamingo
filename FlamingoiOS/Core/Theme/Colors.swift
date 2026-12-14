//
//  Colors.swift
//  Flamingo UI Design System — iOS
//
//  Centralized color tokens for light & dark mode.
//  Matches Flamingo brand: Flamingo Rose #FF7A85, Navy #1A365D, Gold #FCD34D, Sand #FAFAF9
//

import SwiftUI

// ═══════════════════════════════════════════════════════════════════════════════
// BRAND COLORS
// ═══════════════════════════════════════════════════════════════════════════════

extension Color {
    // Flamingo Brand Palette
    static let flamingoRose        = Color(hex: "#FF7A85")
    static let flamingoRoseDark    = Color(hex: "#E05A6A")
    static let flamingoRoseLight   = Color(hex: "#FFE4E7")
    static let navy                = Color(hex: "#1A365D")
    static let navyLight           = Color(hex: "#2D5F9E")
    static let goldSun             = Color(hex: "#FCD34D")
    static let goldLight           = Color(hex: "#FFF3C0")
    static let sandWarm            = Color(hex: "#FAFAF9")
    static let sandDark            = Color(hex: "#F0EDE8")

    // Semantic Status Colors
    static let success             = Color(hex: "#059669")
    static let successLight        = Color(hex: "#D1FAE5")
    static let successDark         = Color(hex: "#064E3B")
    static let warning             = Color(hex: "#D97706")
    static let warningLight        = Color(hex: "#FEF3C7")
    static let warningDark         = Color(hex: "#78350F")
    static let error               = Color(hex: "#DC2626")
    static let errorLight          = Color(hex: "#FEE2E2")
    static let errorDark           = Color(hex: "#7F1D1D")

    // Legacy aliases (for migration)
    static let oceanNight       = Color(hex: "#0B1628")
    static let deepSurface      = Color(hex: "#13203A")
    static let raisedSurface    = Color(hex: "#1C2E4A")
    static let warmAmber        = Color(hex: "#F59B35")
    static let coralSunset      = Color(hex: "#E8603A")
    static let lagoonTeal       = Color(hex: "#2EC4B6")
    static let pearlWhite       = Color(hex: "#F0EEE8")
    static let mutedMist        = Color(hex: "#9DB4C0")
    static let crimsonAlert     = Color(hex: "#E63946")
    static let amber            = Color.warmAmber
    static let jade             = Color.success
    static let mist             = Color.mutedMist
    static let pearl            = Color.pearlWhite
    static let raised           = Color.raisedSurface
    // Pas d'alias `teal` : SwiftUI définit déjà `Color.teal` (iOS 15+), la redéclaration
    // rend chaque `.teal` ambigu. Utiliser `lagoonTeal`.
    static let outline          = Color(hex: "#2E4A6A")
}

/// Permet `.foregroundStyle(.amber)`, `.background(.raised)`, etc.
extension ShapeStyle where Self == Color {
    static var amber: Color { Color.warmAmber }
    static var jade: Color { Color.success }
    static var mist: Color { Color.mutedMist }
    static var pearl: Color { Color.pearlWhite }
    static var raised: Color { Color.raisedSurface }
    static var lagoonTeal: Color { Color(hex: "#2EC4B6") }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SEMANTIC COLOR SCHEMES (Light / Dark)
// ═══════════════════════════════════════════════════════════════════════════════

extension Color {
    // MARK: - Light Mode Semantic Colors
    struct Light {
        static let primary           = Color.flamingoRose
        static let onPrimary         = Color.white
        static let primaryContainer  = Color.flamingoRoseLight
        static let onPrimaryContainer = Color(hex: "#3D0010")

        static let secondary         = Color.navy
        static let onSecondary       = Color.white
        static let secondaryContainer = Color(hex: "#D1E0F5")
        static let onSecondaryContainer = Color(hex: "#001020")

        static let tertiary          = Color.goldSun
        static let onTertiary        = Color(hex: "#1A1000")
        static let tertiaryContainer = Color.goldLight
        static let onTertiaryContainer = Color(hex: "#2D2200")

        static let success           = Color.success
        static let onSuccess         = Color.white
        static let successContainer  = Color.successLight
        static let onSuccessContainer = Color.successDark

        static let warning           = Color.warning
        static let onWarning         = Color.white
        static let warningContainer  = Color.warningLight
        static let onWarningContainer = Color.warningDark

        static let error             = Color.error
        static let onError           = Color.white
        static let errorContainer    = Color.errorLight
        static let onErrorContainer  = Color.errorDark

        static let background        = Color.sandWarm
        static let onBackground      = Color.navy

        static let surface           = Color.white
        static let onSurface         = Color.navy
        static let surfaceVariant    = Color.flamingoRoseLight
        static let onSurfaceVariant  = Color(hex: "#4A5568")

        static let outline           = Color(hex: "#E8B4B8")
        static let outlineVariant    = Color(hex: "#F5D5D8")

        static let inverseSurface    = Color.navy
        static let inverseOnSurface  = Color.white
        static let inversePrimary    = Color.flamingoRoseLight

        static let shadow            = Color(hex: "#1A365D").opacity(0.08)
        static let scrim             = Color(hex: "#1A365D").opacity(0.40)
    }

    // MARK: - Dark Mode Semantic Colors
    struct Dark {
        static let primary           = Color.flamingoRose
        static let onPrimary         = Color.white
        static let primaryContainer  = Color(hex: "#5C0020")
        static let onPrimaryContainer = Color.flamingoRoseLight

        static let secondary         = Color(hex: "#3A6099")
        static let onSecondary       = Color.white
        static let secondaryContainer = Color.navy
        static let onSecondaryContainer = Color(hex: "#D1E0F5")

        static let tertiary          = Color.goldSun
        static let onTertiary        = Color(hex: "#1A1000")
        static let tertiaryContainer = Color(hex: "#3D2E00")
        static let onTertiaryContainer = Color.goldLight

        static let success           = Color(hex: "#34D399")
        static let onSuccess         = Color(hex: "#064E3B")
        static let successContainer  = Color(hex: "#064E3B")
        static let onSuccessContainer = Color(hex: "#34D399")

        static let warning           = Color(hex: "#FBBF24")
        static let onWarning         = Color(hex: "#78350F")
        static let warningContainer  = Color(hex: "#78350F")
        static let onWarningContainer = Color(hex: "#FBBF24")

        static let error             = Color(hex: "#EF4444")
        static let onError           = Color.white
        static let errorContainer    = Color.errorDark
        static let onErrorContainer  = Color.error

        static let background        = Color(hex: "#0E1C2E")
        static let onBackground      = Color(hex: "#F7F7F6")

        static let surface           = Color(hex: "#1A2E42")
        static let onSurface         = Color(hex: "#F7F7F6")
        static let surfaceVariant    = Color(hex: "#243852")
        static let onSurfaceVariant  = Color.mutedMist

        static let outline           = Color(hex: "#2E4A6A")
        static let outlineVariant    = Color(hex: "#1E3A54")

        static let inverseSurface    = Color(hex: "#F7F7F6")
        static let inverseOnSurface  = Color(hex: "#0E1C2E")
        static let inversePrimary    = Color.flamingoRoseDark

        static let shadow            = Color.black.opacity(0.40)
        static let scrim             = Color.black.opacity(0.60)
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS COLOR PAIRS (Background + Text for Light & Dark)
// ═══════════════════════════════════════════════════════════════════════════════

struct StatusColorPair: Equatable {
    let lightBg: Color
    let lightText: Color
    let darkBg: Color
    let darkText: Color

    func bg(for colorScheme: ColorScheme) -> Color {
        colorScheme == .dark ? darkBg : lightBg
    }

    func text(for colorScheme: ColorScheme) -> Color {
        colorScheme == .dark ? darkText : lightText
    }
}

extension StatusColorPair {
    // Table Status
    static let tableFree       = StatusColorPair(lightBg: Color.successLight, lightText: Color.success, darkBg: Color.successDark, darkText: Color.success)
    static let tableOccupied   = StatusColorPair(lightBg: Color.flamingoRoseLight, lightText: Color.flamingoRose, darkBg: Color(hex: "#5C0020"), darkText: Color.flamingoRoseLight)
    static let tableToPay      = StatusColorPair(lightBg: Color.warningLight, lightText: Color.warning, darkBg: Color.warningDark, darkText: Color.warning)
    static let tableReserved   = StatusColorPair(lightBg: Color(hex: "#D1E0F5"), lightText: Color.navy, darkBg: Color.navy, darkText: Color(hex: "#D1E0F5"))
    static let tableCleaning   = StatusColorPair(lightBg: Color.flamingoRoseLight, lightText: Color(hex: "#4A5568"), darkBg: Color(hex: "#243852"), darkText: Color.mutedMist)

    // Kitchen Status
    static let kitchenPending    = StatusColorPair(lightBg: Color.warningLight, lightText: Color.warning, darkBg: Color.warningDark, darkText: Color.warning)
    static let kitchenPreparing  = StatusColorPair(lightBg: Color.flamingoRoseLight, lightText: Color.flamingoRose, darkBg: Color(hex: "#5C0020"), darkText: Color.flamingoRoseLight)
    static let kitchenReady      = StatusColorPair(lightBg: Color.successLight, lightText: Color.success, darkBg: Color.successDark, darkText: Color.success)
    static let kitchenServed     = StatusColorPair(lightBg: Color(hex: "#D1E0F5"), lightText: Color.navy, darkBg: Color.navy, darkText: Color(hex: "#D1E0F5"))
    static let kitchenCancelled  = StatusColorPair(lightBg: Color.errorLight, lightText: Color.error, darkBg: Color.errorDark, darkText: Color.error)

    // Inventory Status
    static let inventoryOk       = StatusColorPair(lightBg: Color.successLight, lightText: Color.success, darkBg: Color.successDark, darkText: Color.success)
    static let inventoryLow      = StatusColorPair(lightBg: Color.warningLight, lightText: Color.warning, darkBg: Color.warningDark, darkText: Color.warning)
    static let inventoryCritical = StatusColorPair(lightBg: Color.errorLight, lightText: Color.error, darkBg: Color.errorDark, darkText: Color.error)
}

// ═══════════════════════════════════════════════════════════════════════════════
// DISCOUNT CHIPS
// ═══════════════════════════════════════════════════════════════════════════════

struct DiscountChipColors {
    static let values = [0, 5, 10, 15, 20]

    static let selectedLightBg = Color.goldSun
    static let selectedLightText = Color(hex: "#1A1000")
    static let unselectedLightBg = Color.goldLight
    static let unselectedLightText = Color(hex: "#2D2200")

    static let selectedDarkBg = Color.goldSun
    static let selectedDarkText = Color(hex: "#1A1000")
    static let unselectedDarkBg = Color(hex: "#3D2E00")
    static let unselectedDarkText = Color.goldLight

    static func bg(for colorScheme: ColorScheme, selected: Bool) -> Color {
        if selected {
            return colorScheme == .dark ? selectedDarkBg : selectedLightBg
        } else {
            return colorScheme == .dark ? unselectedDarkBg : unselectedLightBg
        }
    }

    static func text(for colorScheme: ColorScheme, selected: Bool) -> Color {
        if selected {
            return colorScheme == .dark ? selectedDarkText : selectedLightText
        } else {
            return colorScheme == .dark ? unselectedDarkText : unselectedLightText
        }
    }
}