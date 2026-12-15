//
//  FlamingoComponents.swift
//  Flamingo UI Design System — iOS
//
//  Reusable SwiftUI components using design tokens.
//  All components are theme-aware via @Environment(\.flamingoTheme)
//

import SwiftUI

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO BUTTON
// ═══════════════════════════════════════════════════════════════════════════════

enum FlamingoButtonVariant {
    case primary, secondary, tertiary, outline, ghost, destructive
}

enum FlamingoButtonSize {
    case xs, sm, md, lg, xl, icon, iconSm, iconLg
}

struct FlamingoButton: View {
    let variant: FlamingoButtonVariant
    let size: FlamingoButtonSize
    let label: String
    let icon: Image?
    let iconPosition: IconPosition
    let disabled: Bool
    let action: () -> Void

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        variant: FlamingoButtonVariant = .primary,
        size: FlamingoButtonSize = .md,
        label: String,
        icon: Image? = nil,
        iconPosition: IconPosition = .start,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) {
        self.variant = variant
        self.size = size
        self.label = label
        self.icon = icon
        self.iconPosition = iconPosition
        self.disabled = disabled
        self.action = action
    }

    private var buttonColors: (bg: Color, text: Color, border: Color) {
        let colors = colorScheme == .dark ? theme.colors : ColorSchemeColors.light
        switch variant {
        case .primary: return (colors.primary, colors.onPrimary, .clear)
        case .secondary: return (colors.secondary, colors.onSecondary, .clear)
        case .tertiary: return (colors.tertiary, colors.onTertiary, .clear)
        case .outline: return (colors.surface, colors.onSurface, colors.outline)
        case .ghost: return (Color.clear, colors.onSurface, .clear)
        case .destructive: return (colors.error, colors.onError, .clear)
        }
    }

    private var sizeMetrics: (height: CGFloat, hPadding: CGFloat, font: Font, iconSize: CGFloat) {
        switch size {
        case .xs: return (32, 8, FlamingoTypography.labelSmall, 12)
        case .sm: return (40, 12, FlamingoTypography.labelMedium, 14)
        case .md: return (48, 16, FlamingoTypography.labelLarge, 16)
        case .lg: return (56, 20, FlamingoTypography.titleMedium, 18)
        case .xl: return (64, 24, FlamingoTypography.titleLarge, 20)
        case .icon: return (48, 16, FlamingoTypography.labelLarge, 20)
        case .iconSm: return (40, 12, FlamingoTypography.labelMedium, 16)
        case .iconLg: return (56, 20, FlamingoTypography.titleMedium, 24)
        }
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if iconPosition == .start { icon?.resizable().scaledToFit().frame(width: sizeMetrics.iconSize, height: sizeMetrics.iconSize) }
                Text(label)
                    .font(sizeMetrics.font)
                    .fontWeight(.medium)
                    .lineLimit(1)
                if iconPosition == .end { icon?.resizable().scaledToFit().frame(width: sizeMetrics.iconSize, height: sizeMetrics.iconSize) }
            }
            .frame(minHeight: sizeMetrics.height)
            .padding(.horizontal, size == .icon || size == .iconSm || size == .iconLg ? sizeMetrics.hPadding / 2 : sizeMetrics.hPadding)
            .frame(maxWidth: size == .icon || size == .iconSm || size == .iconLg ? sizeMetrics.height : .infinity)
        }
        .buttonStyle(FlamingoButtonStyle(
            bgColor: buttonColors.bg,
            textColor: buttonColors.text,
            borderColor: buttonColors.border,
            disabled: disabled,
            cornerRadius: theme.cornerRadius.md,
            pressScale: 0.98
        ))
        .disabled(disabled)
        .opacity(disabled ? 0.5 : 1.0)
    }
}

enum IconPosition { case start, end }

