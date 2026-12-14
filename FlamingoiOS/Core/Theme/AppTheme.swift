//
//  AppTheme.swift
//  Flamingo UI Design System — iOS
//
//  Main theme entry point with EnvironmentValues for SwiftUI injection.
//  Usage: .environment(\.flamingoTheme, FlamingoTheme.current)
//

import SwiftUI

// ═══════════════════════════════════════════════════════════════════════════════
// THEME STRUCT
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoTheme {
    let colorScheme: ColorScheme
    let colors: ColorSchemeColors
    let typography: FlamingoTypography
    let spacing: FlamingoSpacing.Type
    let cornerRadius: FlamingoCornerRadius.Type
    let elevation: FlamingoElevation.Type
    let motion: FlamingoMotion.Type
    let touchTarget: FlamingoTouchTarget.Type
    let zIndex: FlamingoZIndex.Type
    let breakpoint: FlamingoBreakpoint.Type

    // Current theme instance (light by default)
    static let current = FlamingoTheme(colorScheme: .light)

    init(colorScheme: ColorScheme) {
        self.colorScheme = colorScheme
        self.colors = colorScheme == .dark ? ColorSchemeColors.dark : ColorSchemeColors.light
        self.typography = FlamingoTypography()
        self.spacing = FlamingoSpacing.self
        self.cornerRadius = FlamingoCornerRadius.self
        self.elevation = FlamingoElevation.self
        self.motion = FlamingoMotion.self
        self.touchTarget = FlamingoTouchTarget.self
        self.zIndex = FlamingoZIndex.self
        self.breakpoint = FlamingoBreakpoint.self
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// COLOR SCHEME COLORS STRUCT
// ═══════════════════════════════════════════════════════════════════════════════

struct ColorSchemeColors {
    // Primary
    let primary: Color
    let onPrimary: Color
    let primaryContainer: Color
    let onPrimaryContainer: Color

    // Secondary
    let secondary: Color
    let onSecondary: Color
    let secondaryContainer: Color
    let onSecondaryContainer: Color

    // Tertiary
    let tertiary: Color
    let onTertiary: Color
    let tertiaryContainer: Color
    let onTertiaryContainer: Color

    // Status
    let success: Color
    let onSuccess: Color
    let successContainer: Color
    let onSuccessContainer: Color

    let warning: Color
    let onWarning: Color
    let warningContainer: Color
    let onWarningContainer: Color

    let error: Color
    let onError: Color
    let errorContainer: Color
    let onErrorContainer: Color

    // Surface
    let background: Color
    let onBackground: Color
    let surface: Color
    let onSurface: Color
    let surfaceVariant: Color
    let onSurfaceVariant: Color

    // Outline
    let outline: Color
    let outlineVariant: Color

    // Inverse
    let inverseSurface: Color
    let inverseOnSurface: Color
    let inversePrimary: Color

    // Effects
    let shadow: Color
    let scrim: Color

    // MARK: - Light Colors
    static let light = ColorSchemeColors(
        primary: .flamingoRose,
        onPrimary: .white,
        primaryContainer: .flamingoRoseLight,
        onPrimaryContainer: Color(hex: "#3D0010"),

        secondary: .navy,
        onSecondary: .white,
        secondaryContainer: Color(hex: "#D1E0F5"),
        onSecondaryContainer: Color(hex: "#001020"),

        tertiary: .goldSun,
        onTertiary: Color(hex: "#1A1000"),
        tertiaryContainer: .goldLight,
        onTertiaryContainer: Color(hex: "#2D2200"),

        success: .success,
        onSuccess: .white,
        successContainer: .successLight,
        onSuccessContainer: .successDark,

        warning: .warning,
        onWarning: .white,
        warningContainer: .warningLight,
        onWarningContainer: .warningDark,

        error: .error,
        onError: .white,
        errorContainer: .errorLight,
        onErrorContainer: .errorDark,

        background: .sandWarm,
        onBackground: .navy,
        surface: .white,
        onSurface: .navy,
        surfaceVariant: .flamingoRoseLight,
        onSurfaceVariant: Color(hex: "#4A5568"),

        outline: Color(hex: "#E8B4B8"),
        outlineVariant: Color(hex: "#F5D5D8"),

        inverseSurface: .navy,
        inverseOnSurface: .white,
        inversePrimary: .flamingoRoseLight,

        shadow: Color(hex: "#1A365D").opacity(0.08),
        scrim: Color(hex: "#1A365D").opacity(0.40)
    )

    // MARK: - Dark Colors
    static let dark = ColorSchemeColors(
        primary: .flamingoRose,
        onPrimary: .white,
        primaryContainer: Color(hex: "#5C0020"),
        onPrimaryContainer: .flamingoRoseLight,

        secondary: Color(hex: "#3A6099"),
        onSecondary: .white,
        secondaryContainer: .navy,
        onSecondaryContainer: Color(hex: "#D1E0F5"),

        tertiary: .goldSun,
        onTertiary: Color(hex: "#1A1000"),
        tertiaryContainer: Color(hex: "#3D2E00"),
        onTertiaryContainer: .goldLight,

        success: Color(hex: "#34D399"),
        onSuccess: Color(hex: "#064E3B"),
        successContainer: Color(hex: "#064E3B"),
        onSuccessContainer: Color(hex: "#34D399"),

        warning: Color(hex: "#FBBF24"),
        onWarning: Color(hex: "#78350F"),
        warningContainer: Color(hex: "#78350F"),
        onWarningContainer: Color(hex: "#FBBF24"),

        error: Color(hex: "#EF4444"),
        onError: .white,
        errorContainer: .errorDark,
        onErrorContainer: .error,

        background: Color(hex: "#0E1C2E"),
        onBackground: Color(hex: "#F7F7F6"),
        surface: Color(hex: "#1A2E42"),
        onSurface: Color(hex: "#F7F7F6"),
        surfaceVariant: Color(hex: "#243852"),
        onSurfaceVariant: .mutedMist,

        outline: Color(hex: "#2E4A6A"),
        outlineVariant: Color(hex: "#1E3A54"),

        inverseSurface: Color(hex: "#F7F7F6"),
        inverseOnSurface: Color(hex: "#0E1C2E"),
        inversePrimary: .flamingoRoseDark,

        shadow: Color.black.opacity(0.40),
        scrim: Color.black.opacity(0.60)
    )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ENVIRONMENT VALUES
// ═══════════════════════════════════════════════════════════════════════════════

private struct FlamingoThemeKey: EnvironmentKey {
    static let defaultValue = FlamingoTheme.current
}

extension EnvironmentValues {
    var flamingoTheme: FlamingoTheme {
        get { self[FlamingoThemeKey.self] }
        set { self[FlamingoThemeKey.self] = newValue }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// VIEW EXTENSIONS FOR EASY ACCESS
// ═══════════════════════════════════════════════════════════════════════════════

extension View {
    /// Injects the Flamingo theme into the environment
    func flamingoTheme(_ theme: FlamingoTheme = .current) -> some View {
        environment(\.flamingoTheme, theme)
    }

    /// Injects a theme for a specific color scheme
    func flamingoTheme(colorScheme: ColorScheme) -> some View {
        flamingoTheme(FlamingoTheme(colorScheme: colorScheme))
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE PROPERTY WRAPPERS
// ═══════════════════════════════════════════════════════════════════════════════

extension View {
    // Access theme from environment
    @ViewBuilder
    func withFlamingoTheme<Content: View>(@ViewBuilder content: @escaping (FlamingoTheme) -> Content) -> some View {
        self.environment(\.flamingoTheme, FlamingoTheme.current)
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// THEME-AWARE COLOR EXTENSIONS
// ═══════════════════════════════════════════════════════════════════════════════

extension View {
    /// Get theme-aware semantic colors
    var themeColors: ColorSchemeColors {
        // This will be resolved at render time via environment
        // For compile-time access, use the static properties on Color.Light/Dark
        #if DEBUG
        return ColorSchemeColors.light // Fallback for previews
        #else
        return ColorSchemeColors.light // Will be overridden by environment in real usage
        #endif
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PREVIEW HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

#if DEBUG
struct ThemePreview: View {
    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: FlamingoSpacing.space6) {
                // Color Swatches
                Group {
                    Text("Semantic Colors").font(FlamingoTypography.headlineMedium)

                    colorSwatch("Primary", bg: theme.colors.primary, text: theme.colors.onPrimary)
                    colorSwatch("Secondary", bg: theme.colors.secondary, text: theme.colors.onSecondary)
                    colorSwatch("Tertiary", bg: theme.colors.tertiary, text: theme.colors.onTertiary)
                    colorSwatch("Success", bg: theme.colors.success, text: theme.colors.onSuccess)
                    colorSwatch("Warning", bg: theme.colors.warning, text: theme.colors.onWarning)
                    colorSwatch("Error", bg: theme.colors.error, text: theme.colors.onError)
                    colorSwatch("Background", bg: theme.colors.background, text: theme.colors.onBackground)
                    colorSwatch("Surface", bg: theme.colors.surface, text: theme.colors.onSurface)
                    colorSwatch("Surface Variant", bg: theme.colors.surfaceVariant, text: theme.colors.onSurfaceVariant)
                }

                Divider()

                // Typography
                Group {
                    Text("Typography Scale").font(FlamingoTypography.headlineMedium)
                    Text("Display Large").font(FlamingoTypography.displayLarge)
                    Text("Headline Large").font(FlamingoTypography.headlineLarge)
                    Text("Title Large").font(FlamingoTypography.titleLarge)
                    Text("Body Large").font(FlamingoTypography.bodyLarge)
                    Text("Label Large").font(FlamingoTypography.labelLarge)
                    Text("Price Large (Tabular)").font(FlamingoTypography.priceLarge)
                    Text("Timer Large (Tabular)").font(FlamingoTypography.timerLarge)
                }

                Divider()

                // Spacing
                Group {
                    Text("Spacing Scale").font(FlamingoTypography.headlineMedium)
                    HStack(spacing: FlamingoSpacing.space4) {
                        ForEach([0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16], id: \.self) { n in
                            VStack {
                                RoundedRectangle(cornerRadius: FlamingoCornerRadius.sm)
                                    .fill(theme.colors.primary)
                                    .frame(width: 40, height: 40)
                                Text("space\(n)").font(FlamingoTypography.labelSmall)
                            }
                        }
                    }
                }

                Divider()

                // Corner Radius
                Group {
                    Text("Corner Radius").font(FlamingoTypography.headlineMedium)
                    HStack(spacing: FlamingoSpacing.space4) {
                        ForEach([0, 4, 8, 12, 16, 24], id: \.self) { r in
                            VStack {
                                RoundedRectangle(cornerRadius: CGFloat(r))
                                    .fill(theme.colors.secondary)
                                    .frame(width: 60, height: 60)
                                Text("\(r)pt").font(FlamingoTypography.labelSmall)
                            }
                        }
                    }
                }

                Divider()

                // Touch Targets
                Group {
                    Text("Touch Targets").font(FlamingoTypography.headlineMedium)
                    HStack(spacing: FlamingoSpacing.space4) {
                        touchTargetDemo("Min (44pt)", size: FlamingoTouchTarget.min)
                        touchTargetDemo("Comfortable (56pt)", size: FlamingoTouchTarget.comfortable)
                    }
                }
            }
            .padding(FlamingoSpacing.space6)
            .background(theme.colors.background)
        }
    }

    private func colorSwatch(_ name: String, bg: Color, text: Color) -> some View {
        HStack {
            RoundedRectangle(cornerRadius: FlamingoCornerRadius.md)
                .fill(bg)
                .frame(width: 60, height: 40)
                .overlay(Text(name).font(FlamingoTypography.labelMedium).foregroundColor(text))
            Text(name).font(FlamingoTypography.bodyMedium)
            Spacer()
        }
    }

    private func touchTargetDemo(_ label: String, size: CGFloat) -> some View {
        VStack {
            RoundedRectangle(cornerRadius: FlamingoCornerRadius.md)
                .fill(theme.colors.tertiary)
                .frame(width: size, height: size)
                .overlay(Text("\(Int(size))pt").font(FlamingoTypography.labelSmall).foregroundColor(.white))
            Text(label).font(FlamingoTypography.labelSmall)
        }
    }
}
#endif