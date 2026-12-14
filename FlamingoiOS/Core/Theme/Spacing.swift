//
//  Spacing.swift
//  Flamingo UI Design System — iOS
//
//  Centralized spacing, shape, elevation, and motion tokens.
//  8pt base grid (4, 8, 12, 16, 20, 24, 32, 40, 48, 64)
//

import SwiftUI

// ═══════════════════════════════════════════════════════════════════════════════
// SPACING TOKENS (8pt base grid)
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoSpacing {
    static let space0: CGFloat  = 0
    static let space1: CGFloat  = 4
    static let space2: CGFloat  = 8
    static let space3: CGFloat  = 12
    static let space4: CGFloat  = 16
    static let space5: CGFloat  = 20
    static let space6: CGFloat  = 24
    static let space8: CGFloat  = 32
    static let space10: CGFloat = 40
    static let space12: CGFloat = 48
    static let space16: CGFloat = 64
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHAPE / CORNER RADIUS TOKENS
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoCornerRadius {
    static let none: CGFloat = 0
    static let sm: CGFloat = 4
    static let md: CGFloat = 8
    static let lg: CGFloat = 12
    static let xl: CGFloat = 16
    static let xxl: CGFloat = 24
    static let full: CGFloat = 9999
}

// ═══════════════════════════════════════════════════════════════════════════════
// ELEVATION / SHADOW TOKENS
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoElevation {
    static let level0 = (radius: CGFloat(0), opacity: 0.0, x: CGFloat(0), y: CGFloat(0))
    static let level1 = (radius: CGFloat(2), opacity: 0.08, x: CGFloat(0), y: CGFloat(1))
    static let level2 = (radius: CGFloat(8), opacity: 0.10, x: CGFloat(0), y: CGFloat(4))
    static let level3 = (radius: CGFloat(24), opacity: 0.12, x: CGFloat(0), y: CGFloat(8))
    static let level4 = (radius: CGFloat(48), opacity: 0.15, x: CGFloat(0), y: CGFloat(16))
    static let level5 = (radius: CGFloat(64), opacity: 0.18, x: CGFloat(0), y: CGFloat(24))
}

// ═══════════════════════════════════════════════════════════════════════════════
// MOTION TOKENS
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoMotion {
    // Durations (milliseconds)
    static let instant: Double = 0
    static let fast: Double = 0.100
    static let normal: Double = 0.150
    static let slow: Double = 0.250
    static let slower: Double = 0.350

    // Easing curves (as SwiftUI Animation curves)
    static let standard = Animation.timingCurve(0.16, 1.0, 0.3, 1.0)
    static let emphasized = Animation.timingCurve(0.2, 0.0, 0.0, 1.0)
    static let decelerated = Animation.timingCurve(0.0, 0.0, 0.2, 1.0)
    static let accelerated = Animation.timingCurve(0.4, 0.0, 1.0, 1.0)

    // Pre-built animations
    static let enter = Animation.spring(response: 0.3, dampingFraction: 0.8)
    static let exit = Animation.easeOut(duration: 0.15)
    static let press = Animation.easeOut(duration: 0.08)
    static let release = Animation.spring(response: 0.2, dampingFraction: 0.7)
}

// ═══════════════════════════════════════════════════════════════════════════════
// TOUCH TARGET TOKENS
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoTouchTarget {
    static let min: CGFloat = 44      // iOS HIG minimum
    static let comfortable: CGFloat = 56  // Comfortable for primary actions
}

// ═══════════════════════════════════════════════════════════════════════════════
// Z-INDEX TOKENS
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoZIndex {
    static let base: Double = 0
    static let dropdown: Double = 1000
    static let sticky: Double = 1100
    static let modal: Double = 1300
    static let popover: Double = 1400
    static let tooltip: Double = 1500
    static let toast: Double = 1600
}

// ═══════════════════════════════════════════════════════════════════════════════
// BREAKPOINT TOKENS (for adaptive layouts)
// ═══════════════════════════════════════════════════════════════════════════════

struct FlamingoBreakpoint {
    static let sm: CGFloat = 640
    static let md: CGFloat = 768
    static let lg: CGFloat = 1024
    static let xl: CGFloat = 1280
    static let xxl: CGFloat = 1536

    static func isCompact(_ width: CGFloat) -> Bool { width < md }
    static func isRegular(_ width: CGFloat) -> Bool { width >= md && width < lg }
    static func isLarge(_ width: CGFloat) -> Bool { width >= lg }
}

// ═══════════════════════════════════════════════════════════════════════════════
// VIEW EXTENSIONS FOR CONVENIENCE
// ═══════════════════════════════════════════════════════════════════════════════

extension View {
    // Spacing
    func padding(_ token: FlamingoSpacing.Type, _ value: CGFloat) -> some View {
        self.padding(value)
    }

    func padding(_ edges: Edge.Set = .all, _ spacing: CGFloat) -> some View {
        self.padding(edges, Optional(spacing))
    }

    // Corner Radius
    func cornerRadius(_ radius: CGFloat) -> some View {
        self.clipShape(RoundedRectangle(cornerRadius: radius))
    }

    func flamingoCornerRadius(_ token: FlamingoCornerRadius.Type, _ radius: CGFloat) -> some View {
        self.cornerRadius(radius)
    }

    // Shadow
    func flamingoShadow(_ level: (radius: CGFloat, opacity: Double, x: CGFloat, y: CGFloat)) -> some View {
        self.shadow(color: Color.black.opacity(level.opacity), radius: level.radius, x: level.x, y: level.y)
    }

    // Touch Target
    func touchTarget(_ minSize: CGFloat = FlamingoTouchTarget.min) -> some View {
        self.frame(minWidth: minSize, minHeight: minSize)
            .contentShape(Rectangle())
    }

    // Animation
    func flamingoAnimation(_ animation: Animation = FlamingoMotion.standard) -> some View {
        self.animation(animation, value: UUID())
    }
}