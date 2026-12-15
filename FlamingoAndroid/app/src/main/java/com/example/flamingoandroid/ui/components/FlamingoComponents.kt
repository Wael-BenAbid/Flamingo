package com.example.flamingoandroid.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.flamingoandroid.presentation.theme.FlamingoDiscountChips
import com.example.flamingoandroid.presentation.theme.FlamingoElevation
import com.example.flamingoandroid.presentation.theme.FlamingoSpacing
import com.example.flamingoandroid.presentation.theme.FlamingoStatusColors
import com.example.flamingoandroid.presentation.theme.FlamingoTextStyles
import com.example.flamingoandroid.presentation.theme.FlamingoTouchTargets
import java.util.Locale

/** Vrai si le thème Material courant est sombre (fond peu lumineux). */
@Composable
private fun isDarkTheme(): Boolean = MaterialTheme.colorScheme.background.luminance() < 0.5f

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO BUTTON
// ═══════════════════════════════════════════════════════════════════════════════

enum class FlamingoButtonVariant {
    Primary, Secondary, Tertiary, Outline, Ghost, Destructive
}

enum class FlamingoButtonSize { XS, SM, Default, LG, XL, Icon, IconSM, IconLG }
enum class IconPosition { Start, End }

private data class ButtonMetrics(val minHeight: Dp, val horizontalPadding: Dp, val textStyle: TextStyle)