struct FlamingoButtonStyle: ButtonStyle {
    let bgColor: Color
    let textColor: Color
    let borderColor: Color
    let disabled: Bool
    let cornerRadius: CGFloat
    let pressScale: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundColor(textColor)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(bgColor.opacity(configuration.isPressed ? 0.8 : 1.0))
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius)
                    .stroke(borderColor, lineWidth: borderColor == .clear ? 0 : 2)
            )
            .clipShape(RoundedRectangle(cornerRadius: cornerRadius))
            .scaleEffect(configuration.isPressed ? pressScale : 1.0)
            .animation(FlamingoMotion.press, value: configuration.isPressed)
            .shadow(
                color: Color.black.opacity(configuration.isPressed ? 0.05 : 0.1),
                radius: configuration.isPressed ? 2 : 4,
                x: 0, y: configuration.isPressed ? 1 : 2
            )
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO CARD
// ═══════════════════════════════════════════════════════════════════════════════

enum FlamingoCardVariant { case elevated, outlined, filled, glass }

struct FlamingoCard<Content: View>: View {
    let variant: FlamingoCardVariant
    let content: Content
    let onTap: (() -> Void)?

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        variant: FlamingoCardVariant = .elevated,
        onTap: (() -> Void)? = nil,
        @ViewBuilder content: () -> Content
    ) {
        self.variant = variant
        self.onTap = onTap
        self.content = content()
    }

    private var cardColors: (bg: Color, border: Color, shadow: (radius: CGFloat, opacity: Double, x: CGFloat, y: CGFloat)) {
        let colors = colorScheme == .dark ? ColorSchemeColors.dark : ColorSchemeColors.light
        switch variant {
        case .elevated:
            return (colors.surface, .clear, FlamingoElevation.level3)
        case .outlined:
            return (colors.surface, colors.outline, FlamingoElevation.level0)
        case .filled:
            return (colors.surfaceVariant, .clear, FlamingoElevation.level1)
        case .glass:
            return (colors.surface.opacity(0.8), colors.outline.opacity(0.2), FlamingoElevation.level2)
        }
    }

    var body: some View {
        content
            .padding(FlamingoSpacing.space4)
            .background(cardColors.bg)
            .overlay(
                RoundedRectangle(cornerRadius: FlamingoCornerRadius.lg)
                    .stroke(cardColors.border, lineWidth: cardColors.border == .clear ? 0 : 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: FlamingoCornerRadius.lg))
            .shadow(
                color: Color.black.opacity(cardColors.shadow.opacity),
                radius: cardColors.shadow.radius,
                x: cardColors.shadow.x, y: cardColors.shadow.y
            )
            .onTapGesture { onTap?() }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS BADGE / CHIP
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoStatusBadge: View {
    let status: StatusColorPair
    let label: String
    let icon: String?
    let size: BadgeSize
    let showIcon: Bool
    let dotOnly: Bool

    @Environment(\.colorScheme) private var colorScheme

    init(
        status: StatusColorPair,
        label: String,
        icon: String? = nil,
        size: BadgeSize = .medium,
        showIcon: Bool = true,
        dotOnly: Bool = false
    ) {
        self.status = status
        self.label = label
        self.icon = icon
        self.size = size
        self.showIcon = showIcon
        self.dotOnly = dotOnly
    }

    private var metrics: (hPadding: CGFloat, vPadding: CGFloat, font: Font, iconSize: CGFloat, gap: CGFloat) {
        switch size {
        case .small: return (8, 4, FlamingoTypography.labelSmall, 10, 4)
        case .medium: return (12, 6, FlamingoTypography.labelMedium, 12, 6)
        case .large: return (16, 8, FlamingoTypography.labelLarge, 14, 8)
        }
    }

    var body: some View {
        let bgColor = status.bg(for: colorScheme)
        let textColor = status.text(for: colorScheme)

        if dotOnly {
            Circle()
                .fill(bgColor)
                .frame(
                    width: size == .small ? 8 : size == .medium ? 10 : 12,
                    height: size == .small ? 8 : size == .medium ? 10 : 12
                )
        } else {
            HStack(spacing: metrics.gap) {
                if showIcon, let icon = icon {
                    Text(icon).font(.system(size: metrics.iconSize))
                }
                Text(label)
                    .font(metrics.font)
                    .fontWeight(.medium)
            }
            .padding(.horizontal, metrics.hPadding)
            .padding(.vertical, metrics.vPadding)
            .background(bgColor)
            .foregroundColor(textColor)
            .clipShape(Capsule())
        }
    }
}

enum BadgeSize { case small, medium, large }

// ═══════════════════════════════════════════════════════════════════════════════
// PRICE TEXT (Tabular Numbers)
// ═══════════════════════════════════════════════════════════════════════════════

struct PriceText: View {
    let amount: Double
    let currency: String
    let size: PriceTextSize
    let color: Color
    let showSign: Bool

    init(
        amount: Double,
        currency: String = "DT",
        size: PriceTextSize = .medium,
        color: Color = Color.primary,
        showSign: Bool = false
    ) {
        self.amount = amount
        self.currency = currency
        self.size = size
        self.color = color
        self.showSign = showSign
    }

    private var font: Font {
        switch size {
        case .large: return FlamingoTypography.priceLarge
        case .medium: return FlamingoTypography.priceMedium
        case .small: return FlamingoTypography.priceSmall
        }
    }

    var body: some View {
        let formatted = String(format: "%.2f", amount)
        let display = showSign && amount >= 0 ? "+\(formatted)" : formatted
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(display)
                .font(font)
                .fontWeight(.semibold)
                .monospacedDigit()
                .foregroundColor(color)
            Text(currency)
                .font(font)
                .fontWeight(.regular)
                .foregroundColor(color.opacity(0.6))
        }
    }
}

