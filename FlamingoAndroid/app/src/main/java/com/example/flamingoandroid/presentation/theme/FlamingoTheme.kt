package com.example.flamingoandroid.presentation.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.Shapes
import androidx.compose.foundation.shape.CornerSize
import androidx.compose.foundation.shape.RoundedCornerShape

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO UI DESIGN TOKENS — Centralized Design System
// ═══════════════════════════════════════════════════════════════════════════════

// ── Color Tokens ──────────────────────────────────────────────────────────────
object FlamingoColors {
    // Brand Colors
    val FlamingoRose        = Color(0xFFE98C91)
    val FlamingoRoseDark    = Color(0xFFB4505A)
    val FlamingoRoseLight   = Color(0xFFFBE9EA)
    /** The only coral that carries white text (4.57:1). */
    val CoralStrong         = Color(0xFFCC4753)
    val Navy                = Color(0xFF192F4D)
    val NavyLight           = Color(0xFF2D4262)
    val GoldSun             = Color(0xFFE0A33A)
    val GoldLight           = Color(0xFFFBF1DC)
    val SandWarm            = Color(0xFFF7F4EF)
    val SandDark            = Color(0xFFF1EDE6)

    // Semantic - Light
    val Success             = Color(0xFF1E7A60)
    val SuccessLight        = Color(0xFFDDF3EC)
    val SuccessDark         = Color(0xFF0F4536)
    val Warning             = Color(0xFF9A6A12)
    val WarningLight        = Color(0xFFFBF1DC)
    val WarningDark         = Color(0xFF5C3E08)
    val ErrorRed            = Color(0xFFB4413A)
    val ErrorLight          = Color(0xFFF8E1DF)
    val ErrorDark           = Color(0xFF5E1F1A)

    val SurfaceWhite        = Color(0xFFFFFFFF)
    val SurfaceTinted       = Color(0xFFF1EDE6)
    val NavyText            = Color(0xFF192F4D)
    val SlateText           = Color(0xFF5E6E82)
    val RoseBorder          = Color(0xFFE6E0D6)

    // Semantic - Dark
    val DarkBackground      = Color(0xFF10213A)
    val DarkSurface         = Color(0xFF192F4D)
    val DarkSurfaceVariant  = Color(0xFF243A5A)
    val DarkOutline         = Color(0xFF34507A)
    val PearlWhite          = Color(0xFFF7F4EF)
    val MistGray            = Color(0xFFA9B6C6)
    val NavyMedium          = Color(0xFF3C5A85)
}

// ── Light Color Scheme ────────────────────────────────────────────────────────
private val FlamingoLightColors: ColorScheme = lightColorScheme(
    // Navy carries actions and emphasis; coral is the accent; green is success.
    primary                 = FlamingoColors.Navy,
    onPrimary               = Color.White,
    primaryContainer        = Color(0xFFE4E9F0),
    onPrimaryContainer      = Color(0xFF10213A),

    secondary               = FlamingoColors.FlamingoRoseDark,
    onSecondary             = Color.White,
    secondaryContainer      = FlamingoColors.FlamingoRoseLight,
    onSecondaryContainer    = Color(0xFF5C1F26),

    tertiary                = FlamingoColors.Success,
    onTertiary              = Color.White,
    tertiaryContainer       = FlamingoColors.SuccessLight,
    onTertiaryContainer     = FlamingoColors.SuccessDark,

    error                   = FlamingoColors.ErrorRed,
    onError                 = Color.White,
    errorContainer          = FlamingoColors.ErrorLight,
    onErrorContainer        = FlamingoColors.ErrorDark,

    background              = FlamingoColors.SandWarm,
    onBackground            = FlamingoColors.NavyText,

    surface                 = FlamingoColors.SurfaceWhite,
    // No tonal tint: raised surfaces stay white instead of turning grey.
    surfaceTint             = FlamingoColors.SurfaceWhite,
    onSurface               = FlamingoColors.NavyText,
    surfaceVariant          = FlamingoColors.SurfaceTinted,
    onSurfaceVariant        = FlamingoColors.SlateText,

    outline                 = Color(0xFFCFC6B8),
    outlineVariant          = FlamingoColors.RoseBorder,

    inverseSurface          = FlamingoColors.Navy,
    inverseOnSurface        = Color.White,
    inversePrimary          = FlamingoColors.FlamingoRose,
)

