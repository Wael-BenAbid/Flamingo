//
//  Typography.swift
//  Flamingo UI Design System — iOS
//
//  Centralized typography tokens with tabular-nums support for POS data.
//  Uses system fonts: SF Pro (body/heading) + SF Mono (monospace/tabular)
//

import SwiftUI

// ═══════════════════════════════════════════════════════════════════════════════
// FONT FAMILIES
// ═══════════════════════════════════════════════════════════════════════════════

extension Font {
    // System fonts (SF Pro / SF Mono)
    static let flamingoHeading = Font.system(.body, design: .default) // Will be overridden by size
    static let flamingoBody = Font.system(.body, design: .default)
    static let flamingoMono = Font.system(.body, design: .monospaced)
}

// ═══════════════════════════════════════════════════════════════════════════════
// TYPOGRAPHY SCALE
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoTypography {
    // Display
    static let displayLarge = Font.system(size: 57, weight: .regular, design: .default)
    static let displayMedium = Font.system(size: 45, weight: .regular, design: .default)
    static let displaySmall = Font.system(size: 36, weight: .regular, design: .default)

    // Headlines
    static let headlineLarge = Font.system(size: 32, weight: .semibold, design: .default)
    static let headlineMedium = Font.system(size: 28, weight: .semibold, design: .default)
    static let headlineSmall = Font.system(size: 24, weight: .semibold, design: .default)

    // Titles
    static let titleLarge = Font.system(size: 22, weight: .medium, design: .default)
    static let titleMedium = Font.system(size: 16, weight: .medium, design: .default)
    static let titleSmall = Font.system(size: 14, weight: .medium, design: .default)

    // Body
    static let bodyLarge = Font.system(size: 16, weight: .regular, design: .default)
    static let bodyMedium = Font.system(size: 14, weight: .regular, design: .default)
    static let bodySmall = Font.system(size: 12, weight: .regular, design: .default)

    // Labels
    static let labelLarge = Font.system(size: 14, weight: .medium, design: .default)
    static let labelMedium = Font.system(size: 12, weight: .medium, design: .default)
    static let labelSmall = Font.system(size: 11, weight: .medium, design: .default)

    // MARK: - POS-Specific Styles (Tabular Numbers)
    // Uses SF Mono with .monospacedDigit() for tabular alignment

    static let priceLarge = Font.system(size: 32, weight: .semibold, design: .monospaced)
    static let priceMedium = Font.system(size: 24, weight: .semibold, design: .monospaced)
    static let priceSmall = Font.system(size: 16, weight: .medium, design: .monospaced)

    static let timerLarge = Font.system(size: 48, weight: .semibold, design: .monospaced)
    static let timerMedium = Font.system(size: 28, weight: .semibold, design: .monospaced)
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEXT STYLE MODIFIERS (for consistent line-height, letter-spacing)
// ═══════════════════════════════════════════════════════════════════════════════

extension View {
    // Line heights matching design tokens
    func flamingoLineHeight(_ multiplier: CGFloat) -> some View {
        self.lineSpacing((multiplier - 1) * UIFont.preferredFont(forTextStyle: .body).pointSize)
    }

    // Apply tabular numbers to any font
    func tabularNumbers() -> some View {
        self.fontDesign(.monospaced)
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PREVIEW HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

#if DEBUG
struct TypographyPreview: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Group {
                    Text("Display Large (57)").font(FlamingoTypography.displayLarge)
                    Text("Display Medium (45)").font(FlamingoTypography.displayMedium)
                    Text("Display Small (36)").font(FlamingoTypography.displaySmall)

                    Divider()

                    Text("Headline Large (32)").font(FlamingoTypography.headlineLarge)
                    Text("Headline Medium (28)").font(FlamingoTypography.headlineMedium)
                    Text("Headline Small (24)").font(FlamingoTypography.headlineSmall)

                    Divider()

                    Text("Title Large (22)").font(FlamingoTypography.titleLarge)
                    Text("Title Medium (16)").font(FlamingoTypography.titleMedium)
                    Text("Title Small (14)").font(FlamingoTypography.titleSmall)

                    Divider()

                    Text("Body Large (16)").font(FlamingoTypography.bodyLarge)
                    Text("Body Medium (14)").font(FlamingoTypography.bodyMedium)
                    Text("Body Small (12)").font(FlamingoTypography.bodySmall)

                    Divider()

                    Text("Label Large (14)").font(FlamingoTypography.labelLarge)
                    Text("Label Medium (12)").font(FlamingoTypography.labelMedium)
                    Text("Label Small (11)").font(FlamingoTypography.labelSmall)

                    Divider()

                    Text("POS — Price Large").font(FlamingoTypography.priceLarge)
                    Text("1,234.56 DT").font(FlamingoTypography.priceLarge)
                    Text("POS — Price Medium").font(FlamingoTypography.priceMedium)
                    Text("99.99 DT").font(FlamingoTypography.priceMedium)
                    Text("POS — Price Small").font(FlamingoTypography.priceSmall)
                    Text("12.50 DT").font(FlamingoTypography.priceSmall)

                    Divider()

                    Text("POS — Timer Large").font(FlamingoTypography.timerLarge)
                    Text("12:34").font(FlamingoTypography.timerLarge)
                    Text("POS — Timer Medium").font(FlamingoTypography.timerMedium)
                    Text("05:42").font(FlamingoTypography.timerMedium)
                }
                .foregroundColor(Color.Light.onBackground)
            }
            .padding()
            .background(Color.Light.background)
        }
        .preferredColorScheme(.light)
    }
}

