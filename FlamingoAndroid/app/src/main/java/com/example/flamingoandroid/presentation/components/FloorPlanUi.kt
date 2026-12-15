package com.example.flamingoandroid.presentation.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.util.FloorPlan
import com.example.flamingoandroid.util.PlanCell
import kotlin.math.floor
import kotlin.math.roundToInt

private val CellHeight = 60.dp
private val PlanMaxWidth = 640.dp

/** Table seen from above, with two chairs on each side. */
@Composable
private fun PlanTable(number: Int, container: Color, content: Color, chair: Color) {
    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 3.dp, vertical = 4.dp)
            .clearAndSetSemantics { },
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Chairs(chair, Modifier.weight(0.2f))
        Box(
            Modifier
                .weight(0.6f)
                .fillMaxHeight()
                .clip(RoundedCornerShape(8.dp))
                .background(container),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                number.toString(),
                color = content,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
            )
        }
        Chairs(chair, Modifier.weight(0.2f))
    }
}

@Composable
private fun Chairs(color: Color, modifier: Modifier) {
    Column(
        modifier
            .fillMaxHeight()
            .padding(vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        repeat(2) {
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(3.dp))
                    .background(color),
            )
        }
    }
}

/** Read-only plan: tap a table to open it. */
@Composable
fun FloorPlanView(
    area: String,
    layout: Map<Int, PlanCell>,
    statusOf: (Int) -> TableUiStatus,
    onTableClick: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(
        modifier
            .widthIn(max = PlanMaxWidth)
            .fillMaxWidth()
            .height(CellHeight * FloorPlan.rows(layout))
            .clip(RoundedCornerShape(14.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)),
    ) {
        val cellWidth = maxWidth / FloorPlan.COLUMNS
        layout.forEach { (number, cell) ->
            val status = statusOf(number)
            val ready = status == TableUiStatus.Ready
            val tint = if (ready) status.container else status.content
            Surface(
                onClick = { onTableClick(number) },
                color = Color.Transparent,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .offset(cellWidth * cell.col, CellHeight * cell.row)
                    .size(cellWidth, CellHeight)
                    .semantics { contentDescription = "$area $number, ${status.label.lowercase()}" },
            ) {
                PlanTable(
                    number,
                    container = if (ready) tint else tint.copy(alpha = 0.16f),
                    content = status.content,
                    chair = tint.copy(alpha = 0.35f),
                )
            }
        }
    }
}

