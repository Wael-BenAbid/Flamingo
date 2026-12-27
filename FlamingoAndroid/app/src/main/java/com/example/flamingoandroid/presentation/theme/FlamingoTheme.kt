package com.example.flamingoandroid.presentation.theme

import android.content.Context
import android.util.TypedValue
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.flamingoandroid.R
import androidx.compose.material3.Shapes
import androidx.compose.foundation.shape.RoundedCornerShape

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO UI DESIGN TOKENS — Centralized Design System
// ═══════════════════════════════════════════════════════════════════════════════

// ── Colours ───────────────────────────────────────────────────────────────────
/**
 * One source for XML and Compose screens: res/values(-night)/colors.xml plus the
 * accent of the current activity. Read inside a composable, a colour follows the
 * theme. "Fill" colours carry white text; the others are for text and icons.
 */
object FlamingoColors {
    private var values by mutableStateOf<Map<Int, Color>>(emptyMap())

    private val resources = listOf(
        R.color.background, R.color.surface, R.color.surfaceVariant, R.color.surfaceElevated,
        R.color.text_primary, R.color.text_secondary, R.color.outline, R.color.outlineVariant,
        R.color.success, R.color.success_soft, R.color.success_fill,
        R.color.warning, R.color.warning_soft, R.color.warning_fill,
        R.color.error, R.color.error_soft, R.color.error_fill,
        R.color.info, R.color.info_soft, R.color.neutral_fill,
    )
    private val attributes = listOf(R.attr.accentFill, R.attr.accentInk, R.attr.accentSoft, R.attr.accentBright)

    fun load(context: Context) {
        val typed = TypedValue()
        values = resources.associateWith { Color(ContextCompat.getColor(context, it)) } +
            attributes.associateWith {
                context.theme.resolveAttribute(it, typed, true)
                Color(ContextCompat.getColor(context, typed.resourceId))
            }
    }

    private fun of(id: Int) = values[id] ?: Color.Unspecified

    val Background get() = of(R.color.background)
    val Card get() = of(R.color.surface)
    val Muted get() = of(R.color.surfaceVariant)
    val Raised get() = of(R.color.surfaceElevated)
    val Ink get() = of(R.color.text_primary)
    val InkSoft get() = of(R.color.text_secondary)
    val Line get() = of(R.color.outlineVariant)
    val LineStrong get() = of(R.color.outline)

    val AccentFill get() = of(R.attr.accentFill)
    val AccentInk get() = of(R.attr.accentInk)
    val AccentSoft get() = of(R.attr.accentSoft)
    val AccentBright get() = of(R.attr.accentBright)

    val Success get() = of(R.color.success)
    val SuccessSoft get() = of(R.color.success_soft)
    val SuccessFill get() = of(R.color.success_fill)
    val Warning get() = of(R.color.warning)
    val WarningSoft get() = of(R.color.warning_soft)
    val WarningFill get() = of(R.color.warning_fill)
    val Error get() = of(R.color.error)
    val ErrorSoft get() = of(R.color.error_soft)
    val ErrorFill get() = of(R.color.error_fill)
    val Info get() = of(R.color.info)
    val InfoSoft get() = of(R.color.info_soft)
    val NeutralFill get() = of(R.color.neutral_fill)
}

private fun colorScheme(): ColorScheme = with(FlamingoColors) {
    lightColorScheme(
        primary = AccentFill, onPrimary = Color.White,
        primaryContainer = AccentSoft, onPrimaryContainer = AccentInk,
        secondary = AccentInk, onSecondary = Card,
        secondaryContainer = AccentSoft, onSecondaryContainer = AccentInk,
        tertiary = Success, onTertiary = Card,
        tertiaryContainer = SuccessSoft, onTertiaryContainer = Success,
        error = Error, onError = Card, errorContainer = ErrorSoft, onErrorContainer = Error,
        background = Background, onBackground = Ink,
        // No tonal tint: raised surfaces keep their colour instead of turning grey.
        surface = Card, surfaceTint = Card, onSurface = Ink,
        surfaceVariant = Muted, onSurfaceVariant = InkSoft,
        surfaceBright = Card, surfaceDim = Muted,
        surfaceContainerLowest = Card, surfaceContainerLow = Card, surfaceContainer = Card,
        surfaceContainerHigh = Raised, surfaceContainerHighest = Muted,
        outline = LineStrong, outlineVariant = Line,
        inverseSurface = Ink, inverseOnSurface = Card, inversePrimary = AccentBright,
    )
}

// ── Typography Tokens ─────────────────────────────────────────────────────────
private val FlamingoFontFamily = FontFamily(
    Font(R.font.gabarito_regular, FontWeight.Normal),
    Font(R.font.gabarito_medium, FontWeight.Medium),
    Font(R.font.gabarito_semibold, FontWeight.SemiBold),
    Font(R.font.gabarito_bold, FontWeight.Bold),
)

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

// ── Shape Tokens ──────────────────────────────────────────────────────────────
private val FlamingoShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun FlamingoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = colorScheme(),
        typography = FlamingoTypography,
        shapes = FlamingoShapes,
        content = content,
    )
}