struct TypographyPreviewDark: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Group {
                    Text("Display Large (57)").font(FlamingoTypography.displayLarge)
                    Text("Display Medium (45)").font(FlamingoTypography.displayMedium)
                    Text("Display Small (36)").font(FlamingoTypography.displaySmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("Headline Large (32)").font(FlamingoTypography.headlineLarge)
                    Text("Headline Medium (28)").font(FlamingoTypography.headlineMedium)
                    Text("Headline Small (24)").font(FlamingoTypography.headlineSmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("Title Large (22)").font(FlamingoTypography.titleLarge)
                    Text("Title Medium (16)").font(FlamingoTypography.titleMedium)
                    Text("Title Small (14)").font(FlamingoTypography.titleSmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("Body Large (16)").font(FlamingoTypography.bodyLarge)
                    Text("Body Medium (14)").font(FlamingoTypography.bodyMedium)
                    Text("Body Small (12)").font(FlamingoTypography.bodySmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("Label Large (14)").font(FlamingoTypography.labelLarge)
                    Text("Label Medium (12)").font(FlamingoTypography.labelMedium)
                    Text("Label Small (11)").font(FlamingoTypography.labelSmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("POS — Price Large").font(FlamingoTypography.priceLarge)
                    Text("1,234.56 DT").font(FlamingoTypography.priceLarge)
                    Text("POS — Price Medium").font(FlamingoTypography.priceMedium)
                    Text("99.99 DT").font(FlamingoTypography.priceMedium)
                    Text("POS — Price Small").font(FlamingoTypography.priceSmall)
                    Text("12.50 DT").font(FlamingoTypography.priceSmall)

                    Divider().background(Color.Dark.onSurfaceVariant)

                    Text("POS — Timer Large").font(FlamingoTypography.timerLarge)
                    Text("12:34").font(FlamingoTypography.timerLarge)
                    Text("POS — Timer Medium").font(FlamingoTypography.timerMedium)
                    Text("05:42").font(FlamingoTypography.timerMedium)
                }
                .foregroundColor(Color.Dark.onBackground)
            }
            .padding()
            .background(Color.Dark.background)
        }
        .preferredColorScheme(.dark)
    }
}
#endif