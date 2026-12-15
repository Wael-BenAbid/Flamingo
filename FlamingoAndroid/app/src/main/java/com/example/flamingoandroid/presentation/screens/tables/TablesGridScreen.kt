package com.example.flamingoandroid.presentation.screens.tables

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.flamingoandroid.data.models.Position
import com.example.flamingoandroid.presentation.components.FloorPlanLegend
import com.example.flamingoandroid.presentation.components.FloorPlanView
import com.example.flamingoandroid.presentation.components.PillTabs
import com.example.flamingoandroid.presentation.components.TableTile
import com.example.flamingoandroid.presentation.components.TableUiStatus
import com.example.flamingoandroid.presentation.viewmodels.TablesUiState
import com.example.flamingoandroid.presentation.viewmodels.TablesViewModel
import com.example.flamingoandroid.util.FloorPlan
import java.text.Normalizer

private const val TILES_PER_ROW = 3

private fun String.searchKey(): String =
    Normalizer.normalize(lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").trim()

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TablesGridScreen(
    viewModel: TablesViewModel,
    onTableClick: (String) -> Unit,
    onBack: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val state by viewModel.uiState.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }
    var planView by rememberSaveable { mutableStateOf(false) }
    var closedAreas by rememberSaveable { mutableStateOf(listOf<String>()) }

    Scaffold(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Retour")
                    }
                },
                title = {
                    Column {
                        Text("Prendre une commande", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            "Choisissez la table à servir",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { innerPadding ->
        Box(
            Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            when (val current = state) {
                TablesUiState.Loading -> CircularProgressIndicator(Modifier.align(Alignment.Center))

                is TablesUiState.Success -> if (current.positions.isEmpty()) {
                    Message(
                        "Aucun espace configuré",
                        "Ajoutez vos espaces et leurs tables dans Menus & tables.",
                        Modifier.align(Alignment.Center),
                    )
                } else {
                    val key = query.searchKey()
                    val areas = remember(current.positions, key) {
                        current.positions.map { position ->
                            val numbers = (1..position.count.coerceAtLeast(0)).toList()
                            position to if (key.isEmpty()) numbers else numbers.filter {
                                "${position.type.trim()} $it".searchKey().contains(key)
                            }
                        }.filter { (_, numbers) -> key.isEmpty() || numbers.isNotEmpty() }
                    }
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        item(key = "tools") {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                OutlinedTextField(
                                    value = query,
                                    onValueChange = { query = it },
                                    modifier = Modifier.fillMaxWidth(),
                                    placeholder = { Text("Rechercher une table") },
                                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                                    trailingIcon = if (query.isEmpty()) null else {
                                        {
                                            IconButton(onClick = { query = "" }) {
                                                Icon(Icons.Default.Close, contentDescription = "Effacer la recherche")
                                            }
                                        }
                                    },
                                    singleLine = true,
                                    shape = RoundedCornerShape(14.dp),
                                )
                                PillTabs(listOf(false to "Liste", true to "Plan"), planView, { planView = it })
                                if (planView) FloorPlanLegend()
                            }
                        }
                        items(areas, key = { (position, _) -> position.id.ifBlank { position.type } }) { (position, numbers) ->
                            AreaCard(
                                position = position,
                                numbers = numbers,
                                state = current,
                                planView = planView,
                                open = key.isNotEmpty() || position.id !in closedAreas,
                                onToggle = {
                                    closedAreas =
                                        if (position.id in closedAreas) closedAreas - position.id else closedAreas + position.id
                                },
                                onTableClick = onTableClick,
                            )
                        }
                        if (areas.isEmpty()) {
                            item(key = "none") {
                                Message("Aucune table trouvée", "Essayez un autre nom ou numéro.", Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Message(title: String, body: String, modifier: Modifier = Modifier) {
    Column(
        modifier.padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(
            body,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun AreaCard(
    position: Position,
    numbers: List<Int>,
    state: TablesUiState.Success,
    planView: Boolean,
    open: Boolean,
    onToggle: () -> Unit,
    onTableClick: (String) -> Unit,
) {
    val area = position.type.trim()
    fun label(number: Int) = "$area $number"
    fun status(number: Int) =
        TableUiStatus.of(state.activeOrders[label(number)], label(number) in state.clientsPerTable)

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClickLabel = if (open) "Replier" else "Déplier", onClick = onToggle)
                    .heightIn(min = 56.dp)
                    .padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    area,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    "${position.count.coerceAtLeast(0)} table${if (position.count > 1) "s" else ""}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Icon(
                    if (open) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (open) {
                Column(
                    Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    when {
                        numbers.isEmpty() -> Text(
                            "Aucune table dans cet espace.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )

                        planView -> {
                            val layout = remember(position.count, position.layout) {
                                FloorPlan.resolve(position.count, FloorPlan.fromFirestore(position.layout))
                            }
                            FloorPlanView(
                                area = area,
                                layout = layout.filterKeys { it in numbers },
                                statusOf = ::status,
                                onTableClick = { onTableClick(label(it)) },
                            )
                        }

                        else -> numbers.chunked(TILES_PER_ROW).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                row.forEach { number ->
                                    TableTile(
                                        number = number,
                                        label = label(number),
                                        status = status(number),
                                        guests = state.clientsPerTable[label(number)],
                                        onClick = { onTableClick(label(number)) },
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                                repeat(TILES_PER_ROW - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
        }
    }
}