enum PriceTextSize { case large, medium, small }

// ═══════════════════════════════════════════════════════════════════════════════
// TIMER TEXT (Tabular Numbers)
// ═══════════════════════════════════════════════════════════════════════════════

struct TimerText: View {
    let seconds: Int
    let size: TimerTextSize
    let showHours: Bool
    let urgentThreshold: Int
    let warningThreshold: Int

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        seconds: Int,
        size: TimerTextSize = .large,
        showHours: Bool = false,
        urgentThreshold: Int = 900,
        warningThreshold: Int = 600
    ) {
        self.seconds = seconds
        self.size = size
        self.showHours = showHours
        self.urgentThreshold = urgentThreshold
        self.warningThreshold = warningThreshold
    }

    private var font: Font {
        switch size {
        case .large: return FlamingoTypography.timerLarge
        case .medium: return FlamingoTypography.timerMedium
        }
    }

    private var color: Color {
        if seconds > urgentThreshold { return colorScheme == .dark ? theme.colors.error : ColorSchemeColors.light.error }
        if seconds > warningThreshold { return colorScheme == .dark ? theme.colors.warning : ColorSchemeColors.light.warning }
        return colorScheme == .dark ? theme.colors.onSurface : ColorSchemeColors.light.onSurface
    }

    var body: some View {
        let hours = seconds / 3600
        let minutes = (seconds % 3600) / 60
        let secs = seconds % 60

        let display = showHours && hours > 0
            ? String(format: "%02d:%02d:%02d", hours, minutes, secs)
            : String(format: "%02d:%02d", minutes, secs)

        Text(display)
            .font(font)
            .fontWeight(.semibold)
            .monospacedDigit()
            .foregroundColor(color)
    }
}

enum TimerTextSize { case large, medium }

// ═══════════════════════════════════════════════════════════════════════════════
// DISCOUNT CHIPS
// ═══════════════════════════════════════════════════════════════════════════════