@Composable
fun FlamingoButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: FlamingoButtonVariant = FlamingoButtonVariant.Primary,
    enabled: Boolean = true,
    label: String,
    icon: (@Composable () -> Unit)? = null,
    iconPosition: IconPosition = IconPosition.Start,
    size: FlamingoButtonSize = FlamingoButtonSize.Default,
) {
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val (containerColor, contentColor) = when (variant) {
        FlamingoButtonVariant.Primary -> colors.primary to colors.onPrimary
        FlamingoButtonVariant.Secondary -> colors.secondary to colors.onSecondary
        FlamingoButtonVariant.Tertiary -> colors.tertiary to colors.onTertiary
        FlamingoButtonVariant.Outline -> colors.surface to colors.onSurface
        FlamingoButtonVariant.Ghost -> Color.Transparent to colors.onSurface
        FlamingoButtonVariant.Destructive -> colors.error to colors.onError
    }

    val metrics = when (size) {
        FlamingoButtonSize.XS -> ButtonMetrics(FlamingoTouchTargets.Min, FlamingoSpacing.Space2, typography.labelSmall)
        FlamingoButtonSize.SM -> ButtonMetrics(FlamingoTouchTargets.Min, FlamingoSpacing.Space3, typography.labelMedium)
        FlamingoButtonSize.Default -> ButtonMetrics(FlamingoTouchTargets.Min, FlamingoSpacing.Space4, typography.labelLarge)
        FlamingoButtonSize.LG -> ButtonMetrics(FlamingoTouchTargets.Comfortable, FlamingoSpacing.Space5, typography.titleMedium)
        FlamingoButtonSize.XL -> ButtonMetrics(FlamingoTouchTargets.Comfortable, FlamingoSpacing.Space6, typography.titleLarge)
        FlamingoButtonSize.Icon -> ButtonMetrics(FlamingoTouchTargets.Min, FlamingoSpacing.Space3, typography.labelLarge)
        FlamingoButtonSize.IconSM -> ButtonMetrics(FlamingoTouchTargets.Min, FlamingoSpacing.Space2, typography.labelMedium)
        FlamingoButtonSize.IconLG -> ButtonMetrics(FlamingoTouchTargets.Comfortable, FlamingoSpacing.Space4, typography.titleMedium)
    }
    val isIconButton = size == FlamingoButtonSize.Icon || size == FlamingoButtonSize.IconSM || size == FlamingoButtonSize.IconLG

    val buttonColors = ButtonDefaults.buttonColors(
        containerColor = containerColor,
        contentColor = contentColor,
        disabledContainerColor = containerColor.copy(alpha = 0.38f),
        disabledContentColor = contentColor.copy(alpha = 0.38f),
    )

    Button(
        onClick = onClick,
        modifier = modifier
            .then(if (isIconButton) Modifier.size(metrics.minHeight) else Modifier.fillMaxWidth())
            .heightIn(min = metrics.minHeight),
        enabled = enabled,
        colors = buttonColors,
        shape = MaterialTheme.shapes.medium,
        contentPadding = PaddingValues(horizontal = if (isIconButton) 0.dp else metrics.horizontalPadding),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(FlamingoSpacing.Space2, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (iconPosition == IconPosition.Start) icon?.invoke()
            if (label.isNotEmpty()) {
                Text(
                    text = label,
                    style = metrics.textStyle,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (iconPosition == IconPosition.End) icon?.invoke()
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// FLAMINGO CARD
// ═══════════════════════════════════════════════════════════════════════════════

enum class FlamingoCardVariant { Elevated, Outlined, Filled, Glass }

private data class CardStyle(val container: Color, val border: Color?, val elevation: Dp)

@Composable
fun FlamingoCard(
    modifier: Modifier = Modifier,
    variant: FlamingoCardVariant = FlamingoCardVariant.Elevated,
    elevation: Dp = FlamingoElevation.Level3,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val style = when (variant) {
        FlamingoCardVariant.Elevated -> CardStyle(colors.surface, null, elevation)
        FlamingoCardVariant.Outlined -> CardStyle(colors.surface, colors.outline, FlamingoElevation.Level0)
        FlamingoCardVariant.Filled -> CardStyle(colors.surfaceVariant, null, FlamingoElevation.Level1)
        FlamingoCardVariant.Glass -> CardStyle(colors.surface.copy(alpha = 0.8f), colors.outline.copy(alpha = 0.2f), FlamingoElevation.Level2)
    }
    val shape = MaterialTheme.shapes.large

    Card(
        modifier = modifier
            .clip(shape)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        shape = shape,
        colors = CardDefaults.cardColors(
            containerColor = style.container,
            contentColor = colors.onSurface,
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = style.elevation),
        border = style.border?.let { BorderStroke(1.dp, it) },
    ) {
        content()
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS CHIP / BADGE
// ═══════════════════════════════════════════════════════════════════════════════

enum class StatusChipSize { Small, Medium, Large }

private data class ChipMetrics(
    val horizontalPadding: Dp,
    val verticalPadding: Dp,
    val textStyle: TextStyle,
    val iconSize: TextUnit,
    val gap: Dp,
)

@Composable
fun StatusChip(
    status: FlamingoStatusColors.StatusPair,
    label: String,
    modifier: Modifier = Modifier,
    showIcon: Boolean = true,
    icon: String? = null,
    size: StatusChipSize = StatusChipSize.Medium,
    dotOnly: Boolean = false,
) {
    val isDark = isDarkTheme()
    val bgColor = if (isDark) status.darkBg else status.lightBg
    val textColor = if (isDark) status.darkText else status.lightText

    if (dotOnly) {
        val dotSize = when (size) {
            StatusChipSize.Small -> 8.dp
            StatusChipSize.Medium -> 10.dp
            StatusChipSize.Large -> 12.dp
        }
        Box(
            modifier = modifier
                .size(dotSize)
                .clip(CircleShape)
                .background(textColor),
        )
        return
    }

    val typography = MaterialTheme.typography
    val metrics = when (size) {
        StatusChipSize.Small -> ChipMetrics(FlamingoSpacing.Space2, FlamingoSpacing.Space1, typography.labelSmall, 12.sp, FlamingoSpacing.Space1)
        StatusChipSize.Medium -> ChipMetrics(FlamingoSpacing.Space3, FlamingoSpacing.Space1, typography.labelMedium, 14.sp, FlamingoSpacing.Space2)
        StatusChipSize.Large -> ChipMetrics(FlamingoSpacing.Space4, FlamingoSpacing.Space2, typography.labelLarge, 16.sp, FlamingoSpacing.Space3)
    }

    Row(
        modifier = modifier
            .clip(CircleShape)
            .background(bgColor)
            .padding(horizontal = metrics.horizontalPadding, vertical = metrics.verticalPadding),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (showIcon && icon != null) {
            Text(text = icon, fontSize = metrics.iconSize, color = textColor)
            Spacer(Modifier.width(metrics.gap))
        }
        Text(text = label, style = metrics.textStyle, color = textColor)
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRICE TEXT (Tabular Numbers)
// ═══════════════════════════════════════════════════════════════════════════════

enum class PriceTextSize { Large, Medium, Small }

@Composable
fun PriceText(
    amount: Double,
    currency: String = "DT",
    modifier: Modifier = Modifier,
    size: PriceTextSize = PriceTextSize.Medium,
    color: Color = MaterialTheme.colorScheme.onSurface,
    showSign: Boolean = false,
) {
    val formatted = String.format(Locale.FRANCE, "%.2f", amount)
    val display = if (showSign && amount >= 0) "+$formatted" else formatted

    Text(
        text = "$display $currency",
        modifier = modifier,
        style = when (size) {
            PriceTextSize.Large -> FlamingoTextStyles.PriceLarge
            PriceTextSize.Medium -> FlamingoTextStyles.PriceMedium
            PriceTextSize.Small -> FlamingoTextStyles.PriceSmall
        },
        color = color,
        fontFamily = FontFamily.Monospace,
        textAlign = TextAlign.End,
    )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TIMER TEXT (Tabular Numbers)
// ═══════════════════════════════════════════════════════════════════════════════

enum class TimerTextSize { Large, Medium }

@Composable
fun TimerText(
    seconds: Int,
    modifier: Modifier = Modifier,
    size: TimerTextSize = TimerTextSize.Large,
    showHours: Boolean = false,
    urgentThreshold: Int = 900, // 15 min
    warningThreshold: Int = 600, // 10 min
) {
    val safeSeconds = seconds.coerceAtLeast(0)
    val hours = safeSeconds / 3600
    val minutes = (safeSeconds % 3600) / 60
    val secs = safeSeconds % 60

    val display = if (showHours && hours > 0) {
        String.format(Locale.ROOT, "%02d:%02d:%02d", hours, minutes, secs)
    } else {
        String.format(Locale.ROOT, "%02d:%02d", hours * 60 + minutes, secs)
    }

    val colors = MaterialTheme.colorScheme
    val color = when {
        safeSeconds > urgentThreshold -> colors.error
        safeSeconds > warningThreshold -> colors.tertiary
        else -> colors.onSurface
    }

    Text(
        text = display,
        modifier = modifier,
        style = when (size) {
            TimerTextSize.Large -> FlamingoTextStyles.TimerLarge
            TimerTextSize.Medium -> FlamingoTextStyles.TimerMedium
        },
        color = color,
        fontFamily = FontFamily.Monospace,
    )
}

// ═══════════════════════════════════════════════════════════════════════════════
// DISCOUNT CHIPS
// ═══════════════════════════════════════════════════════════════════════════════

enum class DiscountChipSize { Small, Medium, Large }

private data class DiscountChipMetrics(val height: Dp, val minWidth: Dp, val textStyle: TextStyle, val horizontalPadding: Dp)

@Composable
fun DiscountChips(
    selectedValue: Int,
    onValueChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    options: List<Int> = FlamingoDiscountChips.Values,
    size: DiscountChipSize = DiscountChipSize.Medium,
) {
    val isDark = isDarkTheme()
    val typography = MaterialTheme.typography

    val metrics = when (size) {
        DiscountChipSize.Small -> DiscountChipMetrics(32.dp, 44.dp, typography.labelSmall, FlamingoSpacing.Space2)
        DiscountChipSize.Medium -> DiscountChipMetrics(40.dp, 48.dp, typography.labelMedium, FlamingoSpacing.Space3)
        DiscountChipSize.Large -> DiscountChipMetrics(48.dp, 56.dp, typography.labelLarge, FlamingoSpacing.Space4)
    }

    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(FlamingoSpacing.Space2),
    ) {
        options.forEach { option ->
            val selected = option == selectedValue
            val (bgColor, textColor) = if (selected) {
                if (isDark) FlamingoDiscountChips.SelectedDarkBg to FlamingoDiscountChips.SelectedDarkText
                else FlamingoDiscountChips.SelectedLightBg to FlamingoDiscountChips.SelectedLightText
            } else {
                if (isDark) FlamingoDiscountChips.UnselectedDarkBg to FlamingoDiscountChips.UnselectedDarkText
                else FlamingoDiscountChips.UnselectedLightBg to FlamingoDiscountChips.UnselectedLightText
            }

            Button(
                onClick = { onValueChange(option) },
                modifier = Modifier
                    .height(metrics.height)
                    .widthIn(min = metrics.minWidth),
                shape = CircleShape,
                contentPadding = PaddingValues(horizontal = metrics.horizontalPadding),
                colors = ButtonDefaults.buttonColors(
                    containerColor = bgColor,
                    contentColor = textColor,
                ),
            ) {
                Text(text = "$option%", style = metrics.textStyle, color = textColor)
            }
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TABLE TILE
// ═══════════════════════════════════════════════════════════════════════════════

@Composable
fun TableTile(
    tableLabel: String,
    status: FlamingoStatusColors.StatusPair,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    covers: Int = 0,
    orderTotal: Double = 0.0,
) {
    val isDark = isDarkTheme()
    val bgColor = if (isDark) status.darkBg else status.lightBg
    val textColor = if (isDark) status.darkText else status.lightText

    Box(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(1f)
            .clip(MaterialTheme.shapes.large)
            .background(bgColor)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(FlamingoSpacing.Space4),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(FlamingoSpacing.Space2),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = tableLabel,
                style = MaterialTheme.typography.headlineSmall,
                color = textColor,
                textAlign = TextAlign.Center,
            )

            StatusChip(
                status = status,
                label = when (status) {
                    FlamingoStatusColors.TableFree -> "Libre"
                    FlamingoStatusColors.TableOccupied -> "Occupée"
                    FlamingoStatusColors.TableToPay -> "À encaisser"
                    FlamingoStatusColors.TableReserved -> "Réservée"
                    FlamingoStatusColors.TableCleaning -> "Nettoyage"
                    else -> "Inconnu"
                },
                size = StatusChipSize.Medium,
                showIcon = true,
            )

            if (covers > 0 || orderTotal > 0) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    if (covers > 0) {
                        Text(
                            text = "$covers couverts",
                            style = MaterialTheme.typography.bodyMedium,
                            color = textColor.copy(alpha = 0.8f),
                        )
                    }
                    if (orderTotal > 0) {
                        PriceText(amount = orderTotal, size = PriceTextSize.Medium, color = textColor)
                    }
                }
            }
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// KITCHEN TICKET CARD
// ═══════════════════════════════════════════════════════════════════════════════

@Composable
fun KitchenTicketCard(
    orderId: String,
    tableLabel: String,
    status: FlamingoStatusColors.StatusPair,
    elapsedMinutes: Int,
    items: List<String>,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    urgentThreshold: Int = 900, // 15 min in seconds
    warningThreshold: Int = 600, // 10 min in seconds
) {
    val colors = MaterialTheme.colorScheme
    val isDark = isDarkTheme()
    val bgColor = if (isDark) status.darkBg else status.lightBg
    val textColor = if (isDark) status.darkText else status.lightText

    val seconds = elapsedMinutes * 60
    val isUrgent = seconds > urgentThreshold
    val contentColor = if (isUrgent) colors.onErrorContainer else textColor
    val shape = MaterialTheme.shapes.large

    Card(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        shape = shape,
        colors = CardDefaults.cardColors(
            containerColor = if (isUrgent) colors.errorContainer else bgColor,
            contentColor = contentColor,
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = FlamingoElevation.Level2),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(FlamingoSpacing.Space4),
            verticalArrangement = Arrangement.spacedBy(FlamingoSpacing.Space3),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(text = "Table $tableLabel", style = MaterialTheme.typography.titleLarge, color = contentColor)
                    Text(
                        text = "Commande #${orderId.take(8)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = contentColor.copy(alpha = 0.7f),
                    )
                }
                TimerText(
                    seconds = seconds,
                    size = TimerTextSize.Large,
                    urgentThreshold = urgentThreshold,
                    warningThreshold = warningThreshold,
                )
            }

            StatusChip(
                status = status,
                label = when (status) {
                    FlamingoStatusColors.KitchenPending -> "En attente"
                    FlamingoStatusColors.KitchenPreparing -> "En préparation"
                    FlamingoStatusColors.KitchenReady -> "Prête"
                    FlamingoStatusColors.KitchenServed -> "Servie"
                    FlamingoStatusColors.KitchenCancelled -> "Annulée"
                    else -> "Inconnu"
                },
                size = StatusChipSize.Medium,
                showIcon = true,
            )

            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(FlamingoSpacing.Space1),
            ) {
                items.forEach { item ->
                    Text(text = "• $item", style = MaterialTheme.typography.bodyMedium, color = contentColor)
                }
            }
        }
    }
}
