package com.example.flamingoandroid.presentation.screens.kitchen

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.flamingoandroid.presentation.theme.FlamingoColors
import com.example.flamingoandroid.printing.KitchenStation
import com.example.flamingoandroid.printing.NetworkPrinter
import com.example.flamingoandroid.printing.PaperWidth
import com.example.flamingoandroid.printing.Station
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException

/** State of the automatic kitchen tickets on this device; opens the printer settings. */
@Composable
fun KitchenStationBar() {
    val settings by KitchenStation.settings.collectAsState()
    val status by KitchenStation.status.collectAsState()
    var open by remember { mutableStateOf(false) }

    // The device next to the printer must not fall asleep: Android would stop the printing.
    val view = LocalView.current
    DisposableEffect(settings.enabled) {
        view.keepScreenOn = settings.enabled
        onDispose { view.keepScreenOn = false }
    }

    val problem = status.problem
    val waiting = if (status.waiting > 0) " · ${status.waiting} ticket${if (status.waiting > 1) "s" else ""} en attente" else ""
    val (text, color) = when {
        !settings.enabled -> "Tickets automatiques : désactivés sur cet appareil" to FlamingoColors.NeutralFill
        problem != null -> "$problem$waiting" to FlamingoColors.ErrorFill
        else -> "Tickets automatiques : ${settings.station.label}. Gardez cette page ouverte." to FlamingoColors.SuccessFill
    }
    Row(
        modifier = Modifier.fillMaxWidth().background(color).clickable { open = true }
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text, Modifier.weight(1f), color = Color.White, style = MaterialTheme.typography.bodyMedium)
        Text("Régler", color = Color.White, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
    }
    if (open) StationDialog { open = false }
}

@Composable
private fun StationDialog(onClose: () -> Unit) {
    var draft by remember { mutableStateOf(KitchenStation.settings.value) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var found by remember { mutableStateOf(emptyList<String>()) }
    val scope = rememberCoroutineScope()
    val validAddress = NetworkPrinter.isAddress(draft.address)

    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Imprimante de la cuisine") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Imprimer chaque nouvelle commande", Modifier.weight(1f))
                    Switch(draft.enabled, onCheckedChange = { draft = draft.copy(enabled = it) })
                }
                Text(
                    "À activer sur un seul appareil par imprimante, sinon les tickets sortent en double.",
                    style = MaterialTheme.typography.bodySmall,
                )
                OutlinedTextField(
                    value = draft.address,
                    onValueChange = { draft = draft.copy(address = it.trim()) },
                    label = { Text("Adresse IP de l'imprimante") },
                    placeholder = { Text("192.168.1.50") },
                    singleLine = true,
                    isError = draft.address.isNotEmpty() && !validAddress,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedButton(
                    enabled = !busy,
                    onClick = {
                        busy = true
                        message = "Recherche en cours…"
                        scope.launch {
                            found = withContext(Dispatchers.IO) { NetworkPrinter.search() }
                            if (found.size == 1) draft = draft.copy(address = found.first())
                            message = when (found.size) {
                                0 -> "Aucune imprimante trouvée. Vérifiez qu'elle est allumée et sur le même Wi-Fi."
                                1 -> "Imprimante trouvée. Lancez un ticket de test."
                                else -> "Plusieurs imprimantes trouvées : choisissez la bonne, puis lancez un ticket de test."
                            }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Chercher l'imprimante") }
                if (found.size > 1) found.forEach { host ->
                    Choice(host, draft.address == host) { draft = draft.copy(address = host) }
                }
                Text("Articles à imprimer", fontWeight = FontWeight.Bold)
                Station.entries.forEach { Choice(it.label, draft.station == it) { draft = draft.copy(station = it) } }
                Text("Largeur du papier", fontWeight = FontWeight.Bold)
                PaperWidth.entries.reversed().forEach { Choice("${it.mm} mm", draft.paper == it) { draft = draft.copy(paper = it) } }
                OutlinedButton(
                    enabled = !busy && validAddress,
                    onClick = {
                        busy = true
                        message = "Envoi du ticket de test…"
                        scope.launch {
                            message = try {
                                KitchenStation.printTest(draft)
                                "Ticket envoyé. S'il ne sort pas, ce n'est pas la bonne adresse ou le bon modèle."
                            } catch (e: IOException) {
                                (e as? NetworkPrinter.NotReady)?.message ?: "Imprimante injoignable"
                            }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Imprimer un ticket de test") }
                message?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
            }
        },
        confirmButton = {
            TextButton(
                enabled = !busy && (validAddress || !draft.enabled),
                onClick = { KitchenStation.save(draft); onClose() },
            ) { Text("Enregistrer") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Annuler") } },
    )
}

@Composable
private fun Choice(label: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().selectable(selected, onClick = onClick).padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected, onClick = null)
        Text(label)
    }
}