struct DiscountChips: View {
    @Binding var selectedValue: Int
    let options: [Int]
    let size: DiscountChipSize

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        selectedValue: Binding<Int>,
        options: [Int] = DiscountChipColors.values,
        size: DiscountChipSize = .medium
    ) {
        self._selectedValue = selectedValue
        self.options = options
        self.size = size
    }

    private var metrics: (height: CGFloat, minWidth: CGFloat, font: Font, hPadding: CGFloat) {
        switch size {
        case .small: return (32, 44, FlamingoTypography.labelSmall, 8)
        case .medium: return (40, 48, FlamingoTypography.labelMedium, 12)
        case .large: return (48, 56, FlamingoTypography.labelLarge, 16)
        }
    }

    var body: some View {
        HStack(spacing: FlamingoSpacing.space2) {
            ForEach(options, id: \.self) { option in
                let selected = option == selectedValue
                let bgColor = DiscountChipColors.bg(for: colorScheme, selected: selected)
                let textColor = DiscountChipColors.text(for: colorScheme, selected: selected)

                Button(action: { selectedValue = option }) {
                    Text("\(option)%")
                        .font(metrics.font)
                        .fontWeight(.medium)
                        .frame(minWidth: metrics.minWidth, minHeight: metrics.height)
                        .padding(.horizontal, metrics.hPadding)
                }
                .buttonStyle(DiscountChipButtonStyle(
                    bgColor: bgColor,
                    textColor: textColor,
                    selected: selected,
                    cornerRadius: FlamingoCornerRadius.full
                ))
            }
        }
    }
}

struct DiscountChipButtonStyle: ButtonStyle {
    let bgColor: Color
    let textColor: Color
    let selected: Bool
    let cornerRadius: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundColor(textColor)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(bgColor.opacity(configuration.isPressed ? 0.8 : 1.0))
            .clipShape(Capsule())
            .scaleEffect(configuration.isPressed ? 0.97 : 1.0)
            .animation(FlamingoMotion.press, value: configuration.isPressed)
            .shadow(
                color: selected ? Color.black.opacity(0.15) : Color.clear,
                radius: selected ? 4 : 0,
                x: 0, y: 2
            )
    }
}

enum DiscountChipSize { case small, medium, large }