// ── Dark Color Scheme ─────────────────────────────────────────────────────────
private val FlamingoDarkColors: ColorScheme = darkColorScheme(
    primary                 = FlamingoColors.FlamingoRose,
    onPrimary               = FlamingoColors.Navy,
    primaryContainer        = Color(0xFF5C1F26),
    onPrimaryContainer      = FlamingoColors.FlamingoRoseLight,

    secondary               = FlamingoColors.NavyMedium,
    onSecondary             = Color.White,
    secondaryContainer      = FlamingoColors.Navy,
    onSecondaryContainer    = FlamingoColors.NavyLight,

    tertiary                = FlamingoColors.GoldSun,
    onTertiary              = Color(0xFF1A1000),
    tertiaryContainer       = Color(0xFF3D2E00),
    onTertiaryContainer     = FlamingoColors.GoldLight,

    error                   = FlamingoColors.ErrorRed,
    onError                 = Color.White,
    errorContainer          = FlamingoColors.ErrorDark,
    onErrorContainer        = FlamingoColors.ErrorRed,

    background              = FlamingoColors.DarkBackground,
    onBackground            = FlamingoColors.PearlWhite,

    surface                 = FlamingoColors.DarkSurface,
    onSurface               = FlamingoColors.PearlWhite,
    surfaceVariant          = FlamingoColors.DarkSurfaceVariant,
    onSurfaceVariant        = FlamingoColors.MistGray,

    outline                 = FlamingoColors.DarkOutline,
    outlineVariant          = Color(0xFF1E3A54),

    inverseSurface          = FlamingoColors.PearlWhite,
    inverseOnSurface        = FlamingoColors.DarkBackground,
    inversePrimary          = FlamingoColors.FlamingoRoseDark,
)

// ── Typography Tokens ─────────────────────────────────────────────────────────
private val FlamingoFontFamily = FontFamily.Default
private val FlamingoFontFamilyMono = FontFamily.Monospace

private val FlamingoTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 57.sp,
        lineHeight = 63.84.sp,
        letterSpacing = -0.25.sp
    ),
    displayMedium = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 45.sp,
        lineHeight = 52.2.sp
    ),
    displaySmall = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 36.sp,
        lineHeight = 43.92.sp
    ),
    headlineLarge = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 32.sp,
        lineHeight = 40.sp
    ),
    headlineMedium = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 36.12.sp
    ),
    headlineSmall = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 31.92.sp
    ),
    titleLarge = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 22.sp,
        lineHeight = 27.94.sp
    ),
    titleMedium = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 24.sp
    ),
    titleSmall = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.02.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.02.sp
    ),
    bodySmall = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelLarge = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.02.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelSmall = TextStyle(
        fontFamily = FlamingoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 16.5.sp
    ),
)

// ── Custom Text Styles for POS (Tabular Numbers) ──────────────────────────────
object FlamingoTextStyles {
    val PriceLarge = TextStyle(
        fontFamily = FlamingoFontFamilyMono,
        fontWeight = FontWeight.SemiBold,
        fontSize = 32.sp,
        lineHeight = 38.4.sp,
        // Note: tabular-nums requires platform-specific implementation
    )
    val PriceMedium = TextStyle(
        fontFamily = FlamingoFontFamilyMono,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 30.sp
    )
    val PriceSmall = TextStyle(
        fontFamily = FlamingoFontFamilyMono,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 22.4.sp
    )
    val TimerLarge = TextStyle(
        fontFamily = FlamingoFontFamilyMono,
        fontWeight = FontWeight.SemiBold,
        fontSize = 48.sp,
        lineHeight = 52.8.sp
    )
    val TimerMedium = TextStyle(
        fontFamily = FlamingoFontFamilyMono,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 33.6.sp
    )
}

// ── Shape Tokens ──────────────────────────────────────────────────────────────
private val FlamingoShapes = Shapes(
    extraSmall = RoundedCornerShape(0.dp),
    small = RoundedCornerShape(4.dp),
    medium = RoundedCornerShape(8.dp),
    large = RoundedCornerShape(12.dp),
    extraLarge = RoundedCornerShape(16.dp),
)

// ── Spacing Tokens ────────────────────────────────────────────────────────────
object FlamingoSpacing {
    val Space0  = 0.dp
    val Space1  = 4.dp
    val Space2  = 8.dp
    val Space3  = 12.dp
    val Space4  = 16.dp
    val Space5  = 20.dp
    val Space6  = 24.dp
    val Space8  = 32.dp
    val Space10 = 40.dp
    val Space12 = 48.dp
    val Space16 = 64.dp
}

// ── Elevation/Shadow Tokens ───────────────────────────────────────────────────
object FlamingoElevation {
    val Level0 = 0.dp
    val Level1 = 1.dp
    val Level2 = 3.dp
    val Level3 = 6.dp
    val Level4 = 8.dp
    val Level5 = 12.dp
}

// ── Motion Tokens ─────────────────────────────────────────────────────────────
object FlamingoMotion {
    val DurationInstant  = 0
    val DurationFast     = 100
    val DurationNormal   = 150
    val DurationSlow     = 250
    val DurationSlower   = 350

