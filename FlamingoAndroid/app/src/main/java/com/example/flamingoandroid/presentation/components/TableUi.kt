package com.example.flamingoandroid.presentation.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.flamingoandroid.presentation.theme.FlamingoColors

/** What staff see for a table; colours always come with the label. */
enum class TableUiStatus(val label: String) {
    Free("Libre"),
    Reserved("Réservée"),
    Pending("En attente"),
    Preparing("En cuisine"),
    Ready("Prête");

    // Read when drawn, so the tiles follow the theme.
    val container: Color
        get() = when (this) {
            Free -> FlamingoColors.SuccessSoft
            Reserved -> FlamingoColors.AccentSoft
            Pending -> FlamingoColors.WarningSoft
            Preparing -> FlamingoColors.InfoSoft
            Ready -> FlamingoColors.SuccessFill
        }

    val content: Color
        get() = when (this) {
            Free -> FlamingoColors.Success
            Reserved -> FlamingoColors.AccentInk
            Pending -> FlamingoColors.Warning
            Preparing -> FlamingoColors.Info
            Ready -> Color.White
        }

    companion object {
        fun of(orderStatus: String?, reserved: Boolean) = when {
            orderStatus == "pending" -> Pending
            orderStatus == "preparing" -> Preparing
            orderStatus == "ready" -> Ready
            reserved -> Reserved
            else -> Free
        }
    }
}

/** Horizontal choice between areas or menu categories. */
@Composable
fun <T> PillTabs(
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        options.forEach { (value, label) ->
            val active = value == selected
            Surface(
                shape = CircleShape,
                color = if (active) FlamingoColors.AccentFill else MaterialTheme.colorScheme.surface,
                contentColor = if (active) Color.White else MaterialTheme.colorScheme.onSurface,
                border = if (active) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier
                    .clip(CircleShape)
                    .selectable(selected = active, role = Role.Tab, onClick = { onSelect(value) }),
            ) {
                Box(
                    Modifier
                        .heightIn(min = 48.dp)
                        .padding(horizontal = 20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
fun TableTile(
    number: Int,
    label: String,
    status: TableUiStatus,
    guests: Pair<Int, Int>?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val description = buildString {
        append("$label, ${status.label.lowercase()}")
        guests?.let { append(", ${it.first} adultes et ${it.second} enfants") }
    }
    val ready = status == TableUiStatus.Ready
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = status.container,
        border = BorderStroke(1.dp, status.content.copy(alpha = 0.25f)),
        modifier = modifier
            .heightIn(min = 84.dp)
            .semantics { contentDescription = description },
    ) {
        Column(
            modifier = Modifier
                .padding(vertical = 10.dp, horizontal = 4.dp)
                .clearAndSetSemantics { },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                number.toString(),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = if (ready) Color.White else FlamingoColors.Ink,
            )
            Text(
                status.label,
                style = MaterialTheme.typography.labelLarge,
                color = status.content,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            guests?.let { (adults, children) ->
                Text(
                    "$adults ad." + if (children > 0) " $children enf." else "",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (ready) Color.White else FlamingoColors.InkSoft,
                    maxLines = 1,
                )
            }
        }
    }
}