@Composable
fun FloorPlanLegend(modifier: Modifier = Modifier) {
    Row(
        modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        TableUiStatus.entries.forEach { status ->
            val ready = status == TableUiStatus.Ready
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier
                        .size(12.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(if (ready) status.container else status.content.copy(alpha = 0.4f)),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    status.label,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/** Editable plan: drag a table, or tap it then tap a cell. TalkBack gets move actions. */
@Composable
fun FloorPlanEditor(
    area: String,
    layout: Map<Int, PlanCell>,
    onChange: (Map<Int, PlanCell>) -> Unit,
    modifier: Modifier = Modifier,
) {
    var picked by remember(area) { mutableStateOf<Int?>(null) }
    val currentLayout by rememberUpdatedState(layout)
    val currentOnChange by rememberUpdatedState(onChange)
    val rows = FloorPlan.rows(layout, editing = true)
    val occupied = layout.values.toSet()

    BoxWithConstraints(
        modifier
            .widthIn(max = PlanMaxWidth)
            .fillMaxWidth()
            .height(CellHeight * rows)
            .clip(RoundedCornerShape(14.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)),
    ) {
        val cellWidth = maxWidth / FloorPlan.COLUMNS
        val density = LocalDensity.current
        val widthPx = with(density) { cellWidth.toPx() }
        val heightPx = with(density) { CellHeight.toPx() }
        val armed = picked != null

        for (row in 0 until rows) for (col in 0 until FloorPlan.COLUMNS) {
            val cell = PlanCell(col, row)
            if (cell in occupied) continue
            Surface(
                onClick = {
                    picked?.let { onChange(FloorPlan.move(layout, it, cell)) }
                    picked = null
                },
                enabled = armed,
                shape = RoundedCornerShape(8.dp),
                color = if (armed) FlamingoColors.FlamingoRoseLight else Color.Transparent,
                border = BorderStroke(
                    1.dp,
                    if (armed) FlamingoColors.FlamingoRose else MaterialTheme.colorScheme.outlineVariant,
                ),
                modifier = Modifier
                    .offset(cellWidth * col, CellHeight * row)
                    .size(cellWidth, CellHeight)
                    .padding(3.dp)
                    .then(
                        if (armed) {
                            Modifier.semantics { contentDescription = "Placer ici : rangée ${row + 1}, colonne ${col + 1}" }
                        } else {
                            Modifier.clearAndSetSemantics { }
                        },
                    ),
            ) {}
        }

        layout.forEach { (number, cell) ->
            key(area, number) {
                var drag by remember { mutableStateOf<Offset?>(null) }
                val active = picked == number || drag != null

                fun nudge(col: Int, row: Int): Boolean {
                    val from = currentLayout[number] ?: return false
                    currentOnChange(FloorPlan.move(currentLayout, number, PlanCell(from.col + col, from.row + row)))
                    return true
                }

                Box(
                    Modifier
                        .zIndex(if (drag != null) 1f else 0f)
                        .offset(cellWidth * cell.col, CellHeight * cell.row)
                        .offset { drag?.let { IntOffset(it.x.roundToInt(), it.y.roundToInt()) } ?: IntOffset.Zero }
                        .size(cellWidth, CellHeight)
                        .pointerInput(widthPx, heightPx) {
                            detectDragGestures(
                                onDragStart = { drag = Offset.Zero },
                                onDrag = { change, amount ->
                                    change.consume()
                                    drag = (drag ?: Offset.Zero) + amount
                                },
                                onDragCancel = { drag = null },
                                onDragEnd = {
                                    val from = currentLayout[number]
                                    val moved = drag
                                    drag = null
                                    picked = null
                                    if (from != null && moved != null) {
                                        // The cell under the centre of the dropped table.
                                        val col = floor(from.col + 0.5f + moved.x / widthPx).toInt()
                                        val row = floor(from.row + 0.5f + moved.y / heightPx).toInt()
                                        if (row < FloorPlan.rows(currentLayout, editing = true)) {
                                            currentOnChange(FloorPlan.move(currentLayout, number, PlanCell(col, row)))
                                        }
                                    }
                                },
                            )
                        }
                        .selectable(selected = active) {
                            val source = picked
                            if (source != null && source != number) {
                                onChange(FloorPlan.move(layout, source, cell))
                                picked = null
                            } else {
                                picked = if (source == number) null else number
                            }
                        }
                        .semantics {
                            contentDescription = "$area $number, rangée ${cell.row + 1}, colonne ${cell.col + 1}"
                            customActions = listOf(
                                CustomAccessibilityAction("Déplacer à gauche") { nudge(-1, 0) },
                                CustomAccessibilityAction("Déplacer à droite") { nudge(1, 0) },
                                CustomAccessibilityAction("Déplacer vers le haut") { nudge(0, -1) },
                                CustomAccessibilityAction("Déplacer vers le bas") { nudge(0, 1) },
                            )
                        },
                ) {
                    PlanTable(
                        number,
                        container = if (active) FlamingoColors.CoralStrong else MaterialTheme.colorScheme.surface,
                        content = if (active) Color.White else MaterialTheme.colorScheme.onSurface,
                        chair = if (active) FlamingoColors.FlamingoRose else FlamingoColors.Navy.copy(alpha = 0.22f),
                    )
                }
            }
        }
    }
}