    val EasingStandard      = "cubic-bezier(0.16, 1, 0.3, 1)"
    val EasingEmphasized    = "cubic-bezier(0.2, 0, 0, 1)"
    val EasingDecelerated   = "cubic-bezier(0, 0, 0.2, 1)"
    val EasingAccelerated   = "cubic-bezier(0.4, 0, 1, 1)"
}

// ── Touch Target Tokens ───────────────────────────────────────────────────────
object FlamingoTouchTargets {
    val Min = 48.dp
    val Comfortable = 56.dp
}

// ── Status Color Tokens ───────────────────────────────────────────────────────
object FlamingoStatusColors {
    // Table Status
    data class StatusPair(
        val lightBg: Color, val lightText: Color,
        val darkBg: Color, val darkText: Color
    )
    val TableFree       = StatusPair(FlamingoColors.SuccessLight, FlamingoColors.Success, FlamingoColors.SuccessDark, FlamingoColors.Success)
    val TableOccupied   = StatusPair(FlamingoColors.FlamingoRoseLight, FlamingoColors.FlamingoRose, Color(0xFF5C0020), FlamingoColors.FlamingoRoseLight)
    val TableToPay      = StatusPair(FlamingoColors.WarningLight, FlamingoColors.Warning, FlamingoColors.WarningDark, FlamingoColors.Warning)
    val TableReserved   = StatusPair(FlamingoColors.NavyLight, FlamingoColors.Navy, FlamingoColors.Navy, FlamingoColors.NavyLight)
    val TableCleaning   = StatusPair(FlamingoColors.SurfaceTinted, FlamingoColors.SlateText, FlamingoColors.DarkSurfaceVariant, FlamingoColors.MistGray)

    // Kitchen Status
    val KitchenPending    = StatusPair(FlamingoColors.WarningLight, FlamingoColors.Warning, FlamingoColors.WarningDark, FlamingoColors.Warning)
    val KitchenPreparing  = StatusPair(FlamingoColors.FlamingoRoseLight, FlamingoColors.FlamingoRose, Color(0xFF5C0020), FlamingoColors.FlamingoRoseLight)
    val KitchenReady      = StatusPair(FlamingoColors.SuccessLight, FlamingoColors.Success, FlamingoColors.SuccessDark, FlamingoColors.Success)
    val KitchenServed     = StatusPair(FlamingoColors.NavyLight, FlamingoColors.Navy, FlamingoColors.Navy, FlamingoColors.NavyLight)
    val KitchenCancelled  = StatusPair(FlamingoColors.ErrorLight, FlamingoColors.ErrorRed, FlamingoColors.ErrorDark, FlamingoColors.ErrorRed)

    // Inventory Status
    val InventoryOk       = StatusPair(FlamingoColors.SuccessLight, FlamingoColors.Success, FlamingoColors.SuccessDark, FlamingoColors.Success)
    val InventoryLow      = StatusPair(FlamingoColors.WarningLight, FlamingoColors.Warning, FlamingoColors.WarningDark, FlamingoColors.Warning)
    val InventoryCritical = StatusPair(FlamingoColors.ErrorLight, FlamingoColors.ErrorRed, FlamingoColors.ErrorDark, FlamingoColors.ErrorRed)
}

// ── Discount Chip Tokens ──────────────────────────────────────────────────────
object FlamingoDiscountChips {
    val Values = listOf(0, 5, 10, 15, 20)
    val SelectedLightBg = FlamingoColors.GoldSun
    val SelectedLightText = Color(0xFF1A1000)
    val UnselectedLightBg = FlamingoColors.GoldLight
    val UnselectedLightText = Color(0xFF2D2200)
    val SelectedDarkBg = FlamingoColors.GoldSun
    val SelectedDarkText = Color(0xFF1A1000)
    val UnselectedDarkBg = Color(0xFF3D2E00)
    val UnselectedDarkText = FlamingoColors.GoldLight
}

// ── Z-Index Tokens ────────────────────────────────────────────────────────────
object FlamingoZIndex {
    val Base = 0
    val Dropdown = 1000
    val Sticky = 1100
    val Modal = 1300
    val Popover = 1400
    val Tooltip = 1500
    val Toast = 1600
}

// ── Breakpoint Tokens ─────────────────────────────────────────────────────────
object FlamingoBreakpoints {
    val Sm = 640
    val Md = 768
    val Lg = 1024
    val Xl = 1280
    val Xxl = 1536
}

// ═══════════════════════════════════════════════════════════════════════════════
// THEME COMPOSABLE
// ═══════════════════════════════════════════════════════════════════════════════

@Composable
fun FlamingoTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) FlamingoDarkColors else FlamingoLightColors

    MaterialTheme(
        colorScheme = colorScheme,
        typography = FlamingoTypography,
        shapes = FlamingoShapes,
        content = content,
    )
}