// ═══════════════════════════════════════════════════════════════════════════════
// TABLE TILE
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoTableTile: View {
    let tableLabel: String
    let status: StatusColorPair
    let covers: Int
    let orderTotal: Double
    let onTap: (() -> Void)?

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        tableLabel: String,
        status: StatusColorPair,
        covers: Int = 0,
        orderTotal: Double = 0,
        onTap: (() -> Void)? = nil
    ) {
        self.tableLabel = tableLabel
        self.status = status
        self.covers = covers
        self.orderTotal = orderTotal
        self.onTap = onTap
    }

    var body: some View {
        let bgColor = status.bg(for: colorScheme)
        let textColor = status.text(for: colorScheme)

        Button(action: { onTap?() }) {
            VStack(spacing: FlamingoSpacing.space2) {
                Text(tableLabel)
                    .font(FlamingoTypography.headlineSmall)
                    .foregroundColor(textColor)
                    .multilineTextAlignment(.center)

                FlamingoStatusBadge(
                    status: status,
                    label: statusLabel,
                    size: .medium,
                    showIcon: true
                )

                if covers > 0 || orderTotal > 0 {
                    HStack {
                        if covers > 0 {
                            Text("\(covers) couverts")
                                .font(FlamingoTypography.bodyMedium)
                                .foregroundColor(textColor.opacity(0.8))
                        }
                        Spacer()
                        if orderTotal > 0 {
                            PriceText(amount: orderTotal, size: .medium, color: textColor)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(FlamingoSpacing.space4)
            .background(bgColor)
            .clipShape(RoundedRectangle(cornerRadius: FlamingoCornerRadius.lg))
            .contentShape(Rectangle())
        }
        .buttonStyle(PlainButtonStyle())
    }

    private var statusLabel: String {
        switch status {
        case _ where status == StatusColorPair.tableFree: return "Libre"
        case _ where status == StatusColorPair.tableOccupied: return "Occupée"
        case _ where status == StatusColorPair.tableToPay: return "À encaisser"
        case _ where status == StatusColorPair.tableReserved: return "Réservée"
        case _ where status == StatusColorPair.tableCleaning: return "Nettoyage"
        default: return "Inconnu"
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// KITCHEN TICKET CARD
// ═══════════════════════════════════════════════════════════════════════════════

struct KitchenTicketCard: View {
    let orderId: String
    let tableLabel: String
    let status: StatusColorPair
    let elapsedMinutes: Int
    let items: [String]
    let onTap: (() -> Void)?
    let urgentThreshold: Int
    let warningThreshold: Int

    @Environment(\.flamingoTheme) private var theme
    @Environment(\.colorScheme) private var colorScheme

    init(
        orderId: String,
        tableLabel: String,
        status: StatusColorPair,
        elapsedMinutes: Int,
        items: [String],
        onTap: (() -> Void)? = nil,
        urgentThreshold: Int = 900,
        warningThreshold: Int = 600
    ) {
        self.orderId = orderId
        self.tableLabel = tableLabel
        self.status = status
        self.elapsedMinutes = elapsedMinutes
        self.items = items
        self.onTap = onTap
        self.urgentThreshold = urgentThreshold
        self.warningThreshold = warningThreshold
    }

    var body: some View {
        let seconds = elapsedMinutes * 60
        let isUrgent = seconds > urgentThreshold
        let isWarning = seconds > warningThreshold

        let bgColor = isUrgent
            ? (colorScheme == .dark ? theme.colors.errorContainer : ColorSchemeColors.light.errorContainer)
            : status.bg(for: colorScheme)
        let textColor = isUrgent
            ? (colorScheme == .dark ? theme.colors.onErrorContainer : ColorSchemeColors.light.onErrorContainer)
            : status.text(for: colorScheme)

        Button(action: { onTap?() }) {
            VStack(alignment: .leading, spacing: FlamingoSpacing.space3) {
                // Header
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Table \(tableLabel)")
                            .font(FlamingoTypography.titleLarge)
                            .foregroundColor(textColor)
                        Text("Commande #\(String(orderId.prefix(8)))")
                            .font(FlamingoTypography.bodySmall)
                            .foregroundColor(textColor.opacity(0.7))
                    }
                    Spacer()
                    TimerText(
                        seconds: seconds,
                        size: .large,
                        urgentThreshold: urgentThreshold,
                        warningThreshold: warningThreshold
                    )
                }

                // Status
                FlamingoStatusBadge(
                    status: status,
                    label: statusLabel,
                    size: .medium,
                    showIcon: true
                )

                // Items
                VStack(alignment: .leading, spacing: FlamingoSpacing.space1) {
                    ForEach(items, id: \.self) { item in
                        HStack {
                            Text("•")
                                .foregroundColor(textColor.opacity(0.5))
                            Text(item)
                                .font(FlamingoTypography.bodyMedium)
                                .foregroundColor(textColor)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(FlamingoSpacing.space4)
            .background(bgColor)
            .clipShape(RoundedRectangle(cornerRadius: FlamingoCornerRadius.lg))
            .shadow(
                color: Color.black.opacity(0.1),
                radius: 4, x: 0, y: 2
            )
        }
        .buttonStyle(PlainButtonStyle())
    }

    private var statusLabel: String {
        switch status {
        case _ where status == StatusColorPair.kitchenPending: return "En attente"
        case _ where status == StatusColorPair.kitchenPreparing: return "En préparation"
        case _ where status == StatusColorPair.kitchenReady: return "Prête"
        case _ where status == StatusColorPair.kitchenServed: return "Servie"
        case _ where status == StatusColorPair.kitchenCancelled: return "Annulée"
        default: return "Inconnu"
        }
    }
}